<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Http\Controllers\Controller;
use App\Models\AssistantKnowledge;
use App\Models\AssistantQuery;
use App\Models\Conversation;
use App\Models\DentalService;
use App\Models\HrSystemConfig;
use App\Models\InstallmentPlan;
use App\Models\Lead;
use App\Models\Patient;
use App\Models\ScribeDraft;
use App\Models\StaffMember;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AssistantController extends Controller
{
    /**
     * Answer public website questions and capture booking enquiries as leads.
     */
    public function chat(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:1000'],
            'conversation_token' => ['nullable', 'string', 'max:100'],
            'name' => ['nullable', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:120'],
            'phone' => ['nullable', 'string', 'max:25'],
        ]);

        $conversation = self::resolveConversationToken($validated['conversation_token'] ?? null)
            ?? Conversation::create([
                'source' => 'website',
                'visitor_name' => $validated['name'] ?? null,
                'visitor_email' => $validated['email'] ?? null,
                'visitor_phone' => $validated['phone'] ?? null,
                'status' => 'open',
                'last_message_at' => now(),
            ]);

        $contactDetails = array_filter([
            'visitor_name' => $validated['name'] ?? null,
            'visitor_email' => $validated['email'] ?? null,
            'visitor_phone' => $validated['phone'] ?? null,
        ], fn (?string $value): bool => $value !== null && $value !== '');

        if ($contactDetails !== []) {
            $conversation->update($contactDetails);
        }

        $conversation->messages()->create([
            'sender_type' => 'visitor',
            'body' => $validated['message'],
        ]);

        $result = self::answer($validated['message'], 'visitor');

        $conversation->messages()->create([
            'sender_type' => 'assistant',
            'body' => $result['answer'],
            'metadata' => ['sources' => $result['sources']],
        ]);

        AssistantQuery::create([
            'conversation_id' => $conversation->id,
            'requester_type' => 'visitor',
            'question' => $validated['message'],
            'answer' => $result['answer'],
            'sources' => $result['sources'],
        ]);

        $lead = $this->captureLead($conversation, $validated, $result['needs_handoff']);

        $conversation->update([
            'status' => $result['needs_handoff'] ? 'pending' : $conversation->status,
            'priority' => $result['needs_handoff'] ? 'high' : $conversation->priority,
            'tags' => $result['needs_handoff'] ? ['handoff'] : $conversation->tags,
            'sla_due_at' => $result['needs_handoff'] ? now()->addHours(8) : $conversation->sla_due_at,
            'last_message_at' => now(),
        ]);

        return response()->json([
            'message' => $result['answer'],
            'conversation_id' => $conversation->id,
            'conversation_token' => self::conversationToken($conversation),
            'lead_id' => $lead?->id,
            'needs_handoff' => $result['needs_handoff'],
            'sources' => $result['sources'],
        ]);
    }

    /**
     * Return the authenticated patient's assistant thread so the portal can resume it.
     */
    public function patientConversation(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $conversation = Conversation::where('patient_reg_number', $patient->reg_number)
            ->where('source', 'patient')
            ->with(['messages' => fn ($query) => $query->orderBy('id')])
            ->first();

        return response()->json(['conversation' => $conversation]);
    }

    /**
     * Answer a patient's question from their own records and clinic-safe rules.
     */
    public function patientChat(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:1000'],
        ]);

        /** @var Patient $patient */
        $patient = $request->user();

        $conversation = Conversation::firstOrCreate(
            [
                'patient_reg_number' => $patient->reg_number,
                'source' => 'patient',
            ],
            [
                'visitor_name' => $patient->full_name,
                'visitor_email' => $patient->email,
                'visitor_phone' => $patient->phone_number,
                'status' => 'open',
                'last_message_at' => now(),
            ]
        );

        $conversation->messages()->create([
            'sender_type' => 'patient',
            'sender_id' => $patient->reg_number,
            'body' => $validated['message'],
        ]);

        $result = self::answerForPatient($patient, $validated['message']);

        $conversation->messages()->create([
            'sender_type' => 'assistant',
            'body' => $result['answer'],
            'metadata' => [
                'sources' => $result['sources'],
                'handoff' => $result['needs_handoff'],
            ],
        ]);

        AssistantQuery::create([
            'conversation_id' => $conversation->id,
            'requester_type' => 'patient',
            'question' => $validated['message'],
            'answer' => $result['answer'],
            'sources' => $result['sources'],
        ]);

        $conversation->update([
            'status' => $result['needs_handoff']
                ? 'pending'
                : ($conversation->status === 'closed' ? 'open' : $conversation->status),
            'priority' => $result['needs_handoff'] ? 'high' : $conversation->priority,
            'tags' => $result['needs_handoff'] ? ['handoff'] : $conversation->tags,
            'sla_due_at' => $result['needs_handoff'] ? now()->addHours(8) : $conversation->sla_due_at,
            'last_message_at' => now(),
        ]);

        return response()->json([
            'message' => $result['answer'],
            'conversation_id' => $conversation->id,
            'needs_handoff' => $result['needs_handoff'],
            'sources' => $result['sources'],
        ]);
    }

    /**
     * Answer staff questions from this clinic's active data only.
     */
    public function staffAsk(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'question' => ['required', 'string', 'max:1000'],
        ]);

        $result = self::answer($validated['question'], 'staff');

        AssistantQuery::create([
            'requester_type' => 'staff',
            'user_id' => $request->user()->id,
            'question' => $validated['question'],
            'answer' => $result['answer'],
            'sources' => $result['sources'],
        ]);

        return response()->json([
            'message' => $result['answer'],
            'sources' => $result['sources'],
        ]);
    }

    /**
     * Draft structured SOAP notes from dictation using clinic-safe text rules.
     */
    public function scribe(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'raw_text' => ['required', 'string', 'max:12000'],
            'patient_reg_number' => ['nullable', 'string', 'exists:patients,reg_number'],
            'appointment_id' => ['nullable', 'integer', 'exists:appointments,id'],
        ]);

        $sections = $this->draftSoap($validated['raw_text']);

        $draft = ScribeDraft::create([
            'patient_reg_number' => $validated['patient_reg_number'] ?? null,
            'staff_emp_number' => $request->user()->staffMember?->emp_number,
            'appointment_id' => $validated['appointment_id'] ?? null,
            'raw_text' => $validated['raw_text'],
            ...$sections,
            'status' => 'draft',
        ]);

        return response()->json([
            'message' => 'SOAP draft prepared. Review every section before saving the note.',
            'draft' => $draft,
        ], 201);
    }

    /**
     * List saved drafts so a clinician can resume a rules-generated note.
     */
    public function scribeDrafts(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'patient_reg_number' => ['nullable', 'string', 'exists:patients,reg_number'],
            'appointment_id' => ['nullable', 'integer', 'exists:appointments,id'],
        ]);

        $query = ScribeDraft::query()->with(['patient', 'doctor', 'appointment.service']);
        $user = $request->user();

        if ($user->isClinicalRole() && $user->staffMember) {
            $query->where('staff_emp_number', $user->staffMember->emp_number);
        }

        if (isset($validated['patient_reg_number'])) {
            $query->where('patient_reg_number', $validated['patient_reg_number']);
        }

        if (isset($validated['appointment_id'])) {
            $query->where('appointment_id', $validated['appointment_id']);
        }

        return response()->json([
            'drafts' => $query->latest()->limit(50)->get(),
        ]);
    }

    /**
     * @return array{answer: string, sources: array<int, string>, needs_handoff: bool}
     */
    public static function answer(string $question, string $requesterType): array
    {
        $normalized = Str::lower($question);
        $bestMatch = null;
        $bestScore = 0;

        foreach (AssistantKnowledge::where('is_active', true)->get() as $entry) {
            $score = collect($entry->keywords ?? [])
                ->filter(fn (string $keyword): bool => Str::contains($normalized, Str::lower($keyword)))
                ->count();

            if ($score > $bestScore) {
                $bestScore = $score;
                $bestMatch = $entry;
            }
        }

        if ($bestMatch && $bestScore >= 1) {
            return [
                'answer' => $bestMatch->answer,
                'sources' => ["faq:{$bestMatch->id}"],
                'needs_handoff' => false,
            ];
        }

        if (Str::contains($normalized, ['service', 'treatment', 'offer', 'procedure'])) {
            $services = DentalService::where('is_active', true)->orderBy('service_name')->get();

            return [
                'answer' => $services->isEmpty()
                    ? 'Our service catalogue is being updated. A staff member can confirm available treatments.'
                    : 'Our current treatments are: '.$services->map(fn (DentalService $service): string => "{$service->service_name} (JMD ".number_format($service->effective_jmd_cost, 2).')')->implode('; ').'.',
                'sources' => ['clinic:dental_services'],
                'needs_handoff' => false,
            ];
        }

        if (Str::contains($normalized, ['price', 'cost', 'fee', 'how much', 'charge'])) {
            $services = DentalService::where('is_active', true)->orderBy('service_name')->get();

            return [
                'answer' => $services->isEmpty()
                    ? 'Please call the clinic for current fees.'
                    : 'Fees start at JMD '.number_format((float) ($services->min(fn (DentalService $service): float => $service->effective_jmd_cost) ?? 0), 2).'. Health card coverage is calculated at checkout, and every treatment is listed on your receipt.',
                'sources' => ['clinic:dental_services', 'clinic:hr_system_config'],
                'needs_handoff' => false,
            ];
        }

        if (Str::contains($normalized, ['doctor', 'dentist', 'surgeon', 'orthodontist', 'specialist'])) {
            $doctors = StaffMember::where('is_active', true)
                ->whereIn('specialisation', ['Dentist', 'Dental Surgeon', 'Orthodontist'])
                ->get()
                ->groupBy(fn (StaffMember $doctor): string => (string) $doctor->specialisation->value);

            if ($doctors->isNotEmpty()) {
                $lines = $doctors->map(fn ($group, string $specialisation): string => "{$specialisation}: ".$group->pluck('full_name')->implode(', '));

                return [
                    'answer' => 'Our specialists include '.$lines->implode('. ').'.',
                    'sources' => ['clinic:staff_members'],
                    'needs_handoff' => false,
                ];
            }
        }

        if ($requesterType === 'staff' && Str::contains($normalized, ['policy', 'config', 'reminder', 'insurance', 'limit', 'copay'])) {
            $config = HrSystemConfig::first();

            return [
                'answer' => $config
                    ? "Clinic configuration: health card coverage {$config->insurance_pct}%, patient copay {$config->patient_copay_pct}%, card limit JMD ".number_format((float) $config->card_max_limit, 2).", reminders {$config->reminder_lead_hrs} hours ahead."
                    : 'Clinic configuration has not been set up yet.',
                'sources' => ['clinic:hr_system_config'],
                'needs_handoff' => false,
            ];
        }

        return [
            'answer' => 'I can help with opening hours, treatments, fees, specialists, booking and rescheduling. For anything else, a staff member can take over from the shared inbox.',
            'sources' => ['assistant:fallback'],
            'needs_handoff' => true,
        ];
    }

    /**
     * @return array{answer: string, sources: array<int, string>, needs_handoff: bool}
     */
    public static function answerForPatient(Patient $patient, string $question): array
    {
        $normalized = Str::lower($question);

        if (Str::contains($normalized, ['staff member', 'speak to someone', 'talk to someone', 'real person', 'call me'])) {
            return [
                'answer' => 'I have flagged this conversation for our team. They can see your question in the shared inbox and will follow up through your portal.',
                'sources' => ['patient:handoff'],
                'needs_handoff' => true,
            ];
        }

        if (Str::contains($normalized, ['next appointment', 'my appointment', 'next visit', 'when is my', 'upcoming appointment'])) {
            $appointment = $patient->appointments()
                ->with(['service', 'doctor'])
                ->where('scheduled_at', '>=', now())
                ->whereNotIn('status', [AppointmentStatus::Cancelled->value])
                ->orderBy('scheduled_at')
                ->first();

            if (! $appointment) {
                return [
                    'answer' => 'You do not have an upcoming visit on file. You can book one from the Appointments tab in your portal.',
                    'sources' => ['patient:appointments'],
                    'needs_handoff' => false,
                ];
            }

            $when = $appointment->scheduled_at->format('D, M j \a\t g:i A');
            $practitioner = $appointment->doctor?->full_name
                ? ' with '.$appointment->doctor->full_name
                : '';
            $service = $appointment->service?->service_name
                ? ' ('.$appointment->service->service_name.')'
                : '';

            return [
                'answer' => "Your next visit is {$when}{$practitioner}{$service}.",
                'sources' => ['patient:appointments'],
                'needs_handoff' => false,
            ];
        }

        if (Str::contains($normalized, ['balance', 'owe', 'outstanding', 'payment', 'installment', 'instalment'])) {
            $outstanding = round((float) ($patient->outstanding_balance ?? 0), 2);
            $plans = $patient->installmentPlans()->with('items')->get();
            $planBalance = round($plans->sum(fn (InstallmentPlan $plan): float => $plan->balance_remaining), 2);

            if ($outstanding <= 0 && $planBalance <= 0) {
                return [
                    'answer' => 'You have no outstanding balance or installment plan balance recorded right now.',
                    'sources' => ['patient:billing'],
                    'needs_handoff' => false,
                ];
            }

            $parts = [];

            if ($outstanding > 0) {
                $parts[] = 'your account balance is JMD '.number_format($outstanding, 2);
            }

            if ($planBalance > 0) {
                $parts[] = 'your installment plans have JMD '.number_format($planBalance, 2).' remaining';
            }

            return [
                'answer' => 'Based on your portal records, '.implode(', and ', $parts).'. You can review every charge in the Balances tab.',
                'sources' => ['patient:billing'],
                'needs_handoff' => false,
            ];
        }

        if (Str::contains($normalized, ['document', 'consent', 'form', 'sign', 'signature', 'paperwork'])) {
            $pendingSignatures = $patient->signedDocuments()->where('status', 'pending')->count();
            $sharedDocuments = $patient->documents()->count();

            return [
                'answer' => "You have {$sharedDocuments} shared document(s) in your portal and {$pendingSignatures} item(s) waiting for your signature.",
                'sources' => ['patient:documents'],
                'needs_handoff' => false,
            ];
        }

        if (Str::contains($normalized, ['receipt', 'invoice', 'transaction', 'proof of payment'])) {
            $receipts = $patient->transactions()->count();

            return [
                'answer' => $receipts > 0
                    ? "You have {$receipts} receipt(s) available. Open the Receipts tab to view or print one."
                    : 'No receipts have been issued for your account yet.',
                'sources' => ['patient:transactions'],
                'needs_handoff' => false,
            ];
        }

        if (Str::contains($normalized, ['book', 'schedule', 'reschedule', 'appointment'])) {
            return [
                'answer' => 'You can book a new visit or reschedule an existing one from the Appointments tab in your portal. Ask me about your next visit for the date I have on file.',
                'sources' => ['patient:portal'],
                'needs_handoff' => false,
            ];
        }

        $result = self::answer($question, 'patient');

        if ($result['needs_handoff']) {
            return [
                'answer' => 'I could not find a rules-based answer for that. A staff member can take over from the shared inbox, or you can ask about appointments, balances, documents or receipts.',
                'sources' => ['patient:handoff'],
                'needs_handoff' => true,
            ];
        }

        return $result;
    }

    private static function conversationToken(Conversation $conversation): string
    {
        return "{$conversation->id}.".hash_hmac('sha256', (string) $conversation->id, self::conversationTokenKey());
    }

    private static function resolveConversationToken(?string $token): ?Conversation
    {
        if (! $token || ! str_contains($token, '.')) {
            return null;
        }

        [$id, $signature] = explode('.', $token, 2);

        if (
            ! ctype_digit($id)
            || ! hash_equals(hash_hmac('sha256', $id, self::conversationTokenKey()), $signature)
        ) {
            return null;
        }

        return Conversation::whereKey((int) $id)
            ->where('source', 'website')
            ->first();
    }

    private static function conversationTokenKey(): string
    {
        return 'conversation:'.(string) config('app.key');
    }

    private function captureLead(Conversation $conversation, array $validated, bool $needsHandoff): ?Lead
    {
        $message = Str::lower($validated['message']);
        $hasIntent = Str::contains($message, ['book', 'appointment', 'price', 'cost', 'insurance', 'visit', 'referral']);
        $hasContact = ! empty($validated['email']) || ! empty($validated['phone']);

        if (! $hasIntent && ! $hasContact && ! $needsHandoff) {
            return null;
        }

        $lead = $conversation->leads()->first();

        if ($lead) {
            return $lead;
        }

        return Lead::create([
            'conversation_id' => $conversation->id,
            'name' => $validated['name'] ?? $conversation->visitor_name ?? 'Website visitor',
            'email' => $validated['email'] ?? $conversation->visitor_email,
            'phone' => $validated['phone'] ?? $conversation->visitor_phone,
            'intent' => $this->detectIntent($validated['message']),
            'notes' => 'Captured from website assistant conversation.',
            'status' => 'new',
        ]);
    }

    private function detectIntent(string $message): string
    {
        $normalized = Str::lower($message);

        foreach ([
            'booking' => ['book', 'appointment', 'schedule', 'visit'],
            'pricing' => ['price', 'cost', 'fee', 'insurance', 'health card'],
            'specialist' => ['dentist', 'surgeon', 'orthodontist', 'specialist'],
            'support' => ['help', 'question', 'handover', 'staff'],
        ] as $intent => $keywords) {
            if (Str::contains($normalized, $keywords)) {
                return $intent;
            }
        }

        return 'general';
    }

    /**
     * @return array{subjective: string, objective: string, assessment: string, plan: string}
     */
    private function draftSoap(string $rawText): array
    {
        $patterns = '/\b(subjective|objective|assessment|plan)\s*:\s*/i';
        $parts = preg_split($patterns, $rawText, -1, PREG_SPLIT_DELIM_CAPTURE);

        if ($parts && count($parts) > 1) {
            $sections = ['subjective' => '', 'objective' => '', 'assessment' => '', 'plan' => ''];
            $current = null;

            foreach ($parts as $part) {
                $key = Str::lower(trim($part));
                if (array_key_exists($key, $sections)) {
                    $current = $key;

                    continue;
                }

                if ($current && trim($part) !== '') {
                    $sections[$current] .= trim($part).' ';
                }
            }

            return array_map(fn (string $value): string => trim($value), $sections);
        }

        $sentences = preg_split('/(?<=[.!?])\s+/', trim($rawText)) ?: [];
        $sections = ['subjective' => [], 'objective' => [], 'assessment' => [], 'plan' => []];

        foreach ($sentences as $sentence) {
            $lower = Str::lower($sentence);

            if (Str::contains($lower, ['assessment', 'diagnosis', 'likely', 'appears to be'])) {
                $sections['assessment'][] = $sentence;
            } elseif (Str::contains($lower, ['plan', 'will ', 'prescribe', 'schedule', 'review', 'follow up'])) {
                $sections['plan'][] = $sentence;
            } elseif (Str::contains($lower, ['observed', 'exam', 'x-ray', 'xray', 'bleeding', 'swelling', 'measured', 'noted'])) {
                $sections['objective'][] = $sentence;
            } else {
                $sections['subjective'][] = $sentence;
            }
        }

        return array_map(fn (array $lines): string => implode(' ', $lines), $sections);
    }
}
