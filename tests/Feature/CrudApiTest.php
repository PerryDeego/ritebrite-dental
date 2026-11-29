<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\Patient;
use App\Models\StaffMember;
use App\Models\User;
use Database\Seeders\RiteBriteSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CrudApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_patient_records_can_be_created_updated_and_deleted(): void
    {
        $this->authenticateAsAdmin();

        $created = $this->postJson('/api/v1/patients', [
            'first_name' => 'Test',
            'last_name' => 'Patient',
            'email' => 'test.patient@example.com',
            'phone_number' => '876-555-0199',
            'date_of_birth' => '1990-01-15',
            'gender' => 'Female',
            'address' => '1 Test Lane',
            'city' => 'Kingston',
            'state' => 'St. Andrew',
            'zip_code' => 'JMAAW01',
            'allergies' => 'None',
        ]);

        $created->assertCreated();
        $created->assertJsonPath('patient.first_name', 'Test');

        $registration = $created->json('patient.reg_number');
        $this->assertDatabaseHas('patients', [
            'reg_number' => $registration,
            'last_name' => 'Patient',
        ]);

        $this->putJson("/api/v1/patients/{$registration}", [
            'phone_number' => '876-555-0200',
        ])
            ->assertOk()
            ->assertJsonPath('patient.phone_number', '876-555-0200');

        $this->deleteJson("/api/v1/patients/{$registration}")->assertOk();

        $this->assertDatabaseMissing('patients', ['reg_number' => $registration]);
    }

    public function test_appointments_can_be_created_updated_cancelled_and_deleted(): void
    {
        $this->authenticateAsAdmin();

        $patient = $this->createPatient();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();
        $scheduledAt = now()->addDays(3)->setTime(10, 0)->toDateTimeString();

        $created = $this->postJson('/api/v1/appointments', [
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => $scheduledAt,
            'notes' => 'Initial visit',
        ]);

        $created->assertCreated();
        $created->assertJsonPath('appointment.status', 'scheduled');

        $appointmentId = $created->json('appointment.id');
        $this->assertDatabaseHas('appointments', [
            'id' => $appointmentId,
            'patient_reg_number' => $patient->reg_number,
        ]);

        $this->putJson("/api/v1/appointments/{$appointmentId}", [
            'notes' => 'Follow-up notes',
            'status' => 'completed',
        ])
            ->assertOk()
            ->assertJsonPath('appointment.notes', 'Follow-up notes');

        $this->patchJson("/api/v1/appointments/{$appointmentId}/cancel")->assertOk();

        $this->assertDatabaseHas('appointments', [
            'id' => $appointmentId,
            'status' => 'cancelled',
        ]);

        $this->deleteJson("/api/v1/appointments/{$appointmentId}")->assertOk();

        $this->assertDatabaseMissing('appointments', ['id' => $appointmentId]);
    }

    public function test_past_appointment_can_be_updated_without_rescheduling(): void
    {
        $this->authenticateAsAdmin();

        $patient = $this->createPatient();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();

        $appointment = Appointment::create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => now()->subWeek()->setTime(10, 0),
            'status' => 'completed',
        ]);

        $this->putJson("/api/v1/appointments/{$appointment->id}", [
            'notes' => 'Chart updated after visit.',
        ])
            ->assertOk()
            ->assertJsonPath('appointment.notes', 'Chart updated after visit.');

        $this->assertDatabaseHas('appointments', [
            'id' => $appointment->id,
            'notes' => 'Chart updated after visit.',
        ]);
    }

    public function test_patient_notices_can_be_created_updated_and_deleted(): void
    {
        $this->authenticateAsAdmin();

        $patient = $this->createPatient();

        $created = $this->postJson('/api/v1/notifications', [
            'patient_reg_number' => $patient->reg_number,
            'channel' => 'sms',
            'message' => 'Your next visit is due.',
            'status' => 'sent',
        ]);

        $created->assertCreated();
        $created->assertJsonPath('notification.patient_reg_number', $patient->reg_number);

        $notificationId = $created->json('notification.id');
        $this->assertDatabaseHas('notifications', [
            'id' => $notificationId,
            'patient_name' => $patient->full_name,
        ]);

        $this->putJson("/api/v1/notifications/{$notificationId}", [
            'message' => 'Updated reminder message.',
            'status' => 'delivered',
        ])
            ->assertOk()
            ->assertJsonPath('notification.status', 'delivered');

        $this->deleteJson("/api/v1/notifications/{$notificationId}")->assertOk();

        $this->assertDatabaseMissing('notifications', ['id' => $notificationId]);
    }

    public function test_staff_members_can_be_onboarded_updated_and_removed(): void
    {
        $this->authenticateAsAdmin();

        $created = $this->postJson('/api/v1/hr/staff', [
            'first_name' => 'New',
            'last_name' => 'Dentist',
            'contact_number' => '876-555-0198',
            'specialisation' => 'Dentist',
            'username' => 'new.dentist',
            'password' => 'Password123!',
            'role' => 'dentist',
            'is_active' => true,
        ]);

        $created->assertCreated();
        $created->assertJsonPath('staff.first_name', 'New');

        $employmentNumber = $created->json('staff.emp_number');
        $this->assertDatabaseHas('staff_members', [
            'emp_number' => $employmentNumber,
            'specialisation' => 'Dentist',
        ]);

        $this->putJson("/api/v1/hr/staff/{$employmentNumber}", [
            'first_name' => 'Updated',
            'last_name' => 'Dentist',
            'contact_number' => '876-555-0197',
            'specialisation' => 'Dentist',
            'role' => 'dentist',
            'is_active' => false,
        ])
            ->assertOk()
            ->assertJsonPath('staff.first_name', 'Updated');

        $this->deleteJson("/api/v1/hr/staff/{$employmentNumber}")->assertOk();

        $this->assertDatabaseMissing('staff_members', ['emp_number' => $employmentNumber]);
        $this->assertDatabaseMissing('users', ['username' => 'new.dentist']);
    }

    public function test_custom_roles_and_user_accounts_can_be_managed(): void
    {
        $this->authenticateAsAdmin();

        $role = $this->postJson('/api/v1/hr/roles', [
            'name' => 'Research Assistant',
            'slug' => 'research_assistant',
            'is_clinical' => false,
            'permissions' => ['patients'],
        ]);

        $role->assertCreated();
        $role->assertJsonPath('role.slug', 'research_assistant');

        $roleId = $role->json('role.id');

        $user = $this->postJson('/api/v1/hr/users', [
            'first_name' => 'Test',
            'last_name' => 'Assistant',
            'username' => 'research.assistant',
            'email' => 'research.assistant@example.com',
            'password' => 'Password123!',
            'role' => 'research_assistant',
            'contact_number' => '876-555-0196',
            'specialisation' => 'Administration',
        ]);

        $user->assertCreated();
        $user->assertJsonPath('user.role', 'research_assistant');

        $userId = $user->json('user.id');
        $this->assertDatabaseHas('users', [
            'id' => $userId,
            'username' => 'research.assistant',
        ]);

        $this->putJson("/api/v1/hr/roles/{$roleId}", [
            'name' => 'Research Coordinator',
            'permissions' => ['patients', 'reports'],
        ])
            ->assertOk()
            ->assertJsonPath('role.name', 'Research Coordinator');

        $this->putJson("/api/v1/hr/users/{$userId}", [
            'first_name' => 'Test',
            'last_name' => 'Assistant',
            'email' => 'research.assistant@example.com',
            'role' => 'front_desk',
            'is_locked' => true,
        ])
            ->assertOk()
            ->assertJsonPath('user.role', 'front_desk');

        $this->deleteJson("/api/v1/hr/users/{$userId}")->assertOk();
        $this->deleteJson("/api/v1/hr/roles/{$roleId}")->assertOk();

        $this->assertDatabaseMissing('users', ['id' => $userId]);
        $this->assertDatabaseMissing('roles', ['id' => $roleId]);
    }

    public function test_checkout_previews_split_and_generates_a_receipt(): void
    {
        $this->authenticateAsAdmin();

        $patient = $this->createPatient();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();

        $this->postJson('/api/v1/transactions/preview', [
            'patient_reg_number' => $patient->reg_number,
            'service_code' => 'SRV-01',
            'use_health_card' => true,
        ])
            ->assertOk()
            ->assertJsonPath('breakdown.amount_charged', 4500)
            ->assertJsonPath('breakdown.insurance_covered', 3600)
            ->assertJsonPath('breakdown.patient_responsibility', 900);

        $checkout = $this->postJson('/api/v1/transactions/checkout', [
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'use_health_card' => true,
            'patient_paid' => 900,
            'payment_method' => 'cash',
        ]);

        $checkout->assertCreated();

        $receiptNumber = $checkout->json('receipt.receipt_number');
        $this->assertDatabaseHas('transactions', [
            'receipt_number' => $receiptNumber,
            'patient_reg_number' => $patient->reg_number,
        ]);

        $this->getJson("/api/v1/transactions/{$receiptNumber}/receipt")
            ->assertOk()
            ->assertJsonPath('receipt_number', $receiptNumber);
    }

    public function test_front_desk_cannot_access_admin_only_hr_endpoints(): void
    {
        $this->seed(RiteBriteSeeder::class);

        $frontDesk = User::where('username', 'reception')->firstOrFail();
        Sanctum::actingAs($frontDesk, ['*']);

        $this->getJson('/api/v1/hr/config')->assertStatus(403);
        $this->getJson('/api/v1/patients')->assertOk();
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
            'first_name' => 'Crud',
            'last_name' => 'Patient',
            'email' => 'crud.patient@example.com',
            'phone_number' => '876-555-0195',
            'date_of_birth' => '1985-06-20',
            'gender' => 'Male',
            'address' => '5 Test Road',
            'city' => 'Kingston',
            'state' => 'St. Andrew',
            'zip_code' => 'JMAAW02',
        ]);
    }
}
