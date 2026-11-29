<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\InstallmentPlan;
use App\Models\InstallmentPlanItem;
use App\Models\Patient;
use App\Models\PatientDocument;
use App\Models\SignedDocument;
use App\Models\Transaction;
use Database\Seeders\RiteBriteSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PatientPortalFeaturesTest extends TestCase
{
    use RefreshDatabase;

    public function test_staff_shares_a_document_and_the_patient_can_list_and_download_it(): void
    {
        Storage::fake();
        $staffToken = $this->staffToken();
        $patient = Patient::factory()->withPortalPassword()->create();

        $this->withToken($staffToken)
            ->postJson("/api/v1/patients/{$patient->reg_number}/documents", [
                'title' => 'Treatment plan',
                'description' => 'Approved plan from your last visit.',
                'file' => UploadedFile::fake()->create('plan.pdf', 20, 'application/pdf'),
            ])->assertCreated()
            ->assertJsonPath('document.original_name', 'plan.pdf')
            ->assertJsonPath('document.uploaded_by', 'admin');

        $document = PatientDocument::where('patient_reg_number', $patient->reg_number)->firstOrFail();

        Storage::assertExists($document->file_path);

        $patientToken = $this->patientToken($patient);

        $this->withFreshToken($patientToken)
            ->getJson('/api/v1/patient/documents')
            ->assertOk()
            ->assertJsonFragment(['title' => 'Treatment plan']);

        $this->withFreshToken($patientToken)
            ->getJson("/api/v1/patient/documents/{$document->id}/download")
            ->assertOk();
    }

    public function test_patient_cannot_download_another_patients_document(): void
    {
        Storage::fake();
        $patient = Patient::factory()->withPortalPassword()->create();
        $otherDocument = PatientDocument::factory()->create();

        $this->withToken($this->patientToken($patient))
            ->getJson("/api/v1/patient/documents/{$otherDocument->id}/download")
            ->assertNotFound();
    }

    public function test_patient_submits_a_signed_intake_form_with_an_audit_record(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create();
        $appointment = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
        ]);
        $otherAppointment = Appointment::factory()->create();
        $patientToken = $this->patientToken($patient);

        $this->withFreshToken($patientToken)
            ->postJson('/api/v1/patient/intake-forms', [
                'appointment_id' => $appointment->id,
                'medical_conditions' => 'Asthma',
                'current_medications' => 'Ventolin',
                'allergies' => 'Penicillin',
                'smoking_status' => 'never',
                'pregnancy_status' => 'not_applicable',
                'additional_notes' => 'No changes since last visit.',
                'signed_name' => 'Jordan Patient',
            ])->assertCreated()
            ->assertJsonPath('form.is_complete', true)
            ->assertJsonPath('form.signed_name', 'Jordan Patient');

        $form = $patient->intakeForms()->firstOrFail();

        $this->assertNotNull($form->signed_at);
        $this->assertNotNull($form->ip_address);
        $this->assertNotNull($form->user_agent);

        $this->withFreshToken($patientToken)
            ->getJson('/api/v1/patient/intake-forms')
            ->assertOk()
            ->assertJsonStructure(['upcoming_appointments', 'forms']);

        $this->withFreshToken($patientToken)
            ->postJson('/api/v1/patient/intake-forms', [
                'appointment_id' => $otherAppointment->id,
                'signed_name' => 'Jordan Patient',
            ])->assertNotFound();
    }

    public function test_patient_signs_a_requested_consent_with_a_typed_name_and_audit_record(): void
    {
        $staffToken = $this->staffToken();
        $patient = Patient::factory()->withPortalPassword()->create();
        $appointment = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
        ]);

        $response = $this->withToken($staffToken)
            ->postJson("/api/v1/patients/{$patient->reg_number}/signatures", [
                'type' => 'consent',
                'title' => 'Treatment consent',
                'content' => 'I consent to the proposed dental treatment.',
                'appointment_id' => $appointment->id,
            ])->assertCreated()
            ->assertJsonPath('document.status', 'pending');

        $documentId = $response->json('document.id');
        $patientToken = $this->patientToken($patient);

        $this->withFreshToken($patientToken)
            ->getJson('/api/v1/patient/signed-documents')
            ->assertOk()
            ->assertJsonFragment(['id' => $documentId, 'status' => 'pending']);

        $this->withFreshToken($patientToken)
            ->postJson("/api/v1/patient/signed-documents/{$documentId}/sign", [
                'signed_name' => 'Jordan Patient',
            ])->assertOk()
            ->assertJsonPath('document.is_signed', true);

        $document = SignedDocument::findOrFail($documentId);

        $this->assertSame('signed', $document->status);
        $this->assertSame('Jordan Patient', $document->signed_name);
        $this->assertNotNull($document->signed_at);
        $this->assertNotNull($document->ip_address);
        $this->assertNotNull($document->user_agent);

        $this->withFreshToken($patientToken)
            ->postJson("/api/v1/patient/signed-documents/{$documentId}/sign", [
                'signed_name' => 'Jordan Patient',
            ])->assertStatus(422)
            ->assertJsonPath('message', 'This document has already been signed.');

        $otherDocument = SignedDocument::factory()->create(['status' => 'pending']);

        $this->withFreshToken($patientToken)
            ->postJson("/api/v1/patient/signed-documents/{$otherDocument->id}/sign", [
                'signed_name' => 'Jordan Patient',
            ])->assertNotFound();
    }

    public function test_installment_totals_are_validated_and_balances_reflect_payments(): void
    {
        $staffToken = $this->staffToken();
        $patient = Patient::factory()->withPortalPassword()->create();
        $dueDate = now()->addMonth()->toDateString();

        $response = $this->withToken($staffToken)
            ->postJson("/api/v1/patients/{$patient->reg_number}/installment-plans", [
                'title' => 'Orthodontic treatment',
                'total_amount' => 10000,
                'down_payment' => 1000,
                'frequency' => 'monthly',
                'start_date' => now()->addWeek()->toDateString(),
                'installments' => [
                    ['due_date' => $dueDate, 'amount' => 3000],
                    ['due_date' => $dueDate, 'amount' => 3000],
                    ['due_date' => $dueDate, 'amount' => 3000],
                ],
            ])->assertCreated();

        $planId = $response->json('plan.id');

        $this->assertSame(10000.0, (float) InstallmentPlan::findOrFail($planId)->total_amount);
        $this->assertDatabaseCount('installment_plan_items', 3);

        $this->withToken($staffToken)
            ->postJson("/api/v1/patients/{$patient->reg_number}/installment-plans", [
                'title' => 'Invalid plan',
                'total_amount' => 10000,
                'down_payment' => 1000,
                'frequency' => 'monthly',
                'start_date' => now()->addWeek()->toDateString(),
                'installments' => [
                    ['due_date' => $dueDate, 'amount' => 3000],
                ],
            ])->assertStatus(422)
            ->assertJsonValidationErrors('installments');

        $this->assertDatabaseCount('installment_plans', 1);

        $installment = InstallmentPlanItem::where('installment_plan_id', $planId)->firstOrFail();

        $this->withToken($staffToken)
            ->patchJson("/api/v1/patients/{$patient->reg_number}/installments/{$installment->id}")
            ->assertOk()
            ->assertJsonPath('installment.status', 'paid');

        $this->assertSame('paid', $installment->fresh()->status);
        $this->assertNotNull($installment->fresh()->paid_at);

        $appointment = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
        ]);
        $transaction = Transaction::create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $appointment->staff_emp_number,
            'appointment_id' => $appointment->id,
            'service_code' => $appointment->service_code,
            'amount_charged' => 5000,
            'insurance_covered' => 0,
            'patient_paid' => 2000,
            'balance_remaining' => 3000,
            'payment_method' => 'cash',
        ]);

        $this->withFreshToken($this->patientToken($patient))
            ->getJson('/api/v1/patient/installments')
            ->assertOk()
            ->assertJsonPath('plans.0.id', $planId)
            ->assertJsonPath('plans.0.paid_amount', 3000)
            ->assertJsonPath('total_balance', 6000)
            ->assertJsonPath('outstanding_invoices.0.receipt_number', $transaction->receipt_number);
    }

    private function staffToken(): string
    {
        $this->seed(RiteBriteSeeder::class);

        return $this->postJson('/api/v1/auth/login', [
            'username' => 'admin',
            'password' => 'Admin@RiteBrite2026',
        ])->json('token');
    }

    private function withFreshToken(string $token): self
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($token);
    }

    private function patientToken(Patient $patient): string
    {
        return $patient->createToken(
            'ritebrite-patient-portal',
            ['patient:self-service'],
            now()->addDays(30)
        )->plainTextToken;
    }
}
