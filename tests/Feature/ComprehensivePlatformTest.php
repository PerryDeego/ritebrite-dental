<?php

namespace Tests\Feature;

use App\Models\Appointment;
use App\Models\AppointmentWaitlist;
use App\Models\AuditLog;
use App\Models\Conversation;
use App\Models\ConversationMessage;
use App\Models\LabCase;
use App\Models\Notification;
use App\Models\Patient;
use App\Models\PostOperativeInstruction;
use App\Models\Role;
use App\Models\ScribeDraft;
use App\Models\StaffMember;
use App\Models\Transaction;
use App\Models\TreatmentPlan;
use App\Models\User;
use Carbon\Carbon;
use Database\Seeders\RiteBriteSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class ComprehensivePlatformTest extends TestCase
{
    use RefreshDatabase;

    public function test_waitlist_promotion_checks_in_patient_and_detects_conflicts(): void
    {
        $staffToken = $this->staffToken();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();
        $slot = now()->next(Carbon::MONDAY)->setTime(10, 0)->toDateTimeString();
        $patient = Patient::factory()->create();
        $waitingPatient = Patient::factory()->create();

        $appointment = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => $slot,
        ]);

        $waitlistResponse = $this->actingWith($staffToken)
            ->postJson('/api/v1/scheduling/waitlist', [
                'patient_reg_number' => $waitingPatient->reg_number,
                'service_code' => 'SRV-01',
                'preferred_staff_emp_number' => $dentist->emp_number,
                'requested_for' => $slot,
                'priority' => 'high',
            ])->assertCreated();

        $waitlistId = $waitlistResponse->json('waitlist.id');

        $this->actingWith($staffToken)
            ->patchJson("/api/v1/appointments/{$appointment->id}/cancel")
            ->assertOk()
            ->assertJsonPath('waitlist_promoted.waitlist_id', $waitlistId);

        $this->assertSame('fulfilled', AppointmentWaitlist::findOrFail($waitlistId)->status);

        $promoted = Appointment::where('patient_reg_number', $waitingPatient->reg_number)
            ->where('scheduled_at', $slot)
            ->firstOrFail();

        $this->assertSame($promoted->id, (int) AppointmentWaitlist::findOrFail($waitlistId)->fulfilled_appointment_id);

        $this->actingWith($staffToken)
            ->postJson('/api/v1/scheduling/check-conflict', [
                'staff_emp_number' => $dentist->emp_number,
                'scheduled_at' => $slot,
            ])
            ->assertOk()
            ->assertJsonPath('available', false)
            ->assertJsonCount(1, 'conflicts');
    }

    public function test_treatment_plan_lifecycle_and_payment_simulation_are_patient_scoped(): void
    {
        $staffToken = $this->staffToken();
        $patient = Patient::factory()->withPortalPassword()->create();
        $otherPatient = Patient::factory()->withPortalPassword()->create();
        $otherPlan = TreatmentPlan::factory()->sent()->create([
            'patient_reg_number' => $otherPatient->reg_number,
        ]);

        $created = $this->actingWith($staffToken)
            ->postJson("/api/v1/patients/{$patient->reg_number}/treatment-plans", [
                'title' => 'Restorative care',
                'items' => [
                    [
                        'service_code' => 'SRV-01',
                        'quantity' => 2,
                        'unit_cost' => 1000,
                    ],
                ],
            ])->assertCreated();

        $planId = $created->json('plan.id');

        $this->assertSame(2000.0, (float) $created->json('plan.total_amount'));
        $this->assertSame(1, TreatmentPlan::findOrFail($planId)->items()->count());
        $this->assertDatabaseHas('treatment_plan_items', [
            'treatment_plan_id' => $planId,
            'quantity' => 2,
            'unit_cost' => 1000,
        ]);

        $this->actingWith($staffToken)
            ->patchJson("/api/v1/treatment-plans/{$planId}/send")
            ->assertOk()
            ->assertJsonPath('plan.status', 'sent');

        $patientToken = $this->patientToken($patient);

        $this->actingWith($patientToken)
            ->getJson('/api/v1/patient/treatment-plans')
            ->assertOk()
            ->assertJsonFragment(['id' => $planId]);

        $simulation = $this->actingWith($patientToken)
            ->postJson('/api/v1/patient/treatment-plans/simulate', [
                'plan_id' => $planId,
                'down_payment' => 1000,
                'frequency' => 'monthly',
                'use_health_card' => true,
            ])->assertOk();

        $this->assertSame(2000.0, (float) $simulation->json('subtotal'));
        $this->assertSame(1600.0, (float) $simulation->json('insurance_covered'));
        $this->assertSame(400.0, (float) $simulation->json('patient_responsibility'));
        $this->assertSame(400.0, (float) $simulation->json('down_payment'));
        $this->assertSame(12, (int) $simulation->json('installments.count'));
        $this->assertSame(0.0, (float) $simulation->json('installments.amount'));

        $this->actingWith($patientToken)
            ->postJson("/api/v1/patient/treatment-plans/{$otherPlan->id}/respond", [
                'decision' => 'approved',
            ])->assertForbidden();

        $this->actingWith($patientToken)
            ->postJson("/api/v1/patient/treatment-plans/{$planId}/respond", [
                'decision' => 'approved',
                'notes' => 'Ready to proceed.',
            ])->assertOk()
            ->assertJsonPath('plan.status', 'approved');

        $this->actingWith($patientToken)
            ->getJson('/api/v1/patient/care-plan')
            ->assertOk()
            ->assertJsonPath('progress.total', 4)
            ->assertJsonPath('progress.completed', 3)
            ->assertJsonPath('tasks.2.complete', true);
    }

    public function test_post_operative_instructions_are_issued_and_acknowledged_by_the_owner(): void
    {
        $staffToken = $this->staffToken();
        $patient = Patient::factory()->withPortalPassword()->create();
        $otherPatient = Patient::factory()->withPortalPassword()->create();

        $created = $this->actingWith($staffToken)
            ->postJson("/api/v1/patients/{$patient->reg_number}/post-op-instructions", [
                'title' => 'After your extraction',
                'body' => 'Avoid rinsing for 24 hours.',
                'send_now' => true,
            ])->assertCreated();

        $instructionId = $created->json('instruction.id');

        $this->actingWith($staffToken)
            ->getJson("/api/v1/patients/{$patient->reg_number}/post-op-instructions")
            ->assertOk()
            ->assertJsonFragment(['id' => $instructionId]);

        $patientToken = $this->patientToken($patient);
        $otherPatientToken = $this->patientToken($otherPatient);

        $this->actingWith($otherPatientToken)
            ->patchJson("/api/v1/patient/post-op-instructions/{$instructionId}/acknowledge")
            ->assertForbidden();

        $this->actingWith($patientToken)
            ->getJson('/api/v1/patient/post-op-instructions')
            ->assertOk()
            ->assertJsonFragment(['id' => $instructionId]);

        $this->actingWith($patientToken)
            ->patchJson("/api/v1/patient/post-op-instructions/{$instructionId}/acknowledge")
            ->assertOk();

        $this->assertNotNull(PostOperativeInstruction::findOrFail($instructionId)->acknowledged_at);
    }

    public function test_chairside_queue_flags_alerts_and_promotes_reviewed_drafts(): void
    {
        $staffToken = $this->staffToken();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();
        $patient = Patient::factory()->create([
            'allergies' => 'Penicillin',
            'outstanding_balance' => 2500,
        ]);
        $appointment = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => now()->setTime(11, 0),
        ]);
        LabCase::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'appointment_id' => $appointment->id,
            'status' => 'ready',
        ]);

        $today = $this->actingWith($staffToken)
            ->getJson('/api/v1/chairside/today')
            ->assertOk();

        $today->assertJsonFragment(['status' => 'ready'])
            ->assertJsonFragment(['alerts' => [
                'Allergies: Penicillin',
                'Outstanding balance',
                'Arrival not confirmed',
            ]]);

        $this->actingWith($staffToken)
            ->postJson('/api/v1/chairside/soap-templates', [
                'name' => 'Extraction review',
                'subjective' => 'Pain after extraction.',
                'objective' => 'Socket healing well.',
                'assessment' => 'Normal recovery.',
                'plan' => 'Review in one week.',
                'is_active' => true,
            ])->assertCreated();

        $this->assertDatabaseHas('soap_templates', ['name' => 'Extraction review']);

        $labCase = $this->actingWith($staffToken)
            ->postJson('/api/v1/chairside/lab-cases', [
                'patient_reg_number' => $patient->reg_number,
                'appointment_id' => $appointment->id,
                'lab_name' => 'Bright Lab',
                'case_type' => 'Crown',
                'status' => 'pending',
                'due_date' => now()->addWeek()->toDateString(),
            ])->assertCreated()
            ->json('lab_case.id');

        $this->actingWith($staffToken)
            ->patchJson("/api/v1/chairside/lab-cases/{$labCase}", ['status' => 'ready'])
            ->assertOk()
            ->assertJsonPath('lab_case.status', 'ready');

        $draft = ScribeDraft::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'appointment_id' => $appointment->id,
        ]);

        $this->actingWith($staffToken)
            ->postJson("/api/v1/chairside/scribe-drafts/{$draft->id}/promote")
            ->assertCreated();

        $this->assertDatabaseHas('clinical_notes', [
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
        ]);
        $this->assertSame('reviewed', $draft->fresh()->status);
    }

    public function test_billing_aging_estimates_and_reminders_follow_clinic_rules(): void
    {
        $staffToken = $this->staffToken();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();
        $patient = Patient::factory()->create([
            'last_appt_date' => now()->subDays(100)->toDateString(),
            'outstanding_balance' => 5000,
        ]);

        $transaction = Transaction::create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'amount_charged' => 4500,
            'insurance_covered' => 3600,
            'patient_paid' => 1500,
            'balance_remaining' => 3000,
            'payment_method' => 'cash',
        ]);

        Transaction::whereKey($transaction->receipt_number)
            ->update(['created_at' => now()->subDays(95)]);

        $aging = $this->actingWith($staffToken)
            ->getJson('/api/v1/billing/aging')
            ->assertOk();

        $this->assertSame(3000.0, (float) $aging->json('patients.0.total_balance'));
        $this->assertSame(3000.0, (float) $aging->json('summary.days_90_plus'));

        $estimate = $this->actingWith($staffToken)
            ->postJson('/api/v1/billing/estimates/simulate', [
                'patient_reg_number' => $patient->reg_number,
                'items' => [
                    ['service_code' => 'SRV-01', 'quantity' => 2],
                ],
                'use_health_card' => true,
            ])->assertOk();

        $this->assertSame(9000.0, (float) $estimate->json('subtotal'));
        $this->assertSame(7200.0, (float) $estimate->json('breakdown.insurance_covered'));
        $this->assertSame(1800.0, (float) $estimate->json('breakdown.patient_responsibility'));

        $this->actingWith($staffToken)
            ->postJson('/api/v1/billing/estimates', [
                'patient_reg_number' => $patient->reg_number,
                'title' => 'Crown estimate',
                'payload' => ['items' => [['service_code' => 'SRV-01', 'quantity' => 2]]],
                'subtotal' => 9000,
                'insurance_estimate' => 7200,
                'patient_responsibility' => 1800,
            ])->assertCreated();

        $this->assertDatabaseHas('fee_estimates', ['title' => 'Crown estimate']);

        $reminders = $this->actingWith($staffToken)
            ->getJson('/api/v1/billing/reminders')
            ->assertOk();

        $reminders->assertJsonFragment(['level' => 'escalation']);

        $payload = ['patient_reg_numbers' => [$patient->reg_number]];

        $this->actingWith($staffToken)
            ->postJson('/api/v1/billing/reminders/dispatch', $payload)
            ->assertOk()
            ->assertJsonPath('patients.0', $patient->reg_number);

        $this->actingWith($staffToken)
            ->postJson('/api/v1/billing/reminders/dispatch', $payload)
            ->assertOk()
            ->assertJsonPath('patients', []);

        $this->assertSame(1, Notification::where('patient_reg_number', $patient->reg_number)->count());
    }

    public function test_inbox_triage_applies_content_rules_and_saved_replies_are_manageable(): void
    {
        $staffToken = $this->staffToken();
        $conversation = Conversation::factory()->create();

        ConversationMessage::factory()->create([
            'conversation_id' => $conversation->id,
            'sender_type' => 'visitor',
            'body' => 'Urgent pain and my balance is wrong.',
        ]);

        $triage = $this->actingWith($staffToken)
            ->postJson("/api/v1/inbox/conversations/{$conversation->id}/auto-triage")
            ->assertOk();

        $triage->assertJsonPath('triage.priority', 'urgent')
            ->assertJsonPath('triage.tags.0', 'billing')
            ->assertJsonPath('triage.tags.1', 'urgent-care');

        $this->assertSame('urgent', $conversation->fresh()->priority);

        $this->actingWith($staffToken)
            ->getJson('/api/v1/inbox/sla-board')
            ->assertOk()
            ->assertJsonFragment(['id' => $conversation->id]);

        $this->actingWith($staffToken)
            ->patchJson("/api/v1/inbox/conversations/{$conversation->id}/triage", [
                'priority' => 'low',
                'tags' => ['follow-up'],
            ])->assertOk()
            ->assertJsonPath('conversation.priority', 'low');

        $replyId = $this->actingWith($staffToken)
            ->postJson('/api/v1/inbox/canned-replies', [
                'title' => 'Billing question',
                'category' => 'billing',
                'body' => 'Our team will review your balance today.',
            ])->assertCreated()
            ->json('canned_reply.id');

        $this->actingWith($staffToken)
            ->putJson("/api/v1/inbox/canned-replies/{$replyId}", ['title' => 'Billing follow-up'])
            ->assertOk()
            ->assertJsonPath('canned_reply.title', 'Billing follow-up');

        $this->actingWith($staffToken)
            ->deleteJson("/api/v1/inbox/canned-replies/{$replyId}")
            ->assertOk();

        $this->assertDatabaseMissing('canned_replies', ['id' => $replyId]);
    }

    public function test_analytics_reports_exports_and_saved_views_are_available_to_staff(): void
    {
        $staffToken = $this->staffToken();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();
        $patient = Patient::factory()->create();
        $from = now()->subDays(7)->toDateString();
        $to = now()->toDateString();

        Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => now()->subDays(2)->setTime(9, 0),
            'status' => 'completed',
        ]);

        Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => now()->subDays(2)->setTime(10, 0),
            'status' => 'completed',
        ]);

        $appointment = $patient->appointments()->firstOrFail();

        Transaction::create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'appointment_id' => $appointment->id,
            'service_code' => 'SRV-01',
            'amount_charged' => 1000,
            'insurance_covered' => 400,
            'patient_paid' => 600,
            'balance_remaining' => 0,
            'payment_method' => 'cash',
        ]);

        $query = http_build_query(['report' => 'appointments', 'date_from' => $from, 'date_to' => $to]);

        $this->actingWith($staffToken)
            ->getJson("/api/v1/analytics/report?{$query}")
            ->assertOk()
            ->assertJsonPath('summary.total', 2)
            ->assertJsonPath('summary.completed', 2);

        $income = $this->actingWith($staffToken)
            ->getJson('/api/v1/analytics/report?'.http_build_query([
                'report' => 'income',
                'date_from' => $from,
                'date_to' => $to,
            ]))->assertOk();

        $this->assertSame(600.0, (float) $income->json('summary.total_collected'));

        $this->actingWith($staffToken)
            ->getJson('/api/v1/analytics/report?'.http_build_query([
                'report' => 'treatments',
                'date_from' => $from,
                'date_to' => $to,
            ]))
            ->assertOk()
            ->assertJsonPath('summary.total_visits', 2);

        $this->actingWith($staffToken)
            ->getJson("/api/v1/analytics/drilldown?type=appointment&id={$appointment->id}")
            ->assertOk()
            ->assertJsonPath('patient_reg_number', $patient->reg_number);

        $export = $this->actingWith($staffToken)
            ->get("/api/v1/analytics/export?{$query}")
            ->assertOk()
            ->assertHeader('Content-Type', 'text/csv; charset=utf-8');

        $this->assertStringContainsString($patient->reg_number, $export->streamedContent());

        $viewId = $this->actingWith($staffToken)
            ->postJson('/api/v1/analytics/saved-views', [
                'name' => 'This week',
                'report_type' => 'appointments',
                'filters' => ['date_from' => $from, 'date_to' => $to],
            ])->assertCreated()
            ->json('view.id');

        $this->actingWith($staffToken)
            ->getJson('/api/v1/analytics/saved-views')
            ->assertOk()
            ->assertJsonFragment(['id' => $viewId]);

        $this->actingWith($staffToken)
            ->deleteJson("/api/v1/analytics/saved-views/{$viewId}")
            ->assertOk();

        $this->assertDatabaseMissing('saved_report_views', ['id' => $viewId]);
    }

    public function test_governance_audit_sessions_and_role_matrix_are_admin_scoped(): void
    {
        $staffToken = $this->staffToken();
        $admin = User::where('username', 'admin')->firstOrFail();
        $audit = AuditLog::factory()->create([
            'user_id' => $admin->id,
            'action' => 'WORKFLOW_TEST',
        ]);

        $this->actingWith($staffToken)
            ->getJson('/api/v1/hr/audit-logs?action=WORKFLOW_TEST')
            ->assertOk()
            ->assertJsonPath('data.0.action', 'WORKFLOW_TEST');

        $roleMatrix = $this->actingWith($staffToken)
            ->getJson('/api/v1/hr/role-matrix')
            ->assertOk()
            ->assertJsonFragment(['slug' => 'admin_hr'])
            ->json('roles');

        $adminRole = collect($roleMatrix)->firstWhere('slug', 'admin_hr');

        $this->assertSame(true, $adminRole['matrix']['billing']);

        $receptionToken = $this->postJson('/api/v1/auth/login', [
            'username' => 'reception',
            'password' => 'Desk@RiteBrite2026',
        ])->assertOk()->json('token');

        $receptionAccessToken = PersonalAccessToken::where('tokenable_id', User::where('username', 'reception')->value('id'))
            ->firstOrFail();

        $this->actingWith($staffToken)
            ->getJson('/api/v1/governance/sessions')
            ->assertOk()
            ->assertJsonFragment(['username' => 'reception']);

        $this->actingWith($staffToken)
            ->deleteJson("/api/v1/governance/sessions/{$receptionAccessToken->id}")
            ->assertOk();

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $receptionAccessToken->id]);

        $patient = Patient::factory()->withPortalPassword()->create();

        $this->actingWith($this->patientToken($patient))
            ->getJson('/api/v1/governance/sessions')
            ->assertForbidden();

        $this->assertNotNull($audit->created_at);
    }

    public function test_governance_does_not_mark_bearer_sessions_as_current_for_cookie_auth(): void
    {
        $this->staffToken();
        $admin = User::where('username', 'admin')->firstOrFail();

        $sessions = $this->actingAs($admin, 'web')
            ->getJson('/api/v1/governance/sessions')
            ->assertOk()
            ->json();

        $this->assertNotEmpty($sessions);

        foreach ($sessions as $session) {
            $this->assertFalse($session['is_current']);
        }
    }

    public function test_patient_token_cannot_reach_new_staff_workflow_routes(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create();
        $token = $this->patientToken($patient);

        $requests = [
            ['get', '/api/v1/scheduling/waitlist'],
            ['get', '/api/v1/chairside/today'],
            ['get', '/api/v1/billing/aging'],
            ['get', '/api/v1/analytics/report?report=appointments'],
            ['get', '/api/v1/governance/sessions'],
            ['get', '/api/v1/hr/audit-logs'],
            ['post', '/api/v1/billing/reminders/dispatch'],
        ];

        foreach ($requests as [$method, $url]) {
            $this->actingWith($token)
                ->json($method, $url, $method === 'post' ? ['patient_reg_numbers' => [$patient->reg_number]] : [])
                ->assertForbidden();
        }

        $this->actingWith($this->staffToken())
            ->getJson('/api/v1/patient/care-plan')
            ->assertForbidden();
    }

    public function test_waitlist_offers_are_single_use_and_writes_require_scheduling_permission(): void
    {
        $staffToken = $this->staffToken();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();
        $surgeon = StaffMember::where('specialisation', 'Dental Surgeon')->firstOrFail();
        $patient = Patient::factory()->create();
        $slot = now()->addDay()->setTime(10, 0)->toDateTimeString();

        $appointment = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => $slot,
        ]);

        $entry = AppointmentWaitlist::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'service_code' => 'SRV-01',
            'preferred_staff_emp_number' => $dentist->emp_number,
            'requested_for' => $slot,
            'status' => 'fulfilled',
            'fulfilled_appointment_id' => $appointment->id,
        ]);

        $appointmentCount = Appointment::count();

        $this->actingWith($staffToken)
            ->postJson("/api/v1/scheduling/waitlist/{$entry->id}/offer")
            ->assertStatus(422)
            ->assertJsonPath('message', 'This waitlist entry is no longer available to offer.');

        $this->assertSame($appointmentCount, Appointment::count());

        $this->actingWith($staffToken)
            ->postJson('/api/v1/scheduling/waitlist', [
                'patient_reg_number' => $patient->reg_number,
                'service_code' => 'SRV-01',
                'preferred_staff_emp_number' => $surgeon->emp_number,
                'requested_for' => now()->addDays(2)->setTime(10, 0)->toDateTimeString(),
            ])->assertStatus(422);

        $viewerToken = $this->roleToken('viewer', []);
        $validPayload = [
            'patient_reg_number' => $patient->reg_number,
            'service_code' => 'SRV-01',
            'preferred_staff_emp_number' => $dentist->emp_number,
            'requested_for' => now()->addDays(2)->setTime(10, 0)->toDateTimeString(),
        ];

        $this->actingWith($viewerToken)
            ->postJson('/api/v1/scheduling/check-conflict', [
                'staff_emp_number' => $dentist->emp_number,
                'scheduled_at' => $slot,
            ])->assertForbidden();

        $this->actingWith($viewerToken)
            ->postJson('/api/v1/scheduling/waitlist', $validPayload)
            ->assertForbidden();

        $this->actingWith($viewerToken)
            ->patchJson("/api/v1/scheduling/waitlist/{$entry->id}", ['priority' => 'high'])
            ->assertForbidden();

        $this->actingWith($viewerToken)
            ->deleteJson("/api/v1/scheduling/waitlist/{$entry->id}")
            ->assertForbidden();
    }

    public function test_check_in_only_accepts_todays_scheduled_visits(): void
    {
        $staffToken = $this->staffToken();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();
        $patient = Patient::factory()->create();

        $today = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => today()->setTime(9, 0),
        ]);
        $future = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => now()->addDay()->setTime(9, 0),
        ]);
        $completed = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => today()->setTime(11, 0),
            'status' => 'completed',
        ]);

        $this->actingWith($staffToken)
            ->patchJson("/api/v1/appointments/{$future->id}/check-in")
            ->assertStatus(422)
            ->assertJsonPath('message', 'Only appointments scheduled for today can be checked in.');

        $this->actingWith($staffToken)
            ->patchJson("/api/v1/appointments/{$completed->id}/check-in")
            ->assertStatus(422)
            ->assertJsonPath('message', 'This visit is no longer eligible for check-in.');

        $this->actingWith($staffToken)
            ->patchJson("/api/v1/appointments/{$today->id}/check-in")
            ->assertOk()
            ->assertJsonPath('appointment.id', $today->id);

        $this->assertNotNull($today->fresh()->checked_in_at);
    }

    public function test_plan_sending_and_instruction_appointments_respect_role_and_patient_boundaries(): void
    {
        $staffToken = $this->staffToken();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();
        $patient = Patient::factory()->create();
        $otherPatient = Patient::factory()->create();

        $planId = $this->actingWith($staffToken)
            ->postJson("/api/v1/patients/{$patient->reg_number}/treatment-plans", [
                'title' => 'Restorative review',
                'items' => [
                    ['service_code' => 'SRV-01', 'quantity' => 1, 'unit_cost' => 1500],
                ],
            ])->assertCreated()
            ->json('plan.id');

        $doctorToken = $this->loginStaff('dr.williams', 'Doc@RiteBrite2026');

        $this->actingWith($doctorToken)
            ->patchJson("/api/v1/treatment-plans/{$planId}/send")
            ->assertForbidden();

        $this->actingWith($staffToken)
            ->patchJson("/api/v1/treatment-plans/{$planId}/send")
            ->assertOk()
            ->assertJsonPath('plan.status', 'sent');

        $otherAppointment = Appointment::factory()->create([
            'patient_reg_number' => $otherPatient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => now()->addDay()->setTime(9, 0),
        ]);

        $this->actingWith($staffToken)
            ->postJson("/api/v1/patients/{$patient->reg_number}/post-op-instructions", [
                'appointment_id' => $otherAppointment->id,
                'title' => 'After your visit',
                'body' => 'Follow the after-care sheet.',
            ])->assertStatus(422);

        $this->assertDatabaseMissing('post_op_instructions', ['title' => 'After your visit']);

        $ownAppointment = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'scheduled_at' => now()->addDay()->setTime(10, 0),
        ]);

        $this->actingWith($staffToken)
            ->postJson("/api/v1/patients/{$patient->reg_number}/post-op-instructions", [
                'appointment_id' => $ownAppointment->id,
                'title' => 'After your visit',
                'body' => 'Follow the after-care sheet.',
            ])->assertCreated()
            ->assertJsonPath('instruction.appointment_id', $ownAppointment->id);
    }

    public function test_inbox_automation_requires_inbox_permission(): void
    {
        $staffToken = $this->staffToken();
        $conversation = Conversation::factory()->create();
        $frontDeskToken = $this->loginStaff('reception', 'Desk@RiteBrite2026');
        $doctorToken = $this->loginStaff('dr.williams', 'Doc@RiteBrite2026');

        foreach ([$frontDeskToken, $doctorToken] as $token) {
            $this->actingWith($token)
                ->getJson('/api/v1/inbox/canned-replies')
                ->assertForbidden();

            $this->actingWith($token)
                ->getJson('/api/v1/inbox/sla-board')
                ->assertForbidden();

            $this->actingWith($token)
                ->postJson("/api/v1/inbox/conversations/{$conversation->id}/auto-triage")
                ->assertForbidden();

            $this->actingWith($token)
                ->patchJson("/api/v1/inbox/conversations/{$conversation->id}/triage", ['priority' => 'low'])
                ->assertForbidden();
        }

        $this->actingWith($staffToken)
            ->getJson('/api/v1/inbox/canned-replies')
            ->assertOk();
    }

    public function test_analytics_requires_reports_permission_and_scopes_clinical_drilldown(): void
    {
        $staffToken = $this->staffToken();
        $dentist = StaffMember::where('specialisation', 'Dentist')->firstOrFail();
        $surgeon = StaffMember::where('specialisation', 'Dental Surgeon')->firstOrFail();
        $patient = Patient::factory()->create();
        $from = now()->subDay()->toDateString();
        $to = now()->toDateString();

        $transaction = Transaction::create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $dentist->emp_number,
            'service_code' => 'SRV-01',
            'amount_charged' => 1000,
            'insurance_covered' => 400,
            'patient_paid' => 600,
            'balance_remaining' => 0,
            'payment_method' => 'cash',
        ]);

        $incomeQuery = http_build_query(['report' => 'income', 'date_from' => $from, 'date_to' => $to]);

        $this->actingWith($this->roleToken('viewer', []))
            ->getJson("/api/v1/analytics/report?{$incomeQuery}")
            ->assertForbidden();

        $this->actingWith($this->loginStaff('reception', 'Desk@RiteBrite2026'))
            ->getJson("/api/v1/analytics/report?{$incomeQuery}")
            ->assertOk();

        $this->actingWith($staffToken)
            ->getJson("/api/v1/analytics/report?{$incomeQuery}")
            ->assertOk()
            ->assertJsonPath('rows.0.id', $transaction->receipt_number);

        $this->actingWith($staffToken)
            ->getJson('/api/v1/analytics/drilldown?'.http_build_query([
                'type' => 'transaction',
                'id' => $transaction->receipt_number,
            ]))
            ->assertOk()
            ->assertJsonPath('receipt_number', $transaction->receipt_number);

        $surgeonToken = $this->loginStaff('dr.reid', 'Doc@RiteBrite2026');

        $this->actingWith($surgeonToken)
            ->getJson('/api/v1/analytics/drilldown?'.http_build_query([
                'type' => 'transaction',
                'id' => $transaction->receipt_number,
            ]))
            ->assertNotFound();

        $this->actingWith($surgeonToken)
            ->getJson('/api/v1/analytics/report?'.http_build_query([
                'report' => 'income',
                'date_from' => $from,
                'date_to' => $to,
                'doctor' => $dentist->emp_number,
            ]))
            ->assertOk()
            ->assertJsonPath('summary.total_collected', 0);
    }

    private function actingWith(string $token): self
    {
        $this->app['auth']->forgetGuards();

        return $this->withToken($token);
    }

    private function staffToken(): string
    {
        $this->seed(RiteBriteSeeder::class);

        return $this->postJson('/api/v1/auth/login', [
            'username' => 'admin',
            'password' => 'Admin@RiteBrite2026',
        ])->assertOk()->json('token');
    }

    private function patientToken(Patient $patient): string
    {
        return $patient->createToken(
            'ritebrite-patient-portal',
            ['patient:self-service'],
            now()->addDays(30)
        )->plainTextToken;
    }

    private function loginStaff(string $username, string $password): string
    {
        return $this->postJson('/api/v1/auth/login', [
            'username' => $username,
            'password' => $password,
        ])->assertOk()->json('token');
    }

    private function roleToken(string $slug, array $permissions): string
    {
        Role::create([
            'slug' => $slug,
            'name' => 'Test '.$slug,
            'is_clinical' => false,
            'is_system' => false,
            'permissions' => $permissions,
        ]);

        $user = User::factory()->create([
            'username' => $slug,
            'role' => $slug,
        ]);

        return $user->createToken('test-session')->plainTextToken;
    }
}
