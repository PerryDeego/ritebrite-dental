<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DentalService;
use App\Models\FeeEstimate;
use App\Models\Notification;
use App\Models\Patient;
use App\Models\Transaction;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class BillingIntelligenceController extends Controller
{
    /**
     * Accounts-receivable aging buckets driven by unpaid transaction balances.
     */
    public function aging(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'as_of' => ['sometimes', 'date'],
        ]);

        $asOf = isset($validated['as_of']) ? Carbon::parse($validated['as_of']) : now();
        $patients = [];

        Transaction::with(['patient'])
            ->where('balance_remaining', '>', 0)
            ->orderByDesc('balance_remaining')
            ->get()
            ->each(function (Transaction $transaction) use ($asOf, &$patients): void {
                $bucket = $this->agingBucket($transaction->created_at->diffInDays($asOf));
                $regNumber = $transaction->patient_reg_number;

                if (! isset($patients[$regNumber])) {
                    $patients[$regNumber] = [
                        'patient_reg_number' => $regNumber,
                        'patient_name' => $transaction->patient?->full_name ?? $regNumber,
                        'total_balance' => 0.0,
                        'buckets' => [
                            'current' => 0.0,
                            'days_30' => 0.0,
                            'days_60' => 0.0,
                            'days_90_plus' => 0.0,
                        ],
                        'oldest_days' => 0,
                    ];
                }

                $days = $transaction->created_at->diffInDays($asOf);
                $patients[$regNumber]['total_balance'] += (float) $transaction->balance_remaining;
                $patients[$regNumber]['buckets'][$bucket] += (float) $transaction->balance_remaining;
                $patients[$regNumber]['oldest_days'] = max($patients[$regNumber]['oldest_days'], $days);
            });

        Patient::where('outstanding_balance', '>', 0)
            ->whereDoesntHave('transactions', fn ($query) => $query->where('balance_remaining', '>', 0))
            ->get()
            ->each(function (Patient $patient) use (&$patients): void {
                $patients[$patient->reg_number] = [
                    'patient_reg_number' => $patient->reg_number,
                    'patient_name' => $patient->full_name,
                    'total_balance' => (float) $patient->outstanding_balance,
                    'buckets' => [
                        'current' => (float) $patient->outstanding_balance,
                        'days_30' => 0.0,
                        'days_60' => 0.0,
                        'days_90_plus' => 0.0,
                    ],
                    'oldest_days' => 0,
                ];
            });

        $rows = collect($patients)->values();

        return response()->json([
            'as_of' => $asOf->toDateString(),
            'summary' => [
                'total_outstanding' => round((float) $rows->sum('total_balance'), 2),
                'current' => round((float) $rows->sum('buckets.current'), 2),
                'days_30' => round((float) $rows->sum('buckets.days_30'), 2),
                'days_60' => round((float) $rows->sum('buckets.days_60'), 2),
                'days_90_plus' => round((float) $rows->sum('buckets.days_90_plus'), 2),
            ],
            'patients' => $rows,
        ]);
    }

    /**
     * Non-destructive fee estimate; mirrors rules used by POS checkout.
     */
    public function simulateEstimate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'patient_reg_number' => ['required', 'string', 'exists:patients,reg_number'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.service_code' => ['required', 'string', 'exists:dental_services,service_code'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'use_health_card' => ['boolean'],
        ]);

        $patient = Patient::findOrFail($validated['patient_reg_number']);
        $lines = [];
        $subtotal = 0.0;

        foreach ($validated['items'] as $item) {
            $service = DentalService::findOrFail($item['service_code']);
            $lineTotal = round($service->effective_jmd_cost * (int) $item['quantity'], 2);
            $subtotal += $lineTotal;
            $lines[] = [
                'service_code' => $service->service_code,
                'service_name' => $service->service_name,
                'quantity' => (int) $item['quantity'],
                'unit_cost' => (float) $service->effective_jmd_cost,
                'line_total' => $lineTotal,
            ];
        }

        $subtotal = round($subtotal, 2);
        $split = Transaction::calculateHealthCardSplit(
            $patient,
            $subtotal,
            (bool) ($validated['use_health_card'] ?? true)
        );

        return response()->json([
            'lines' => $lines,
            'subtotal' => $subtotal,
            'breakdown' => $split,
        ]);
    }

    public function estimates(): JsonResponse
    {
        return response()->json(
            FeeEstimate::with('patient')->latest()->get()
        );
    }

    public function storeEstimate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'patient_reg_number' => ['required', 'string', 'exists:patients,reg_number'],
            'title' => ['required', 'string', 'max:150'],
            'payload' => ['required', 'array'],
            'subtotal' => ['required', 'numeric', 'min:0'],
            'insurance_estimate' => ['required', 'numeric', 'min:0'],
            'patient_responsibility' => ['required', 'numeric', 'min:0'],
        ]);

        $estimate = FeeEstimate::create($validated + [
            'created_by' => $request->user()->username,
        ]);

        return response()->json([
            'message' => 'Fee estimate saved.',
            'estimate' => $estimate->load('patient'),
        ], 201);
    }

    public function destroyEstimate(FeeEstimate $feeEstimate): JsonResponse
    {
        $feeEstimate->delete();

        return response()->json(['message' => 'Fee estimate deleted.']);
    }

    /**
     * Escalation list for balance reminders, with suggested action levels.
     */
    public function reminders(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'level' => ['sometimes', Rule::in(['reminder', 'follow_up', 'escalation'])],
        ]);

        $rows = Patient::where('outstanding_balance', '>', 0)
            ->orderByDesc('outstanding_balance')
            ->get()
            ->map(function (Patient $patient): array {
                $days = $patient->last_appt_date ? $patient->last_appt_date->diffInDays(now()) : 999;

                return [
                    'patient_reg_number' => $patient->reg_number,
                    'patient_name' => $patient->full_name,
                    'contact_number' => $patient->phone_number,
                    'outstanding_balance' => (float) $patient->outstanding_balance,
                    'days_since_visit' => $days === 999 ? null : $days,
                    'level' => $this->reminderLevel($days, (float) $patient->outstanding_balance),
                    'suggested_message' => $this->reminderMessage($patient),
                ];
            });

        if (! empty($validated['level'])) {
            $rows = $rows->where('level', $validated['level'])->values();
        }

        return response()->json($rows);
    }

    public function dispatchReminders(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'patient_reg_numbers' => ['required', 'array', 'min:1'],
            'patient_reg_numbers.*' => ['string', 'exists:patients,reg_number'],
            'channel' => ['sometimes', Rule::in(['sms', 'email'])],
        ]);

        $dispatched = DB::transaction(function () use ($validated, $request): array {
            $sent = [];

            foreach ($validated['patient_reg_numbers'] as $regNumber) {
                $patient = Patient::findOrFail($regNumber);
                $message = $this->reminderMessage($patient);

                $recentDuplicate = Notification::where('patient_reg_number', $regNumber)
                    ->where('message', $message)
                    ->where('created_at', '>=', now()->subDay())
                    ->exists();

                if ($recentDuplicate) {
                    continue;
                }

                Notification::create([
                    'patient_reg_number' => $patient->reg_number,
                    'patient_name' => $patient->full_name,
                    'contact_number' => $patient->phone_number,
                    'channel' => $validated['channel'] ?? 'sms',
                    'message' => $message,
                    'status' => 'sent',
                    'sent_at' => now(),
                    'sent_by' => $request->user()->id,
                ]);

                $sent[] = $patient->reg_number;
            }

            return $sent;
        });

        return response()->json([
            'message' => count($dispatched).' balance reminder(s) dispatched.',
            'patients' => $dispatched,
        ]);
    }

    private function agingBucket(int $days): string
    {
        return match (true) {
            $days >= 90 => 'days_90_plus',
            $days >= 60 => 'days_60',
            $days >= 30 => 'days_30',
            default => 'current',
        };
    }

    private function reminderLevel(int $days, float $balance): string
    {
        return match (true) {
            $days >= 90 || $balance >= 20000 => 'escalation',
            $days >= 30 || $balance >= 10000 => 'follow_up',
            default => 'reminder',
        };
    }

    private function reminderMessage(Patient $patient): string
    {
        return 'Hello '.$patient->first_name.', you have an outstanding balance of JMD '
            .number_format((float) $patient->outstanding_balance, 2)
            .' at RiteBrite Dental Studio. Please contact us to arrange payment.';
    }
}
