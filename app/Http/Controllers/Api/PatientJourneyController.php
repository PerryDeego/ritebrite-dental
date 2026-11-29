<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Http\Controllers\Controller;
use App\Models\DentalService;
use App\Models\HrSystemConfig;
use App\Models\Patient;
use App\Models\PostOperativeInstruction;
use App\Models\Transaction;
use App\Models\TreatmentPlan;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PatientJourneyController extends Controller
{
    /**
     * Staff: treatment plans for one patient.
     */
    public function staffPlans(Patient $patient): JsonResponse
    {
        return response()->json(
            $patient->load('treatmentPlans.items')
        );
    }

    /**
     * Staff: create a structured treatment plan with line items.
     */
    public function storePlan(Request $request, Patient $patient): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.service_code' => ['required', 'string', 'exists:dental_services,service_code'],
            'items.*.description' => ['nullable', 'string', 'max:255'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:50'],
            'items.*.unit_cost' => ['required', 'numeric', 'min:0'],
        ]);

        $plan = DB::transaction(function () use ($validated, $patient, $request): TreatmentPlan {
            $created = TreatmentPlan::create([
                'plan_number' => $this->nextPlanNumber(),
                'patient_reg_number' => $patient->reg_number,
                'title' => $validated['title'],
                'description' => $validated['description'] ?? null,
                'created_by' => $request->user()->username,
            ]);

            foreach ($validated['items'] as $item) {
                $created->items()->create([
                    'service_code' => $item['service_code'],
                    'description' => $item['description'] ?? $this->serviceName($item['service_code']),
                    'quantity' => $item['quantity'],
                    'unit_cost' => $item['unit_cost'],
                ]);
            }

            $created->recalculateTotal();

            return $created;
        });

        $this->recordAudit($request, 'TREATMENT_PLAN_CREATED', 'treatment_plans', (string) $plan->id, [
            'patient_reg_number' => $patient->reg_number,
        ]);

        return response()->json([
            'message' => 'Treatment plan created.',
            'plan' => $plan->load('items'),
        ], 201);
    }

    public function sendPlan(Request $request, TreatmentPlan $plan): JsonResponse
    {
        abort_if($plan->status !== 'draft', 422, 'Only draft plans can be sent.');

        $plan->update([
            'status' => 'sent',
            'sent_at' => now(),
        ]);

        $this->recordAudit($request, 'TREATMENT_PLAN_SENT', 'treatment_plans', (string) $plan->id);

        return response()->json([
            'message' => 'Treatment plan sent to the patient portal.',
            'plan' => $plan->load('items'),
        ]);
    }

    /**
     * Staff: post-operative instruction library for one patient.
     */
    public function staffInstructions(Patient $patient): JsonResponse
    {
        return response()->json(
            $patient->postOperativeInstructions()->with('appointment.service')->latest()->get()
        );
    }

    public function storeInstruction(Request $request, Patient $patient): JsonResponse
    {
        $validated = $request->validate([
            'appointment_id' => [
                'nullable',
                'integer',
                Rule::exists('appointments', 'id')->where('patient_reg_number', $patient->reg_number),
            ],
            'title' => ['required', 'string', 'max:150'],
            'body' => ['required', 'string'],
            'send_now' => ['boolean'],
        ]);

        $instruction = $patient->postOperativeInstructions()->create([
            'appointment_id' => $validated['appointment_id'] ?? null,
            'title' => $validated['title'],
            'body' => $validated['body'],
            'issued_by' => $request->user()->username,
            'sent_at' => ($validated['send_now'] ?? true) ? now() : null,
        ]);

        $this->recordAudit($request, 'POST_OP_INSTRUCTION_ISSUED', 'post_op_instructions', (string) $instruction->id);

        return response()->json([
            'message' => 'Post-operative instructions saved.',
            'instruction' => $instruction,
        ], 201);
    }

    /**
     * Patient: treatment plans visible to the authenticated patient.
     */
    public function patientPlans(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        return response()->json(
            $patient->treatmentPlans()->with('items')->latest()->get()
        );
    }

    public function respondPlan(Request $request, TreatmentPlan $plan): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        abort_unless($plan->patient_reg_number === $patient->reg_number, 403, 'This treatment plan does not belong to you.');
        abort_if($plan->status !== 'sent', 422, 'This treatment plan is not awaiting your response.');

        $validated = $request->validate([
            'decision' => ['required', Rule::in(['approved', 'declined'])],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $plan->update([
            'status' => $validated['decision'],
            'decided_at' => now(),
            'decision_notes' => $validated['notes'] ?? null,
        ]);

        $this->recordAudit($request, 'TREATMENT_PLAN_'.strtoupper($validated['decision']), 'treatment_plans', (string) $plan->id);

        return response()->json([
            'message' => $validated['decision'] === 'approved'
                ? 'Treatment plan approved. Our team will contact you about next steps.'
                : 'Treatment plan declined. Our team will follow up.',
            'plan' => $plan->load('items'),
        ]);
    }

    /**
     * Patient: rules-based what-if payment calculation, never a payment submission.
     */
    public function simulatePayment(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $validated = $request->validate([
            'plan_id' => ['sometimes', 'nullable', 'integer', 'exists:treatment_plans,id'],
            'items' => ['required_without:plan_id', 'array', 'min:1'],
            'items.*.description' => ['required_without:plan_id', 'string', 'max:255'],
            'items.*.quantity' => ['required_without:plan_id', 'integer', 'min:1'],
            'items.*.unit_cost' => ['required_without:plan_id', 'numeric', 'min:0'],
            'down_payment' => ['nullable', 'numeric', 'min:0'],
            'frequency' => ['required', Rule::in(['weekly', 'biweekly', 'monthly'])],
            'use_health_card' => ['boolean'],
        ]);

        if (! empty($validated['plan_id'])) {
            $plan = TreatmentPlan::where('id', $validated['plan_id'])
                ->where('patient_reg_number', $patient->reg_number)
                ->firstOrFail();

            $validated['items'] = $plan->items->map(fn ($item): array => [
                'description' => $item->description,
                'quantity' => (int) $item->quantity,
                'unit_cost' => (float) $item->unit_cost,
            ])->all();
        }

        $subtotal = round(collect($validated['items'])->sum(
            fn (array $item): float => (float) $item['quantity'] * (float) $item['unit_cost']
        ), 2);

        $split = Transaction::calculateHealthCardSplit(
            $patient,
            $subtotal,
            (bool) ($validated['use_health_card'] ?? true)
        );

        $downPayment = min((float) ($validated['down_payment'] ?? 0), (float) $split['patient_responsibility']);
        $remaining = round((float) $split['patient_responsibility'] - $downPayment, 2);
        $terms = match ($validated['frequency']) {
            'weekly' => 4,
            'biweekly' => 6,
            'monthly' => 12,
        };

        return response()->json([
            'subtotal' => $subtotal,
            'insurance_covered' => (float) $split['insurance_covered'],
            'patient_responsibility' => (float) $split['patient_responsibility'],
            'remaining_card_balance' => (float) $split['new_card_balance'],
            'down_payment' => round($downPayment, 2),
            'installments' => [
                'frequency' => $validated['frequency'],
                'count' => $terms,
                'amount' => round($remaining / $terms, 2),
            ],
            'items' => $validated['items'],
        ]);
    }

    public function patientInstructions(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        return response()->json(
            $patient->postOperativeInstructions()->with('appointment.service')->latest()->get()
        );
    }

    public function acknowledgeInstruction(Request $request, PostOperativeInstruction $instruction): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        abort_unless($instruction->patient_reg_number === $patient->reg_number, 403, 'These instructions do not belong to you.');

        $instruction->update(['acknowledged_at' => $instruction->acknowledged_at ?? now()]);

        $this->recordAudit($request, 'POST_OP_INSTRUCTION_ACKNOWLEDGED', 'post_op_instructions', (string) $instruction->id);

        return response()->json([
            'message' => 'Instructions acknowledged.',
            'instruction' => $instruction,
        ]);
    }

    /**
     * Patient: one payload driving the treatment-journey checklist.
     */
    public function carePlan(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $nextAppointment = $patient->appointments()
            ->where('scheduled_at', '>=', now())
            ->whereNotIn('status', [AppointmentStatus::Cancelled])
            ->orderBy('scheduled_at')
            ->first();

        $tasks = collect([
            [
                'key' => 'intake',
                'label' => 'Complete pre-visit intake',
                'complete' => $nextAppointment
                    ? $patient->intakeForms()->where('appointment_id', $nextAppointment->id)->whereNotNull('signed_at')->exists()
                    : $patient->intakeForms()->whereNotNull('signed_at')->exists(),
            ],
            [
                'key' => 'documents',
                'label' => 'Sign pending documents',
                'complete' => $patient->signedDocuments()->where('status', 'pending')->doesntExist(),
            ],
            [
                'key' => 'treatment_plan',
                'label' => 'Respond to treatment plans',
                'complete' => $patient->treatmentPlans()->where('status', 'sent')->doesntExist(),
            ],
            [
                'key' => 'post_op',
                'label' => 'Acknowledge post-op instructions',
                'complete' => $patient->postOperativeInstructions()->whereNull('acknowledged_at')->doesntExist(),
            ],
        ]);

        $recallDays = (int) (HrSystemConfig::value('recall_inactive_days') ?? 180);
        $recallDue = ! $patient->last_appt_date || $patient->last_appt_date->lt(now()->subDays($recallDays));

        return response()->json([
            'next_appointment' => $nextAppointment?->load(['doctor', 'service']),
            'tasks' => $tasks,
            'progress' => [
                'completed' => $tasks->where('complete', true)->count(),
                'total' => $tasks->count(),
                'percent' => (int) round($tasks->where('complete', true)->count() / $tasks->count() * 100),
            ],
            'recall' => [
                'due' => $recallDays,
                'overdue' => $recallDue,
                'last_visit' => $patient->last_appt_date?->toDateString(),
            ],
        ]);
    }

    private function nextPlanNumber(): string
    {
        $sequence = (int) TreatmentPlan::max('id') + 1;

        do {
            $candidate = 'TP-'.str_pad((string) $sequence, 5, '0', STR_PAD_LEFT).'-'.Str::upper(Str::random(4));
        } while (TreatmentPlan::where('plan_number', $candidate)->exists());

        return $candidate;
    }

    private function serviceName(string $serviceCode): string
    {
        return DentalService::where('service_code', $serviceCode)->value('service_name') ?? $serviceCode;
    }

    private function recordAudit(Request $request, string $action, string $entity, string $targetId, array $meta = []): void
    {
        DB::table('audit_logs')->insert([
            'user_id' => $request->user() instanceof User ? $request->user()->id : null,
            'action' => $action,
            'target_entity' => $entity,
            'target_id' => $targetId,
            'ip_address' => $request->ip(),
            'metadata' => json_encode($meta),
            'created_at' => now(),
        ]);
    }
}
