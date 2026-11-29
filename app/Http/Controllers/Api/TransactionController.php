<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DentalService;
use App\Models\Patient;
use App\Models\Transaction;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TransactionController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $perPage = min(max((int) $request->query('per_page', 20), 1), 100);

        $query = Transaction::with(['patient', 'doctor', 'service']);

        if ($search = $request->query('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('receipt_number', 'like', "%{$search}%")
                    ->orWhereHas('patient', function ($patientQuery) use ($search) {
                        $patientQuery->where('first_name', 'like', "%{$search}%")
                            ->orWhere('last_name', 'like', "%{$search}%")
                            ->orWhere('reg_number', 'like', "%{$search}%");
                    });
            });
        }

        $transactions = $query->orderByDesc('created_at')->paginate($perPage);

        return response()->json($transactions);
    }

    /**
     * Live POS preview before committing payment.
     */
    public function previewSplit(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'patient_reg_number' => ['required', 'string', 'exists:patients,reg_number'],
            'service_code' => ['required', 'string', 'exists:dental_services,service_code'],
            'use_health_card' => ['boolean'],
        ]);

        $patient = Patient::findOrFail($validated['patient_reg_number']);
        $service = DentalService::findOrFail($validated['service_code']);

        $split = Transaction::calculateHealthCardSplit(
            $patient,
            $service->effective_jmd_cost,
            (bool) ($validated['use_health_card'] ?? true)
        );

        return response()->json([
            'patient' => [
                'reg_number' => $patient->reg_number,
                'full_name' => $patient->full_name,
                'current_card_balance' => (float) $patient->card_balance,
                'allergies' => $patient->allergies,
            ],
            'service' => [
                'service_code' => $service->service_code,
                'service_name' => $service->service_name,
                'specialist_type' => $service->specialist_type->value,
                'effective_jmd_cost' => $service->effective_jmd_cost,
            ],
            'breakdown' => $split,
        ]);
    }

    /**
     * Execute consultation payment & issue receipt.
     */
    public function checkout(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'patient_reg_number' => ['required', 'string', 'exists:patients,reg_number'],
            'staff_emp_number' => ['required', 'string', 'exists:staff_members,emp_number'],
            'appointment_id' => ['nullable', 'integer', 'exists:appointments,id'],
            'service_code' => ['required', 'string', 'exists:dental_services,service_code'],
            'use_health_card' => ['boolean'],
            'patient_paid' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['nullable', 'string', 'in:cash,card,transfer'],
            'next_appt_date' => ['nullable', 'date', 'after_or_equal:today'],
        ]);

        $transaction = Transaction::processCheckout($validated);

        return response()->json([
            'message' => 'Consultation payment processed and receipt issued.',
            'receipt' => $this->formatReceipt($transaction),
        ], 201);
    }

    public function showReceipt(Transaction $transaction): JsonResponse
    {
        $transaction->load(['patient', 'doctor', 'service']);

        return response()->json($this->formatReceipt($transaction));
    }

    private function formatReceipt(Transaction $tx): array
    {
        return [
            'clinic_name' => 'RiteBrite Dental Studio',
            'tagline' => 'Care done right. Smiles made bright.',
            'receipt_number' => $tx->receipt_number,
            'issued_at' => $tx->created_at->format('Y-m-d h:i A'),
            'patient_reg_number' => $tx->patient->reg_number,
            'patient_name' => $tx->patient->full_name,
            'doctor_name' => $tx->doctor->full_name,
            'doctor_specialisation' => $tx->doctor->specialisation->value,
            'type_of_appointment' => $tx->service->service_name,
            'amount_charged' => (float) $tx->amount_charged,
            'insurance_covered' => (float) $tx->insurance_covered,
            'amount_paid' => (float) $tx->patient_paid,
            'balance' => (float) $tx->balance_remaining,
            'remaining_card_limit' => (float) $tx->patient->card_balance,
            'next_appointment_date' => $tx->patient->next_appt_date?->toDateString(),
        ];
    }
}
