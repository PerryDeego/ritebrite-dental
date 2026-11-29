<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\ClinicalNote;
use App\Models\Patient;
use App\Models\StaffMember;
use App\Models\ToothRecord;
use App\Models\User;
use Database\Seeders\RiteBriteSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ClinicalChartAndBookingTest extends TestCase
{
    use RefreshDatabase;

    public function test_chart_show_returns_patient_teeth_and_notes(): void
    {
        $this->authenticateAsAdmin();
        $patient = $this->createPatient();
        $practitioner = StaffMember::where('specialisation', 'Dentist')->firstOrFail();

        ToothRecord::create([
            'patient_reg_number' => $patient->reg_number,
            'tooth_number' => 3,
            'status' => 'filled',
            'surface' => 'MOD',
            'notes' => 'Composite filling.',
            'updated_by_emp' => $practitioner->emp_number,
        ]);

        ClinicalNote::create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $practitioner->emp_number,
            'service_code' => 'SRV-01',
            'subjective' => 'No pain reported.',
            'objective' => 'Existing composite intact.',
            'assessment' => 'Stable restoration.',
            'plan' => 'Routine review.',
        ]);

        $this->getJson("/api/v1/patients/{$patient->reg_number}/chart")
            ->assertOk()
            ->assertJsonPath('patient.reg_number', $patient->reg_number)
            ->assertJsonFragment(['tooth_number' => 3, 'status' => 'filled'])
            ->assertJsonFragment(['subjective' => 'No pain reported.']);
    }

    public function test_tooth_record_can_be_upserted_and_validated(): void
    {
        $this->authenticateAsAdmin();
        $patient = $this->createPatient();

        $this->putJson("/api/v1/patients/{$patient->reg_number}/chart/tooth", [
            'tooth_number' => 9,
            'status' => 'not-a-status',
        ])->assertStatus(422)->assertJsonValidationErrors('status');

        $this->putJson("/api/v1/patients/{$patient->reg_number}/chart/tooth", [
            'tooth_number' => 9,
            'status' => 'caries',
            'surface' => 'DI',
            'notes' => 'Distal caries.',
        ])
            ->assertOk()
            ->assertJsonPath('tooth.status', 'caries')
            ->assertJsonPath('tooth.surface', 'DI');

        $this->assertDatabaseHas('tooth_records', [
            'patient_reg_number' => $patient->reg_number,
            'tooth_number' => 9,
            'status' => 'caries',
        ]);

        $this->putJson("/api/v1/patients/{$patient->reg_number}/chart/tooth", [
            'tooth_number' => 9,
            'status' => 'filled',
        ])
            ->assertOk()
            ->assertJsonPath('tooth.status', 'filled');

        $this->assertDatabaseCount('tooth_records', 1);
    }

    public function test_soap_note_requires_all_sections_and_records_practitioner(): void
    {
        $admin = $this->authenticateAsAdmin();
        $patient = $this->createPatient();
        $staffMember = $admin->staffMember()->firstOrFail();

        $this->postJson("/api/v1/patients/{$patient->reg_number}/chart/notes", [
            'subjective' => 'Tooth sensitivity.',
        ])->assertStatus(422)->assertJsonValidationErrors(['objective', 'assessment', 'plan']);

        $this->postJson("/api/v1/patients/{$patient->reg_number}/chart/notes", [
            'service_code' => 'SRV-01',
            'subjective' => 'Tooth sensitivity.',
            'objective' => 'Cold test lingering on tooth #14.',
            'assessment' => 'Irreversible pulpitis.',
            'plan' => 'Root canal treatment.',
        ])
            ->assertCreated()
            ->assertJsonPath('note.staff_emp_number', $staffMember->emp_number)
            ->assertJsonPath('note.service.service_code', 'SRV-01');

        $this->assertDatabaseHas('clinical_notes', [
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $staffMember->emp_number,
            'assessment' => 'Irreversible pulpitis.',
        ]);
    }

    public function test_doctor_can_only_open_charts_for_assigned_patients(): void
    {
        $this->seed(RiteBriteSeeder::class);
        $dentistUser = User::where('username', 'dr.williams')->firstOrFail();
        $dentist = $dentistUser->staffMember()->firstOrFail();
        $patient = $this->createPatient();

        Sanctum::actingAs($dentistUser, ['*']);

        $this->getJson("/api/v1/patients/{$patient->reg_number}/chart")->assertNotFound();

        Appointment::bookSlot([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => now()->addDays(2)->setTime(10, 0)->toDateTimeString(),
        ]);

        $this->getJson("/api/v1/patients/{$patient->reg_number}/chart")
            ->assertOk()
            ->assertJsonPath('patient.reg_number', $patient->reg_number);
    }

    public function test_guest_cannot_access_chart_but_can_load_public_booking_options(): void
    {
        $this->seed(RiteBriteSeeder::class);
        $patient = $this->createPatient();

        $this->getJson("/api/v1/patients/{$patient->reg_number}/chart")->assertUnauthorized();

        $this->getJson('/api/v1/public/booking/options')
            ->assertOk()
            ->assertJsonStructure(['services' => [['service_code', 'service_name']], 'doctors' => [['emp_number']]]);
    }

    public function test_public_booking_availability_returns_slots_and_closes_on_sundays(): void
    {
        $this->seed(RiteBriteSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');

        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();

        $weekday = $this->getJson(
            "/api/v1/public/booking/availability?staff_emp_number={$dentist->emp_number}&date=2026-12-02"
        );

        $weekday->assertOk()->assertJsonPath('slots.0.time', '08:00');
        $this->assertGreaterThan(0, count($weekday->json('slots')));

        $this->getJson(
            "/api/v1/public/booking/availability?staff_emp_number={$dentist->emp_number}&date=2026-12-06"
        )
            ->assertOk()
            ->assertJsonPath('slots', [])
            ->assertJsonPath('message', 'RiteBrite Dental Studio is closed on Sundays.');
    }

    public function test_public_booking_confirms_new_patient_and_prevents_double_booking(): void
    {
        $this->seed(RiteBriteSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');

        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();
        $payload = [
            'patient_type' => 'new',
            'first_name' => 'Online',
            'last_name' => 'Patient',
            'phone_number' => '876-555-0198',
            'email' => 'online.patient@example.com',
            'date_of_birth' => '1992-04-12',
            'address' => '9 Web Street',
            'service_code' => 'SRV-01',
            'staff_emp_number' => $dentist->emp_number,
            'scheduled_at' => '2026-12-02 10:00:00',
            'notes' => 'First visit.',
        ];

        $confirmed = $this->postJson('/api/v1/public/booking/confirm', $payload);

        $confirmed->assertCreated()->assertJsonPath('patient_name', 'Online Patient');
        $registration = $confirmed->json('reg_number');

        $this->assertDatabaseHas('patients', ['reg_number' => $registration]);
        $this->assertDatabaseHas('appointments', [
            'patient_reg_number' => $registration,
            'staff_emp_number' => $dentist->emp_number,
            'scheduled_at' => '2026-12-02 10:00:00',
        ]);

        $conflictingPayload = $payload;
        $conflictingPayload['email'] = 'another.online@example.com';

        $this->postJson('/api/v1/public/booking/confirm', $conflictingPayload)
            ->assertStatus(422)
            ->assertJsonPath(
                'message',
                'Schedule conflict: Dr. Andre Williams already has an appointment booked at 2026-12-02 10:00 AM.'
            );
    }

    public function test_public_booking_rejects_a_duplicate_email_for_new_patients(): void
    {
        $this->seed(RiteBriteSeeder::class);
        $this->travelTo('2026-12-01 09:00:00');

        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();
        $payload = [
            'patient_type' => 'new',
            'first_name' => 'Duplicate',
            'last_name' => 'Email',
            'phone_number' => '876-555-0199',
            'email' => 'duplicate.patient@example.com',
            'date_of_birth' => '1991-06-18',
            'address' => '4 Web Street',
            'service_code' => 'SRV-01',
            'staff_emp_number' => $dentist->emp_number,
            'scheduled_at' => '2026-12-02 11:00:00',
        ];

        $this->postJson('/api/v1/public/booking/confirm', $payload)->assertCreated();

        $this->postJson('/api/v1/public/booking/confirm', array_merge($payload, [
            'scheduled_at' => '2026-12-02 11:30:00',
        ]))->assertStatus(422)->assertJsonValidationErrors('email');
    }

    private function authenticateAsAdmin(): User
    {
        $this->seed(RiteBriteSeeder::class);

        $admin = User::where('username', 'admin')->firstOrFail();
        Sanctum::actingAs($admin, ['*']);

        return $admin;
    }

    private function createPatient(): Patient
    {
        return Patient::create([
            'first_name' => 'Chart',
            'last_name' => 'Patient',
            'phone_number' => '876-555-0197',
            'date_of_birth' => '1987-02-10',
            'address' => '3 Chart Lane',
        ]);
    }
}
