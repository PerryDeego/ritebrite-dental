<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\ClinicalNote;
use App\Models\Patient;
use App\Models\StaffMember;
use App\Models\ToothRecord;
use App\Models\Transaction;
use App\Models\User;
use Database\Seeders\RiteBriteSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PatientPortalTest extends TestCase
{
    use RefreshDatabase;

    public function test_patient_can_activate_account_and_receive_a_scoped_token(): void
    {
        $patient = Patient::factory()->create();

        $this->postJson('/api/v1/patient/activate', [
            'reg_number' => $patient->reg_number,
            'email' => strtoupper($patient->email),
            'date_of_birth' => $patient->date_of_birth->toDateString(),
            'phone_number' => '('.substr($patient->phone_number, 0, 3).') '.substr($patient->phone_number, 4),
            'password' => 'Patient@RiteBrite2026',
            'password_confirmation' => 'Patient@RiteBrite2026',
        ])->assertCreated()
            ->assertJsonPath('patient.reg_number', $patient->reg_number)
            ->assertJsonStructure(['token', 'patient']);

        $this->assertNotNull($patient->fresh()->password);

        $token = $patient->fresh()->tokens()->firstOrFail();
        $this->assertContains('patient:self-service', $token->abilities);
        $this->assertSame($patient->reg_number, $token->tokenable_id);

        $this->postJson('/api/v1/patient/activate', [
            'reg_number' => $patient->reg_number,
            'email' => $patient->email,
            'date_of_birth' => $patient->date_of_birth->toDateString(),
            'phone_number' => $patient->phone_number,
            'password' => 'Another@Password1',
            'password_confirmation' => 'Another@Password1',
        ])->assertStatus(422)->assertJsonPath('message', 'This patient account is already active. Sign in instead.');
    }

    public function test_activation_rejects_details_that_do_not_match_a_patient_record(): void
    {
        $patient = Patient::factory()->create();

        $this->postJson('/api/v1/patient/activate', [
            'reg_number' => $patient->reg_number,
            'email' => $patient->email,
            'date_of_birth' => now()->subYears(30)->toDateString(),
            'phone_number' => $patient->phone_number,
            'password' => 'Patient@RiteBrite2026',
            'password_confirmation' => 'Patient@RiteBrite2026',
        ])->assertStatus(422)
            ->assertJsonPath(
                'message',
                'Those details do not match a patient record. Check your registration number, email, date of birth and phone number.'
            );
    }

    public function test_patient_can_log_in_with_email_and_password(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create();

        $response = $this->postJson('/api/v1/patient/login', [
            'email' => strtoupper($patient->email),
            'password' => 'Patient@RiteBrite2026',
        ])->assertOk()
            ->assertJsonPath('patient.reg_number', $patient->reg_number)
            ->assertJsonStructure(['token', 'patient']);

        $this->withToken($response->json('token'))
            ->getJson('/api/v1/patient/me')
            ->assertOk()
            ->assertJsonPath('reg_number', $patient->reg_number)
            ->assertJsonMissingPath('password');
    }

    public function test_seeded_patient_can_sign_in_with_the_initial_password(): void
    {
        $this->seed();

        $this->postJson('/api/v1/patient/login', [
            'email' => 'shanice.thompson@example.com',
            'password' => 'Patient@RiteBrite2026',
        ])->assertOk()
            ->assertJsonPath('patient.email', 'shanice.thompson@example.com')
            ->assertJsonPath('patient.first_name', 'Shanice');
    }

    public function test_invalid_and_unactivated_logins_return_the_same_generic_error(): void
    {
        $activePatient = Patient::factory()->withPortalPassword()->create();
        $unactivatedPatient = Patient::factory()->create();

        $this->postJson('/api/v1/patient/login', [
            'email' => $activePatient->email,
            'password' => 'WrongPassword1',
        ])->assertStatus(401)->assertJsonPath('message', 'Invalid email or password.');

        $this->postJson('/api/v1/patient/login', [
            'email' => $unactivatedPatient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->assertStatus(401)->assertJsonPath('message', 'Invalid email or password.');
    }

    public function test_patient_self_service_endpoints_require_authentication(): void
    {
        foreach (['/api/v1/patient/me', '/api/v1/patient/dashboard', '/api/v1/patient/appointments', '/api/v1/patient/records', '/api/v1/patient/transactions'] as $uri) {
            $this->getJson($uri)->assertUnauthorized();
        }

        $this->postJson('/api/v1/patient/appointments', [])->assertUnauthorized();
    }

    public function test_patient_token_cannot_reach_staff_portal_endpoints(): void
    {
        $this->seed(RiteBriteSeeder::class);
        $patient = Patient::factory()->withPortalPassword()->create();
        $token = $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->json('token');

        foreach (['/api/v1/patients', '/api/v1/auth/me', '/api/v1/dashboard/summary', '/api/v1/transactions'] as $uri) {
            $this->withToken($token)->getJson($uri)
                ->assertForbidden()
                ->assertJsonPath('message', 'Staff portal access is required for this resource.');
        }

        $this->withToken($token)->postJson("/api/v1/patients/{$patient->reg_number}/reset-password", [])
            ->assertForbidden()
            ->assertJsonPath('message', 'Staff portal access is required for this resource.');
    }

    public function test_staff_token_cannot_reach_patient_self_service_endpoints(): void
    {
        $this->seed(RiteBriteSeeder::class);

        $token = $this->postJson('/api/v1/auth/login', [
            'username' => 'admin',
            'password' => 'Admin@RiteBrite2026',
        ])->json('token');

        foreach (['/api/v1/patient/me', '/api/v1/patient/dashboard', '/api/v1/patient/records', '/api/v1/patient/transactions'] as $uri) {
            $this->withToken($token)->getJson($uri)
                ->assertForbidden()
                ->assertJsonPath('message', 'Patient self-service access is required for this resource.');
        }

        $this->withToken($token)->postJson('/api/v1/patient/appointments', [])
            ->assertForbidden()
            ->assertJsonPath('message', 'Patient self-service access is required for this resource.');
    }

    public function test_patient_token_wins_over_a_staff_web_session(): void
    {
        $this->seed(RiteBriteSeeder::class);

        $staffUser = User::where('username', 'admin')->firstOrFail();
        $patient = Patient::factory()->withPortalPassword()->create();
        $token = $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->json('token');

        $this->withHeaders(['Origin' => 'http://localhost'])
            ->actingAs($staffUser, 'web')
            ->withToken($token)
            ->getJson('/api/v1/patient/me')
            ->assertOk()
            ->assertJsonPath('reg_number', $patient->reg_number);
    }

    public function test_patient_requests_do_not_store_patient_keys_in_database_sessions(): void
    {
        config(['session.driver' => 'database']);

        $patient = Patient::factory()->withPortalPassword()->create();
        $token = $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->json('token');

        $this->withHeaders(['Origin' => 'http://localhost'])
            ->withToken($token)
            ->getJson('/api/v1/patient/me')
            ->assertOk();

        $this->assertGreaterThan(0, DB::table('sessions')->count());
        $this->assertDatabaseMissing('sessions', ['user_id' => $patient->reg_number]);
    }

    public function test_patient_can_check_appointments_billing_and_clinical_records(): void
    {
        $this->seed(RiteBriteSeeder::class);

        $patient = Patient::factory()->withPortalPassword()->create();
        $otherPatient = Patient::factory()->withPortalPassword()->create();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();

        Appointment::bookSlot([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => now()->addDays(3)->setTime(10, 0)->toDateTimeString(),
        ]);

        $transaction = Transaction::processCheckout([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'use_health_card' => true,
            'patient_paid' => 900.00,
            'payment_method' => 'cash',
        ]);

        $otherTransaction = Transaction::processCheckout([
            'patient_reg_number' => $otherPatient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'use_health_card' => true,
            'patient_paid' => 900.00,
            'payment_method' => 'cash',
        ]);

        ToothRecord::create([
            'patient_reg_number' => $patient->reg_number,
            'tooth_number' => 3,
            'status' => 'filled',
            'surface' => 'MOD',
            'updated_by_emp' => $dentist->emp_number,
        ]);

        ClinicalNote::create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'subjective' => 'No discomfort reported.',
            'objective' => 'Composite restoration intact.',
            'assessment' => 'Stable tooth.',
            'plan' => 'Routine review in six months.',
        ]);

        $token = $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->json('token');

        $this->withToken($token)->getJson('/api/v1/patient/dashboard')
            ->assertOk()
            ->assertJsonPath('patient.reg_number', $patient->reg_number)
            ->assertJsonPath('record_summary.tooth_records', 1)
            ->assertJsonPath('record_summary.clinical_notes', 1);
        $this->assertCount(1, $this->withToken($token)->getJson('/api/v1/patient/dashboard')->json('upcoming_appointments'));

        $this->withToken($token)->getJson('/api/v1/patient/appointments')
            ->assertOk()
            ->assertJsonFragment(['patient_reg_number' => $patient->reg_number]);

        $this->withToken($token)->getJson('/api/v1/patient/transactions')
            ->assertOk()
            ->assertJsonFragment(['receipt_number' => $transaction->receipt_number])
            ->assertJsonMissing(['receipt_number' => $otherTransaction->receipt_number]);

        $this->withToken($token)->getJson('/api/v1/patient/records')
            ->assertOk()
            ->assertJsonPath('teeth.3.status', 'filled')
            ->assertJsonFragment(['subjective' => 'No discomfort reported.']);

        $this->withToken($token)->getJson("/api/v1/patient/receipts/{$transaction->receipt_number}")
            ->assertOk()
            ->assertJsonPath('receipt_number', $transaction->receipt_number)
            ->assertJsonPath('patient_reg_number', $patient->reg_number);

        $this->withToken($token)->getJson("/api/v1/patient/receipts/{$otherTransaction->receipt_number}")
            ->assertNotFound();
    }

    public function test_patient_can_book_an_appointment_from_the_portal(): void
    {
        $this->seed();
        $this->travelTo('2026-12-01 09:00:00');

        $patient = Patient::factory()->withPortalPassword()->create();
        $otherPatient = Patient::factory()->withPortalPassword()->create();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();

        $token = $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->json('token');

        $this->withToken($token)->postJson('/api/v1/patient/appointments', [
            'patient_reg_number' => $otherPatient->reg_number,
            'service_code' => 'SRV-01',
            'staff_emp_number' => $dentist->emp_number,
            'scheduled_at' => '2026-12-02 10:00:00',
            'notes' => 'Follow-up pain',
        ])->assertCreated()
            ->assertJsonPath('appointment.patient_reg_number', $patient->reg_number)
            ->assertJsonPath('appointment.service_code', 'SRV-01');

        $this->assertDatabaseHas('appointments', [
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'scheduled_at' => '2026-12-02 10:00:00',
            'notes' => '[Patient Portal] Follow-up pain',
        ]);
        $this->assertDatabaseMissing('appointments', ['patient_reg_number' => $otherPatient->reg_number]);
        $this->assertSame('2026-12-02', $patient->fresh()->next_appt_date->toDateString());
    }

    public function test_patient_booking_validates_input_and_prevents_double_booking(): void
    {
        $this->seed();
        $this->travelTo('2026-12-01 09:00:00');

        $patient = Patient::factory()->withPortalPassword()->create();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();

        $token = $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->json('token');

        $this->withToken($token)->postJson('/api/v1/patient/appointments', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['service_code', 'staff_emp_number', 'scheduled_at']);

        $payload = [
            'service_code' => 'SRV-01',
            'staff_emp_number' => $dentist->emp_number,
            'scheduled_at' => '2026-12-02 10:00:00',
        ];

        $this->withToken($token)->postJson('/api/v1/patient/appointments', $payload)->assertCreated();

        $this->withToken($token)->postJson('/api/v1/patient/appointments', $payload)
            ->assertStatus(422)
            ->assertJsonPath(
                'message',
                'Schedule conflict: Dr. Andre Williams already has an appointment booked at 2026-12-02 10:00 AM.'
            );
    }

    public function test_patient_can_update_contact_details_and_change_password(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create();
        $token = $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->json('token');

        $this->withToken($token)->putJson('/api/v1/patient/profile', [
            'email' => 'updated.patient@example.com',
            'phone_number' => '876-555-0999',
            'address' => '12 New Road',
            'city' => 'Kingston',
            'state' => 'St. Andrew',
            'zip_code' => 'JMAAW09',
            'allergies' => 'Aspirin',
        ])->assertOk()
            ->assertJsonPath('patient.email', 'updated.patient@example.com');

        $this->assertDatabaseHas('patients', [
            'reg_number' => $patient->reg_number,
            'email' => 'updated.patient@example.com',
            'phone_number' => '876-555-0999',
        ]);

        $this->withToken($token)->putJson('/api/v1/patient/password', [
            'current_password' => 'Patient@RiteBrite2026',
            'new_password' => 'Updated@Patient2026',
            'new_password_confirmation' => 'Updated@Patient2026',
        ])->assertOk();

        $this->assertTrue(Hash::check('Updated@Patient2026', $patient->fresh()->password));

        $this->postJson('/api/v1/patient/login', [
            'email' => 'updated.patient@example.com',
            'password' => 'Patient@RiteBrite2026',
        ])->assertStatus(401);

        $this->postJson('/api/v1/patient/login', [
            'email' => 'updated.patient@example.com',
            'password' => 'Updated@Patient2026',
        ])->assertOk();
    }

    public function test_admin_can_reset_a_patient_password_and_revoke_existing_sessions(): void
    {
        $this->seed();

        $patient = Patient::factory()->withPortalPassword()->create();
        $existingToken = $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->json('token');

        Sanctum::actingAs(User::where('username', 'admin')->firstOrFail(), ['*']);

        $this->postJson("/api/v1/patients/{$patient->reg_number}/reset-password", [
            'password' => 'Reset@Patient2026',
            'password_confirmation' => 'Reset@Patient2026',
        ])->assertOk()
            ->assertJsonPath('temporary_password', 'Reset@Patient2026')
            ->assertJsonPath('patient.reg_number', $patient->reg_number);

        $this->assertTrue(Hash::check('Reset@Patient2026', $patient->fresh()->password));
        $this->assertDatabaseCount('personal_access_tokens', 0);

        $this->app['auth']->forgetGuards();

        $this->withToken($existingToken)->getJson('/api/v1/patient/me')->assertUnauthorized();
        $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->assertStatus(401);
        $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Reset@Patient2026',
        ])->assertOk();
    }

    public function test_admin_reset_generates_a_secure_temporary_password(): void
    {
        $this->seed();

        $patient = Patient::factory()->withPortalPassword()->create();

        Sanctum::actingAs(User::where('username', 'admin')->firstOrFail(), ['*']);

        $response = $this->postJson("/api/v1/patients/{$patient->reg_number}/reset-password", [])
            ->assertOk()
            ->assertJsonStructure(['message', 'temporary_password', 'patient']);

        $generatedPassword = $response->json('temporary_password');

        $this->assertSame(16, strlen($generatedPassword));
        $this->assertTrue(Hash::check($generatedPassword, $patient->fresh()->password));

        $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => $generatedPassword,
        ])->assertOk();
    }

    public function test_non_admin_staff_cannot_reset_a_patient_password(): void
    {
        $this->seed();

        $patient = Patient::factory()->withPortalPassword()->create();

        Sanctum::actingAs(User::where('username', 'reception')->firstOrFail(), ['*']);

        $this->postJson("/api/v1/patients/{$patient->reg_number}/reset-password", [
            'password' => 'Reception@Reset2026',
            'password_confirmation' => 'Reception@Reset2026',
        ])->assertForbidden()
            ->assertJsonPath('message', 'Forbidden: Insufficient role permissions.');

        $this->assertTrue(Hash::check('Patient@RiteBrite2026', $patient->fresh()->password));
    }

    public function test_admin_password_reset_rejects_a_short_custom_password(): void
    {
        $this->seed();

        $patient = Patient::factory()->withPortalPassword()->create();

        Sanctum::actingAs(User::where('username', 'admin')->firstOrFail(), ['*']);

        $this->postJson("/api/v1/patients/{$patient->reg_number}/reset-password", [
            'password' => 'short',
            'password_confirmation' => 'short',
        ])->assertStatus(422)->assertJsonValidationErrors('password');

        $this->assertTrue(Hash::check('Patient@RiteBrite2026', $patient->fresh()->password));
    }

    public function test_patient_logout_revokes_the_current_token(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create();
        $token = $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->json('token');

        $this->withToken($token)->postJson('/api/v1/patient/logout')->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);

        // The test HTTP kernel keeps the resolved guard between requests; a real
        // request boots a fresh guard and will reject the deleted token.
        $this->app['auth']->forgetGuards();

        $this->withToken($token)->getJson('/api/v1/patient/me')->assertUnauthorized();
    }

    public function test_patient_login_is_rate_limited(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create();

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/v1/patient/login', [
                'email' => $patient->email,
                'password' => 'WrongPassword1',
            ])->assertStatus(401);
        }

        $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'WrongPassword1',
        ])->assertStatus(429);
    }
}
