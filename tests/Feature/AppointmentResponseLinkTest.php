<?php

namespace Tests\Feature;

use App\Enums\AppointmentStatus;
use App\Models\Appointment;
use App\Models\AppointmentResponseToken;
use App\Models\Patient;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AppointmentResponseLinkTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_can_view_and_confirm_a_single_use_appointment_link(): void
    {
        $appointment = Appointment::factory()->create([
            'scheduled_at' => now()->addDays(2),
        ]);
        $token = AppointmentResponseToken::issueFor($appointment);

        $this->getJson("/api/v1/appointment-links/{$token}")
            ->assertOk()
            ->assertJsonPath('appointment.id', $appointment->id)
            ->assertJsonPath('appointment.patient_name', $appointment->patient->full_name)
            ->assertJsonPath('appointment.service_name', $appointment->service->service_name)
            ->assertJsonPath('appointment.doctor_name', $appointment->doctor->full_name)
            ->assertJsonPath('appointment.status', AppointmentStatus::Scheduled->value)
            ->assertJsonPath('staff_emp_number', $appointment->staff_emp_number)
            ->assertJsonStructure(['expires_at']);

        $this->postJson("/api/v1/appointment-links/{$token}/confirm")
            ->assertOk()
            ->assertJsonPath('appointment.status', AppointmentStatus::Scheduled->value)
            ->assertJsonPath('appointment.confirmed_at', $appointment->fresh()->confirmed_at?->toJSON());

        $this->assertNotNull($appointment->fresh()->confirmed_at);
        $this->assertNotNull(AppointmentResponseToken::first()->used_at);

        $this->postJson("/api/v1/appointment-links/{$token}/confirm")->assertNotFound();
    }

    public function test_expired_and_tampered_appointment_links_are_rejected(): void
    {
        $appointment = Appointment::factory()->create();
        $expiredToken = AppointmentResponseToken::issueFor($appointment);
        AppointmentResponseToken::where('token_hash', hash('sha256', $expiredToken))
            ->update(['expires_at' => now()->subMinute()]);

        $this->getJson("/api/v1/appointment-links/{$expiredToken}")
            ->assertNotFound()
            ->assertJsonPath('message', 'This appointment link is invalid, expired, or has already been used.');

        $validToken = AppointmentResponseToken::issueFor($appointment);

        $this->getJson("/api/v1/appointment-links/{$validToken}tampered")->assertNotFound();
    }

    public function test_public_can_reschedule_and_confirm_from_a_link_and_conflicts_are_rejected(): void
    {
        $appointment = Appointment::factory()->create([
            'scheduled_at' => now()->addDays(2),
        ]);
        $token = AppointmentResponseToken::issueFor($appointment);
        $newSlot = now()->addDays(4)->setTime(11, 0)->toDateTimeString();

        $this->postJson("/api/v1/appointment-links/{$token}/reschedule", [
            'scheduled_at' => $newSlot,
        ])->assertOk()
            ->assertJsonPath('appointment.scheduled_at', $appointment->fresh()->scheduled_at->toJSON());

        $this->assertSame($newSlot, $appointment->fresh()->scheduled_at->toDateTimeString());
        $this->assertNotNull($appointment->fresh()->confirmed_at);
        $this->assertNotNull(AppointmentResponseToken::first()->used_at);

        $secondAppointment = Appointment::factory()->create([
            'staff_emp_number' => $appointment->staff_emp_number,
            'scheduled_at' => now()->addDays(5),
        ]);
        $conflictSlot = now()->addDays(5)->setTime(12, 0)->toDateTimeString();
        Appointment::factory()->create([
            'staff_emp_number' => $appointment->staff_emp_number,
            'scheduled_at' => $conflictSlot,
        ]);
        $conflictToken = AppointmentResponseToken::issueFor($secondAppointment);

        $this->postJson("/api/v1/appointment-links/{$conflictToken}/reschedule", [
            'scheduled_at' => $conflictSlot,
        ])->assertStatus(422)->assertJsonPath('message', 'Schedule conflict: Time slot '.now()->addDays(5)->setTime(12, 0)->format('Y-m-d h:i A').' is unavailable.');
    }

    public function test_patient_can_issue_a_response_link_only_for_their_own_appointment(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create();
        $appointment = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
        ]);
        $otherAppointment = Appointment::factory()->create();
        $token = $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->json('token');

        $response = $this->withToken($token)
            ->postJson("/api/v1/patient/appointments/{$appointment->id}/response-link")
            ->assertCreated()
            ->assertJsonStructure(['message', 'url', 'expires_at']);

        $linkToken = Str::after($response->json('url'), 'token=');

        $this->getJson("/api/v1/appointment-links/{$linkToken}")->assertOk();

        $this->withToken($token)
            ->postJson("/api/v1/patient/appointments/{$otherAppointment->id}/response-link")
            ->assertNotFound();
    }

    public function test_patient_token_cannot_use_the_staff_response_link_endpoint(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create();
        $appointment = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
        ]);
        $token = $this->postJson('/api/v1/patient/login', [
            'email' => $patient->email,
            'password' => 'Patient@RiteBrite2026',
        ])->json('token');

        $this->withToken($token)
            ->postJson("/api/v1/appointments/{$appointment->id}/response-link")
            ->assertForbidden()
            ->assertJsonPath('message', 'Staff portal access is required for this resource.');

        $this->assertDatabaseCount('appointment_response_tokens', 0);
    }
}
