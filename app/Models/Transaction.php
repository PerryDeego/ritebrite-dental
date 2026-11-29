<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class Transaction extends Model
{
    use HasFactory;

    protected $primaryKey = 'receipt_number';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'patient_reg_number',
        'staff_emp_number',
        'appointment_id',
        'service_code',
        'amount_charged',
        'insurance_covered',
        'patient_paid',
        'balance_remaining',
        'payment_method',
    ];

    protected $casts = [
        'amount_charged' => 'decimal:2',
        'insurance_covered' => 'decimal:2',
        'patient_paid' => 'decimal:2',
        'balance_remaining' => 'decimal:2',
    ];

    protected static function booted(): void
    {
        static::creating(function (Transaction $transaction) {
            $maxSeq = DB::table('transactions')->lockForUpdate()->max('receipt_seq') ?? 0;
            $transaction->receipt_seq = $maxSeq + 1;
            $transaction->receipt_number = 'RCPT-'.(1000 + $transaction->receipt_seq);
        });
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(StaffMember::class, 'staff_emp_number', 'emp_number');
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class, 'appointment_id', 'id');
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(DentalService::class, 'service_code', 'service_code');
    }

    /**
     * Calculate 80/20 Health Card split using active HR configuration rules.
     */
    public static function calculateHealthCardSplit(Patient $patient, float $totalFee, bool $usedHealthCard = true): array
    {
        $config = HrSystemConfig::first();

        if (! $config) {
            throw new RuntimeException('HR System Configuration not found.');
        }

        $insuranceRate = (float) $config->insurance_pct / 100;
        $insuranceCovered = 0.00;
        $availableCardBalance = (float) $patient->card_balance;

        if ($usedHealthCard && $availableCardBalance > 0) {
            $potentialCovered = round($totalFee * $insuranceRate, 2);
            $insuranceCovered = min($potentialCovered, $availableCardBalance);
        }

        $patientResponsibility = round($totalFee - $insuranceCovered, 2);

        return [
            'amount_charged' => round($totalFee, 2),
            'insurance_covered' => round($insuranceCovered, 2),
            'patient_responsibility' => $patientResponsibility,
            'new_card_balance' => round($availableCardBalance - $insuranceCovered, 2),
        ];
    }

    /**
     * Execute an atomic checkout: create receipt, deduct health card, and update patient history.
     */
    public static function processCheckout(array $data): self
    {
        return DB::transaction(function () use ($data) {
            $patient = Patient::where('reg_number', $data['patient_reg_number'])
                ->lockForUpdate()
                ->firstOrFail();

            $service = DentalService::where('service_code', $data['service_code'])
                ->firstOrFail();

            $totalFee = $service->effective_jmd_cost;
            $useCard = (bool) ($data['use_health_card'] ?? true);

            $split = self::calculateHealthCardSplit($patient, $totalFee, $useCard);

            $amountPaidNow = isset($data['patient_paid'])
                ? (float) $data['patient_paid']
                : $split['patient_responsibility'];

            $unpaidBalance = max(0.00, round($split['patient_responsibility'] - $amountPaidNow, 2));

            $transaction = self::create([
                'patient_reg_number' => $patient->reg_number,
                'staff_emp_number' => $data['staff_emp_number'],
                'appointment_id' => $data['appointment_id'] ?? null,
                'service_code' => $service->service_code,
                'amount_charged' => $split['amount_charged'],
                'insurance_covered' => $split['insurance_covered'],
                'patient_paid' => $amountPaidNow,
                'balance_remaining' => $unpaidBalance,
                'payment_method' => $data['payment_method'] ?? 'cash',
            ]);

            // Update patient health card, outstanding balance, last treatment & next appointment
            $patient->card_balance = $split['new_card_balance'];
            $patient->outstanding_balance = round((float) $patient->outstanding_balance + $unpaidBalance, 2);
            $patient->last_treatment = $service->service_name;
            $patient->last_appt_date = now()->toDateString();

            if (! empty($data['next_appt_date'])) {
                $patient->next_appt_date = $data['next_appt_date'];
            }

            $patient->save();

            // Mark linked appointment as completed if provided
            if (! empty($data['appointment_id'])) {
                Appointment::where('id', $data['appointment_id'])
                    ->update(['status' => 'completed']);
            }

            return $transaction->load([
                'patient',
                'doctor',
                'service',
            ]);
        });
    }
}
