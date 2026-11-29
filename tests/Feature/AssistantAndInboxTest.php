<?php

namespace Tests\Feature;

use App\Enums\Specialisation;
use App\Models\Appointment;
use App\Models\AssistantKnowledge;
use App\Models\Conversation;
use App\Models\DentalService;
use App\Models\Lead;
use App\Models\Patient;
use App\Models\ScribeDraft;
use App\Models\StaffMember;
use App\Models\User;
use Database\Seeders\RiteBriteSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AssistantAndInboxTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_chat_uses_knowledge_keeps_the_conversation_and_captures_a_lead(): void
    {
        $entry = AssistantKnowledge::factory()->create([
            'question' => 'Do you offer zirconium crowns?',
            'answer' => 'Yes, zirconium crowns are available at RiteBrite.',
            'keywords' => ['zirconium'],
        ]);

        $first = $this->postJson('/api/v1/assistant/chat', [
            'message' => 'Do you offer zirconium crowns?',
        ])->assertOk()
            ->assertJsonPath('message', $entry->answer)
            ->assertJsonPath('needs_handoff', false)
            ->assertJsonPath('sources.0', "faq:{$entry->id}")
            ->assertJsonPath('lead_id', null);

        $conversationId = $first->json('conversation_id');
        $conversationToken = $first->json('conversation_token');

        $this->assertNotEmpty($conversationToken);
        $this->assertDatabaseHas('conversations', [
            'id' => $conversationId,
            'source' => 'website',
            'status' => 'open',
        ]);
        $this->assertDatabaseHas('conversation_messages', [
            'conversation_id' => $conversationId,
            'sender_type' => 'visitor',
            'body' => 'Do you offer zirconium crowns?',
        ]);

        $second = $this->postJson('/api/v1/assistant/chat', [
            'message' => 'Do you offer zirconium crowns?',
            'conversation_token' => $conversationToken,
            'name' => 'Jane Visitor',
            'email' => 'jane.visitor@example.com',
        ])->assertOk()
            ->assertJsonPath('conversation_id', $conversationId);

        $this->assertNotNull($second->json('lead_id'));
        $this->assertSame('jane.visitor@example.com', Conversation::findOrFail($conversationId)->visitor_email);
        $this->assertDatabaseHas('leads', [
            'conversation_id' => $conversationId,
            'name' => 'Jane Visitor',
            'email' => 'jane.visitor@example.com',
            'status' => 'new',
        ]);

        $lastCharacter = substr($conversationToken, -1);
        $tamperedToken = substr($conversationToken, 0, -1).($lastCharacter === '0' ? '1' : '0');

        $this->postJson('/api/v1/assistant/chat', [
            'message' => 'Do you offer zirconium crowns?',
            'conversation_token' => $tamperedToken,
        ])->assertOk()
            ->assertJsonPath('message', $entry->answer);
    }

    public function test_public_chat_lists_active_specialists_from_clinic_data(): void
    {
        StaffMember::factory()->create([
            'first_name' => 'Alice',
            'last_name' => 'Dentist',
            'specialisation' => Specialisation::Dentist,
        ]);
        StaffMember::factory()->create([
            'first_name' => 'Brian',
            'last_name' => 'Surgeon',
            'specialisation' => Specialisation::DentalSurgeon,
        ]);
        StaffMember::factory()->create([
            'first_name' => 'Carol',
            'last_name' => 'Coordinator',
            'specialisation' => Specialisation::Administration,
        ]);

        $response = $this->postJson('/api/v1/assistant/chat', [
            'message' => 'Which specialists are available?',
        ])->assertOk()
            ->assertJsonPath('needs_handoff', false)
            ->assertJsonPath('sources.0', 'clinic:staff_members');

        $this->assertStringContainsString('Dentist: Alice Dentist', $response->json('message'));
        $this->assertStringContainsString('Dental Surgeon: Brian Surgeon', $response->json('message'));
        $this->assertStringNotContainsString('Administration', $response->json('message'));
    }

    public function test_public_chat_does_not_resume_a_messenger_conversation_from_a_forged_token(): void
    {
        $messengerConversation = Conversation::factory()->messenger()->create();
        $forgedToken = $messengerConversation->id.'.'.hash_hmac(
            'sha256',
            (string) $messengerConversation->id,
            'conversation:'.config('app.key')
        );

        $response = $this->postJson('/api/v1/assistant/chat', [
            'message' => 'I need help with an appointment.',
            'conversation_token' => $forgedToken,
        ])->assertOk();

        $this->assertNotSame($messengerConversation->id, $response->json('conversation_id'));
        $this->assertSame('website', Conversation::findOrFail($response->json('conversation_id'))->source);
    }

    public function test_public_chat_hands_off_unknown_questions_to_staff(): void
    {
        $response = $this->postJson('/api/v1/assistant/chat', [
            'message' => 'Can a staff member call me back?',
            'name' => 'Handoff Visitor',
            'phone' => '876-555-0199',
        ])->assertOk()
            ->assertJsonPath('needs_handoff', true)
            ->assertJsonPath('sources.0', 'assistant:fallback');

        $conversation = Conversation::findOrFail($response->json('conversation_id'));

        $this->assertSame('pending', $conversation->status);
        $this->assertNotNull($response->json('lead_id'));
        $this->assertDatabaseHas('leads', [
            'id' => $response->json('lead_id'),
            'name' => 'Handoff Visitor',
            'intent' => 'support',
        ]);
    }

    public function test_staff_qa_uses_clinic_configuration_and_is_not_available_to_patients(): void
    {
        $staffToken = $this->staffToken();

        $response = $this->withToken($staffToken)
            ->postJson('/api/v1/assistant/staff-ask', [
                'question' => 'Show me the system configuration for reminders and clinic limits.',
            ])->assertOk()
            ->assertJsonPath('sources.0', 'clinic:hr_system_config');

        $this->assertMatchesRegularExpression('/health card coverage 80%/', $response->json('message'));
        $this->assertDatabaseHas('assistant_queries', [
            'requester_type' => 'staff',
            'question' => 'Show me the system configuration for reminders and clinic limits.',
        ]);

        $patient = Patient::factory()->withPortalPassword()->create();
        $patientToken = $patient->createToken('ritebrite-patient-portal', ['patient:self-service'])->plainTextToken;

        $this->withFreshToken($patientToken)
            ->postJson('/api/v1/assistant/staff-ask', ['question' => 'Show me the system configuration for reminders and clinic limits.'])
            ->assertForbidden()
            ->assertJsonPath('message', 'Staff portal access is required for this resource.');

        $this->flushHeaders();
        $this->app['auth']->forgetGuards();

        $this->postJson('/api/v1/assistant/staff-ask', ['question' => 'Show me the system configuration for reminders and clinic limits.'])
            ->assertUnauthorized();
    }

    public function test_staff_can_draft_and_list_scribe_drafts_but_patients_cannot(): void
    {
        $staffToken = $this->staffToken();
        $patient = Patient::factory()->create();
        $rawText = 'Subjective: Patient reports sensitivity. Objective: Caries noted on tooth 3. Assessment: Dental caries. Plan: Composite filling and review.';

        $response = $this->withToken($staffToken)
            ->postJson('/api/v1/assistant/scribe', [
                'raw_text' => $rawText,
                'patient_reg_number' => $patient->reg_number,
            ])->assertCreated()
            ->assertJsonPath('draft.status', 'draft');

        $draftId = $response->json('draft.id');

        $this->assertStringContainsString('Patient reports sensitivity.', $response->json('draft.subjective'));
        $this->assertStringContainsString('Caries noted on tooth 3.', $response->json('draft.objective'));
        $this->assertStringContainsString('Dental caries.', $response->json('draft.assessment'));
        $this->assertStringContainsString('Composite filling and review.', $response->json('draft.plan'));
        $this->assertDatabaseHas('scribe_drafts', [
            'id' => $draftId,
            'patient_reg_number' => $patient->reg_number,
        ]);

        $this->withToken($staffToken)
            ->getJson("/api/v1/assistant/scribe/drafts?patient_reg_number={$patient->reg_number}")
            ->assertOk()
            ->assertJsonPath('drafts.0.id', $draftId);

        $patientToken = $patient->createToken('ritebrite-patient-portal', ['patient:self-service'])->plainTextToken;

        $this->withFreshToken($patientToken)
            ->getJson('/api/v1/assistant/scribe/drafts')
            ->assertForbidden()
            ->assertJsonPath('message', 'Staff portal access is required for this resource.');
    }

    public function test_doctors_only_list_their_own_scribe_drafts(): void
    {
        $this->seed(RiteBriteSeeder::class);
        $doctor = User::where('username', 'dr.williams')->firstOrFail();
        $otherDoctor = StaffMember::where('emp_number', '!=', $doctor->staffMember->emp_number)
            ->whereNotNull('user_id')
            ->firstOrFail();
        $ownDraft = ScribeDraft::factory()->create([
            'staff_emp_number' => $doctor->staffMember->emp_number,
        ]);
        ScribeDraft::factory()->create([
            'staff_emp_number' => $otherDoctor->emp_number,
        ]);

        $token = $this->postJson('/api/v1/auth/login', [
            'username' => 'dr.williams',
            'password' => 'Doc@RiteBrite2026',
        ])->json('token');

        $response = $this->withToken($token)
            ->getJson('/api/v1/assistant/scribe/drafts')
            ->assertOk();

        $this->assertCount(1, $response->json('drafts'));
        $this->assertSame($ownDraft->id, $response->json('drafts.0.id'));
    }

    public function test_staff_can_reply_assign_close_and_update_leads_from_the_shared_inbox(): void
    {
        $staffToken = $this->staffToken();
        $conversation = Conversation::factory()->create([
            'visitor_name' => 'Inbox Visitor',
            'status' => 'open',
        ]);
        $conversation->messages()->create([
            'sender_type' => 'visitor',
            'body' => 'I need help choosing a dentist.',
        ]);
        $lead = Lead::factory()->create([
            'conversation_id' => $conversation->id,
            'status' => 'new',
        ]);

        $this->withToken($staffToken)
            ->getJson('/api/v1/inbox/conversations?status=open&source=website&search=Inbox')
            ->assertOk()
            ->assertJsonPath('data.0.id', $conversation->id)
            ->assertJsonPath('data.0.messages_count', 1)
            ->assertJsonPath('data.0.leads_count', 1);

        $this->withToken($staffToken)
            ->getJson("/api/v1/inbox/conversations/{$conversation->id}")
            ->assertOk()
            ->assertJsonPath('messages.0.body', 'I need help choosing a dentist.')
            ->assertJsonPath('leads.0.id', $lead->id);

        $this->withToken($staffToken)
            ->postJson("/api/v1/inbox/conversations/{$conversation->id}/reply", [
                'body' => 'Our dentists are available this week.',
            ])->assertCreated();

        $this->assertDatabaseHas('conversation_messages', [
            'conversation_id' => $conversation->id,
            'sender_type' => 'staff',
            'body' => 'Our dentists are available this week.',
        ]);
        $this->assertNotNull($conversation->fresh()->assigned_to);

        $this->withToken($staffToken)
            ->patchJson("/api/v1/inbox/conversations/{$conversation->id}/assign", [
                'assignee' => 'Marcia Campbell',
            ])->assertOk()
            ->assertJsonPath('conversation.assigned_to', 'Marcia Campbell')
            ->assertJsonPath('conversation.status', 'pending');

        $this->withToken($staffToken)
            ->patchJson("/api/v1/inbox/conversations/{$conversation->id}/close")
            ->assertOk()
            ->assertJsonPath('conversation.status', 'closed');

        $this->withToken($staffToken)
            ->getJson('/api/v1/inbox/leads?status=new')
            ->assertOk()
            ->assertJsonPath('data.0.id', $lead->id);

        $this->withToken($staffToken)
            ->patchJson("/api/v1/inbox/leads/{$lead->id}", [
                'status' => 'contacted',
                'notes' => 'Called the visitor.',
            ])->assertOk()
            ->assertJsonPath('lead.status', 'contacted');

        $this->assertSame('Called the visitor.', $lead->fresh()->notes);

        $patient = Patient::factory()->withPortalPassword()->create();
        $patientToken = $patient->createToken('ritebrite-patient-portal', ['patient:self-service'])->plainTextToken;

        $this->withFreshToken($patientToken)
            ->getJson('/api/v1/inbox/conversations')
            ->assertForbidden()
            ->assertJsonPath('message', 'Staff portal access is required for this resource.');

        $this->flushHeaders();
        $this->app['auth']->forgetGuards();

        $this->getJson('/api/v1/inbox/conversations')->assertUnauthorized();
    }

    public function test_patient_can_ask_about_their_own_next_appointment_and_resume_the_thread(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create();
        $service = DentalService::factory()->create(['service_name' => 'Cleaning']);
        $appointment = Appointment::factory()->create([
            'patient_reg_number' => $patient->reg_number,
            'service_code' => $service->service_code,
            'scheduled_at' => now()->addDay()->setTime(9, 30),
        ]);
        $otherConversation = Conversation::factory()->patientPortal()->create();
        $patientToken = $this->patientToken($patient);

        $response = $this->withFreshToken($patientToken)
            ->postJson('/api/v1/patient/assistant/chat', [
                'message' => 'When is my next appointment?',
            ])->assertOk()
            ->assertJsonPath('sources.0', 'patient:appointments')
            ->assertJsonPath('needs_handoff', false);

        $this->assertStringContainsString($appointment->scheduled_at->format('D, M j'), $response->json('message'));
        $this->assertStringContainsString('Cleaning', $response->json('message'));

        $conversation = Conversation::where('patient_reg_number', $patient->reg_number)
            ->where('source', 'patient')
            ->firstOrFail();

        $this->assertSame('open', $conversation->status);
        $this->assertDatabaseHas('conversation_messages', [
            'conversation_id' => $conversation->id,
            'sender_type' => 'patient',
            'body' => 'When is my next appointment?',
        ]);
        $this->assertDatabaseHas('assistant_queries', [
            'conversation_id' => $conversation->id,
            'requester_type' => 'patient',
            'question' => 'When is my next appointment?',
        ]);

        $history = $this->withFreshToken($patientToken)
            ->getJson('/api/v1/patient/assistant/conversation')
            ->assertOk()
            ->assertJsonPath('conversation.id', $conversation->id)
            ->assertJsonPath('conversation.messages.0.sender_type', 'patient')
            ->assertJsonPath('conversation.messages.1.sender_type', 'assistant');

        $this->assertNotSame($otherConversation->id, $history->json('conversation.id'));
    }

    public function test_patient_assistant_answers_balance_from_the_authenticated_patient_record(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create(['outstanding_balance' => 1250.50]);
        Patient::factory()->withPortalPassword()->create(['outstanding_balance' => 9999.99]);

        $response = $this->withFreshToken($this->patientToken($patient))
            ->postJson('/api/v1/patient/assistant/chat', [
                'message' => 'What is my balance?',
            ])->assertOk()
            ->assertJsonPath('sources.0', 'patient:billing')
            ->assertJsonPath('needs_handoff', false);

        $this->assertStringContainsString('JMD 1,250.50', $response->json('message'));
        $this->assertStringNotContainsString('9,999.99', $response->json('message'));
    }

    public function test_patient_handoff_reaches_the_shared_inbox_and_staff_can_reply(): void
    {
        $staffToken = $this->staffToken();
        $patient = Patient::factory()->withPortalPassword()->create();
        $patientToken = $this->patientToken($patient);

        $response = $this->withFreshToken($patientToken)
            ->postJson('/api/v1/patient/assistant/chat', [
                'message' => 'I need a staff member to help me.',
            ])->assertOk()
            ->assertJsonPath('needs_handoff', true)
            ->assertJsonPath('sources.0', 'patient:handoff');

        $conversation = Conversation::where('patient_reg_number', $patient->reg_number)
            ->where('source', 'patient')
            ->firstOrFail();

        $this->assertSame('pending', $conversation->status);
        $this->assertStringContainsString('flagged this conversation', $response->json('message'));

        $this->withFreshToken($staffToken)
            ->getJson('/api/v1/inbox/conversations?source=patient&search='.urlencode($patient->reg_number))
            ->assertOk()
            ->assertJsonPath('data.0.id', $conversation->id);

        $this->withFreshToken($staffToken)
            ->postJson("/api/v1/inbox/conversations/{$conversation->id}/reply", [
                'body' => 'We will call you today.',
            ])->assertCreated();

        $this->assertDatabaseHas('conversation_messages', [
            'conversation_id' => $conversation->id,
            'sender_type' => 'staff',
            'body' => 'We will call you today.',
        ]);

        $this->flushHeaders();
        $this->app['auth']->forgetGuards();
    }

    public function test_patient_assistant_rejects_an_empty_message(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create();

        $this->withFreshToken($this->patientToken($patient))
            ->postJson('/api/v1/patient/assistant/chat', ['message' => ''])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('message');

        $this->assertDatabaseCount('conversations', 0);
        $this->assertDatabaseCount('conversation_messages', 0);
        $this->assertDatabaseCount('assistant_queries', 0);
    }

    public function test_patient_assistant_rejects_messages_longer_than_1000_characters(): void
    {
        $patient = Patient::factory()->withPortalPassword()->create();

        $this->withFreshToken($this->patientToken($patient))
            ->postJson('/api/v1/patient/assistant/chat', [
                'message' => str_repeat('a', 1001),
            ])->assertUnprocessable()
            ->assertJsonValidationErrors('message');

        $this->assertDatabaseCount('conversation_messages', 0);
        $this->assertDatabaseCount('assistant_queries', 0);
    }

    public function test_staff_tokens_cannot_use_the_patient_assistant_endpoint(): void
    {
        $staffToken = $this->staffToken();

        $this->withFreshToken($staffToken)
            ->postJson('/api/v1/patient/assistant/chat', [
                'message' => 'Hello',
            ])->assertForbidden()
            ->assertJsonPath('message', 'Patient self-service access is required for this resource.');

        $this->flushHeaders();
        $this->app['auth']->forgetGuards();

        $this->postJson('/api/v1/patient/assistant/chat', [
            'message' => 'Hello',
        ])->assertUnauthorized();
    }

    private function patientToken(Patient $patient): string
    {
        return $patient->createToken(
            'ritebrite-patient-portal',
            ['patient:self-service'],
            now()->addDays(30)
        )->plainTextToken;
    }

    private function withFreshToken(string $token): self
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
        ])->json('token');
    }
}
