<?php

namespace App\Models;

use App\Enums\AppointmentStatus;
use BackedEnum;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class Appointment extends Model
{
    use HasFactory;

    protected $fillable = [
        'patient_reg_number',
        'staff_emp_number',
        'service_code',
        'scheduled_at',
        'status',
        'notes',
        'reminder_sent_at',
        'confirmed_at',
        'checked_in_at',
    ];

    protected $casts = [
        'scheduled_at' => 'datetime',
        'reminder_sent_at' => 'datetime',
        'confirmed_at' => 'datetime',
        'checked_in_at' => 'datetime',
        'status' => AppointmentStatus::class,
    ];

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_reg_number', 'reg_number');
    }

    public function doctor(): BelongsTo
    {
        return $this->belongsTo(StaffMember::class, 'staff_emp_number', 'emp_number');
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(DentalService::class, 'service_code', 'service_code');
    }

    public function transaction(): HasOne
    {
        return $this->hasOne(Transaction::class, 'appointment_id', 'id');
    }

    /**
     * Scope: Appointments due for automated SMS/Email reminders within the HR-configured lead window.
     */
    public function scopeDueForReminder(Builder $query): Builder
    {
        $leadHours = (int) (HrSystemConfig::value('reminder_lead_hrs') ?? 48);

        return $query->where('status', AppointmentStatus::Scheduled)
            ->whereNull('reminder_sent_at')
            ->whereBetween('scheduled_at', [now(), now()->addHours($leadHours)]);
    }

    /**
     * Scope: Isolate appointments to a specific practitioner's employee number.
     */
    public function scopeForDoctor(Builder $query, string $empNumber): Builder
    {
        return $query->where('staff_emp_number', $empNumber);
    }

    /**
     * Book an appointment atomically with specialist verification & double-booking prevention.
     */
    public static function bookSlot(array $data): self
    {
        return DB::transaction(function () use ($data) {
            $patient = Patient::where('reg_number', $data['patient_reg_number'])
                ->lockForUpdate()
                ->firstOrFail();

            $doctor = StaffMember::where('emp_number', $data['staff_emp_number'])
                ->where('is_active', true)
                ->firstOrFail();

            $service = DentalService::where('service_code', $data['service_code'])
                ->firstOrFail();

            // 1. Enforce Specialist Routing (Dentist vs Dental Surgeon vs Orthodontist)
            $doctorSpec = $doctor->specialisation instanceof BackedEnum
                ? $doctor->specialisation->value
                : $doctor->specialisation;

            $serviceSpec = $service->specialist_type instanceof BackedEnum
                ? $service->specialist_type->value
                : $service->specialist_type;

            if ($doctorSpec !== $serviceSpec) {
                throw new RuntimeException(
                    "Specialist mismatch: {$service->service_name} requires a {$serviceSpec}, but {$doctor->full_name} is a {$doctorSpec}."
                );
            }

            $scheduledAt = Carbon::parse($data['scheduled_at']);

            // 2. Prevent Double-Booking on the Doctor's Calendar
            $conflictExists = self::where('staff_emp_number', $doctor->emp_number)
                ->where('scheduled_at', $scheduledAt->toDateTimeString())
                ->whereNotIn('status', [AppointmentStatus::Cancelled])
                ->lockForUpdate()
                ->exists();

            if ($conflictExists) {
                throw new RuntimeException(
                    "Schedule conflict: {$doctor->full_name} already has an appointment booked at {$scheduledAt->format('Y-m-d h:i A')}."
                );
            }

            // 3. Create Appointment Record
            $appointment = self::create([
                'patient_reg_number' => $patient->reg_number,
                'staff_emp_number' => $doctor->emp_number,
                'service_code' => $service->service_code,
                'scheduled_at' => $scheduledAt,
                'status' => AppointmentStatus::Scheduled,
                'notes' => $data['notes'] ?? null,
            ]);

            // 4. Synchronize Patient's Next Appointment Date
            $patient->next_appt_date = $scheduledAt->toDateString();
            $patient->save();

            return $appointment->load(['patient', 'doctor', 'service']);
        });
    }

    /**
     * Reschedule an existing appointment with conflict validation.
     */
    public function reschedule(string $newDateTime): self
    {
        return DB::transaction(function () use ($newDateTime) {
            $scheduledAt = Carbon::parse($newDateTime);

            $conflictExists = self::where('staff_emp_number', $this->staff_emp_number)
                ->where('id', '!=', $this->id)
                ->where('scheduled_at', $scheduledAt->toDateTimeString())
                ->whereNotIn('status', [AppointmentStatus::Cancelled])
                ->lockForUpdate()
                ->exists();

            if ($conflictExists) {
                throw new RuntimeException(
                    "Schedule conflict: Time slot {$scheduledAt->format('Y-m-d h:i A')} is unavailable."
                );
            }

            $this->update([
                'scheduled_at' => $scheduledAt,
                'status' => AppointmentStatus::Scheduled,
                'reminder_sent_at' => null, // Reset reminder so patient gets alerted for the new date
            ]);

            if ($this->patient) {
                $this->patient->update(['next_appt_date' => $scheduledAt->toDateString()]);
            }

            return $this->fresh(['patient', 'doctor', 'service']);
        });
    }

    /**
     * Mark reminder as dispatched.
     */
    public function markReminderSent(): void
    {
        $this->update(['reminder_sent_at' => now()]);
    }

    /**
     * Issue a single-use token for patient confirmation/reschedule links.
     */
    public function issueResponseToken(int $days = 7): string
    {
        return AppointmentResponseToken::issueFor($this, $days);
    }

    /**
     * Confirm the visit from a patient-facing link or the portal.
     */
    public function markConfirmed(): self
    {
        $this->update([
            'confirmed_at' => now(),
            'status' => AppointmentStatus::Scheduled,
        ]);

        return $this->fresh(['patient', 'doctor', 'service']);
    }
}
