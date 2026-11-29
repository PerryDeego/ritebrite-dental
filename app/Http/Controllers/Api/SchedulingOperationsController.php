<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\AppointmentWaitlist;
use App\Models\DentalService;
use App\Models\StaffMember;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use RuntimeException;

class SchedulingOperationsController extends Controller
{
    /**
     * Calendar payload for day/week/month scheduling views.
     */
    public function calendar(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'date_from' => ['sometimes', 'date'],
            'date_to' => ['sometimes', 'date', 'after_or_equal:date_from'],
            'doctor' => ['sometimes', 'nullable', 'string', 'exists:staff_members,emp_number'],
        ]);

        $dateFrom = isset($validated['date_from'])
            ? Carbon::parse($validated['date_from'])->startOfDay()
            : now()->startOfDay();
        $dateTo = isset($validated['date_to'])
            ? Carbon::parse($validated['date_to'])->endOfDay()
            : $dateFrom->copy()->addDays(6)->endOfDay();

        $query = Appointment::with(['patient', 'doctor', 'service'])
            ->whereBetween('scheduled_at', [$dateFrom, $dateTo]);

        $user = $request->user();

        if ($user->isClinicalRole() && $user->staffMember) {
            $query->where('staff_emp_number', $user->staffMember->emp_number);
        } elseif (! empty($validated['doctor'])) {
            $query->where('staff_emp_number', $validated['doctor']);
        }

        $appointments = $query->orderBy('scheduled_at')->get();

        $missedCounts = Appointment::whereIn('status', [AppointmentStatus::Missed])
            ->selectRaw('patient_reg_number, COUNT(*) as missed_count')
            ->groupBy('patient_reg_number')
            ->pluck('missed_count', 'patient_reg_number');

        return response()->json([
            'range' => [
                'date_from' => $dateFrom->toDateString(),
                'date_to' => $dateTo->toDateString(),
            ],
            'appointments' => $appointments,
            'by_date' => $appointments->groupBy(fn (Appointment $appointment): string => $appointment->scheduled_at->toDateString()),
            'risk_flags' => $appointments->mapWithKeys(function (Appointment $appointment) use ($missedCounts): array {
                $missed = (int) ($missedCounts->get($appointment->patient_reg_number) ?? 0);
                $hasBalance = (float) ($appointment->patient?->outstanding_balance ?? 0) > 0;

                return [$appointment->id => [
                    'no_show_risk' => $missed >= 2,
                    'outstanding_balance' => $hasBalance,
                    'missed_visits' => $missed,
                ]];
            }),
        ]);
    }

    /**
     * Check a proposed slot against 30-minute overlap rules and clinic hours.
     */
    public function checkConflict(Request $request): JsonResponse
    {
        $this->authorizeScheduling($request);

        $validated = $request->validate([
            'staff_emp_number' => ['required', 'string', 'exists:staff_members,emp_number'],
            'scheduled_at' => ['required', 'date'],
            'ignore_appointment_id' => ['sometimes', 'nullable', 'integer', 'exists:appointments,id'],
        ]);

        $scheduledAt = Carbon::parse($validated['scheduled_at']);

        if (! $this->isWithinWorkingHours($scheduledAt)) {
            return response()->json([
                'available' => false,
                'reason' => 'The clinic is closed at this time.',
                'conflicts' => [],
            ]);
        }

        $conflicts = $this->conflictingAppointments(
            $validated['staff_emp_number'],
            $scheduledAt,
            $validated['ignore_appointment_id'] ?? null
        )->with(['patient', 'service'])->get();

        return response()->json([
            'available' => $conflicts->isEmpty(),
            'reason' => $conflicts->isEmpty() ? null : 'This time overlaps another appointment.',
            'conflicts' => $conflicts,
        ]);
    }

    public function waitlist(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['sometimes', Rule::in(['pending', 'offered', 'fulfilled', 'cancelled'])],
            'patient' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);

        $query = AppointmentWaitlist::with(['patient', 'service', 'doctor', 'fulfilledAppointment']);

        if (! empty($validated['status'])) {
            $query->where('status', $validated['status']);
        }

        if (! empty($validated['patient'])) {
            $search = $validated['patient'];
            $query->where(function ($inner) use ($search): void {
                $inner->where('patient_reg_number', 'like', "%{$search}%")
                    ->orWhereHas('patient', function ($patientQuery) use ($search): void {
                        $patientQuery->where('first_name', 'like', "%{$search}%")
                            ->orWhere('last_name', 'like', "%{$search}%");
                    });
            });
        }

        return response()->json(
            $query->orderByRaw("CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END")
                ->orderBy('requested_for')
                ->get()
        );
    }

    public function storeWaitlist(Request $request): JsonResponse
    {
        $this->authorizeScheduling($request);

        $validated = $request->validate([
            'patient_reg_number' => ['required', 'string', 'exists:patients,reg_number'],
            'service_code' => ['required', 'string', 'exists:dental_services,service_code'],
            'preferred_staff_emp_number' => ['nullable', 'string', 'exists:staff_members,emp_number'],
            'requested_for' => ['required', 'date', 'after:now'],
            'priority' => ['sometimes', Rule::in(['low', 'normal', 'high'])],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        if (! empty($validated['preferred_staff_emp_number'])) {
            $service = DentalService::findOrFail($validated['service_code']);
            $doctor = StaffMember::where('emp_number', $validated['preferred_staff_emp_number'])->firstOrFail();

            abort_if(
                $this->staffSpecialisationValue($doctor) !== $this->specialisationValue($service),
                422,
                'The selected practitioner does not match this service specialisation.'
            );
        }

        $entry = AppointmentWaitlist::create($validated + [
            'created_by' => $request->user()->username,
        ]);

        return response()->json([
            'message' => 'Patient added to the appointment waitlist.',
            'waitlist' => $entry->load(['patient', 'service', 'doctor']),
        ], 201);
    }

    public function updateWaitlist(Request $request, AppointmentWaitlist $waitlist): JsonResponse
    {
        $this->authorizeScheduling($request);

        $validated = $request->validate([
            'status' => ['sometimes', Rule::in(['pending', 'offered', 'fulfilled', 'cancelled'])],
            'priority' => ['sometimes', Rule::in(['low', 'normal', 'high'])],
            'requested_for' => ['sometimes', 'date'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        $waitlist->update($validated);

        return response()->json([
            'message' => 'Waitlist entry updated.',
            'waitlist' => $waitlist->fresh(['patient', 'service', 'doctor']),
        ]);
    }

    public function destroyWaitlist(Request $request, AppointmentWaitlist $waitlist): JsonResponse
    {
        $this->authorizeScheduling($request);

        $waitlist->delete();

        return response()->json(['message' => 'Waitlist entry removed.']);
    }

    /**
     * Book the first suitable slot for a waitlisted patient.
     */
    public function offerWaitlist(Request $request, AppointmentWaitlist $waitlist): JsonResponse
    {
        $this->authorizeScheduling($request);

        abort_if(
            in_array($waitlist->status, ['fulfilled', 'cancelled'], true) || $waitlist->fulfilled_appointment_id,
            422,
            'This waitlist entry is no longer available to offer.'
        );

        $appointment = $this->fulfillWaitlist($waitlist);

        if (! $appointment) {
            return response()->json([
                'message' => 'No suitable slot is available for this waitlist entry.',
                'waitlist' => $waitlist->fresh(['patient', 'service']),
            ], 422);
        }

        return response()->json([
            'message' => 'Waitlist entry converted into an appointment.',
            'appointment' => $appointment,
            'waitlist' => $waitlist->fresh(['patient', 'service', 'fulfilledAppointment']),
        ]);
    }

    /**
     * Used when an appointment is cancelled so a waiting patient can take the slot.
     */
    public function promoteFromCancellation(Appointment $appointment): ?AppointmentWaitlist
    {
        $candidate = AppointmentWaitlist::where('status', 'pending')
            ->where('service_code', $appointment->service_code)
            ->where('requested_for', '<=', $appointment->scheduled_at->copy()->addDay())
            ->orderByRaw("CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END")
            ->orderBy('requested_for')
            ->first();

        if (! $candidate) {
            return null;
        }

        return $this->fulfillWaitlist($candidate, $appointment->scheduled_at)
            ? $candidate->fresh()
            : null;
    }

    public function checkIn(Appointment $appointment): JsonResponse
    {
        if (! $appointment->scheduled_at?->isSameDay(now())) {
            return response()->json(['message' => 'Only appointments scheduled for today can be checked in.'], 422);
        }

        if (! in_array($appointment->status, [AppointmentStatus::Scheduled], true)) {
            return response()->json(['message' => 'This visit is no longer eligible for check-in.'], 422);
        }

        $appointment->update(['checked_in_at' => $appointment->checked_in_at ?? now()]);

        return response()->json([
            'message' => 'Patient checked in.',
            'appointment' => $appointment->fresh(['patient', 'doctor', 'service']),
        ]);
    }

    private function fulfillWaitlist(AppointmentWaitlist $waitlist, ?Carbon $preferredSlot = null): ?Appointment
    {
        return DB::transaction(function () use ($waitlist, $preferredSlot): ?Appointment {
            $service = $waitlist->service;
            $doctors = $waitlist->preferred_staff_emp_number
                ? StaffMember::where('emp_number', $waitlist->preferred_staff_emp_number)->where('is_active', true)->get()
                : StaffMember::where('is_active', true)
                    ->where('specialisation', $this->specialisationValue($service))
                    ->get();

            foreach ($doctors as $doctor) {
                $slots = $preferredSlot
                    ? [$preferredSlot->copy()]
                    : $this->availableSlots($waitlist->requested_for);

                foreach ($slots as $slot) {
                    if (! $this->isWithinWorkingHours($slot)) {
                        continue;
                    }

                    if ($this->conflictingAppointments($doctor->emp_number, $slot)->exists()) {
                        continue;
                    }

                    try {
                        $appointment = Appointment::bookSlot([
                            'patient_reg_number' => $waitlist->patient_reg_number,
                            'staff_emp_number' => $doctor->emp_number,
                            'service_code' => $waitlist->service_code,
                            'scheduled_at' => $slot->toDateTimeString(),
                            'notes' => trim('[Waitlist] '.($waitlist->notes ?? '')),
                        ]);
                    } catch (RuntimeException) {
                        continue;
                    }

                    $waitlist->update([
                        'status' => 'fulfilled',
                        'fulfilled_appointment_id' => $appointment->id,
                        'preferred_staff_emp_number' => $doctor->emp_number,
                    ]);

                    DB::table('audit_logs')->insert([
                        'user_id' => null,
                        'action' => 'WAITLIST_FULFILLED',
                        'target_entity' => 'appointments',
                        'target_id' => (string) $appointment->id,
                        'ip_address' => request()->ip(),
                        'metadata' => json_encode(['waitlist_id' => $waitlist->id]),
                        'created_at' => now(),
                    ]);

                    return $appointment;
                }
            }

            return null;
        });
    }

    /**
     * @return Builder<Appointment>
     */
    private function conflictingAppointments(string $empNumber, Carbon $scheduledAt, ?int $ignoreId = null)
    {
        return Appointment::query()
            ->where('staff_emp_number', $empNumber)
            ->where('scheduled_at', '>=', $scheduledAt->copy()->subMinutes(29))
            ->where('scheduled_at', '<=', $scheduledAt->copy()->addMinutes(29))
            ->whereNotIn('status', [AppointmentStatus::Cancelled])
            ->when($ignoreId, fn ($query) => $query->where('id', '!=', $ignoreId))
            ->lockForUpdate();
    }

    /**
     * @return array<int, Carbon>
     */
    private function availableSlots(Carbon $requestedFor): array
    {
        $day = $requestedFor->copy()->startOfDay();
        $windows = $this->workingWindows($day);
        $slots = [];

        foreach ($windows as [$startHour, $endHour]) {
            $slot = $day->copy()->setTime($startHour, 0);

            while ($slot->lt($day->copy()->setTime($endHour, 0))) {
                if ($slot->gte($requestedFor)) {
                    $slots[] = $slot->copy();
                }

                $slot->addMinutes(30);
            }
        }

        return $slots;
    }

    /**
     * @return array<int, array{0: int, 1: int}>
     */
    private function workingWindows(Carbon $day): array
    {
        return match ($day->dayOfWeek) {
            Carbon::SUNDAY => [],
            Carbon::SATURDAY => [[9, 14]],
            default => [[8, 17]],
        };
    }

    private function isWithinWorkingHours(Carbon $scheduledAt): bool
    {
        $end = $scheduledAt->copy()->addMinutes(30);

        foreach ($this->workingWindows($scheduledAt->copy()->startOfDay()) as [$startHour, $endHour]) {
            $windowStart = $scheduledAt->copy()->setTime($startHour, 0);
            $windowEnd = $scheduledAt->copy()->setTime($endHour, 0);

            if ($scheduledAt->gte($windowStart) && $end->lte($windowEnd)) {
                return true;
            }
        }

        return false;
    }

    private function authorizeScheduling(Request $request): void
    {
        $permissions = $request->user()->roleModel?->permissions ?? [];

        if (! in_array('*', $permissions, true)
            && ! in_array('appointments', $permissions, true)
            && ! $request->user()->isClinicalRole()) {
            abort(403, 'You do not have permission to manage scheduling operations.');
        }
    }

    private function specialisationValue(DentalService $service): string
    {
        $value = $service->specialist_type;

        return $value instanceof \BackedEnum ? (string) $value->value : (string) $value;
    }

    private function staffSpecialisationValue(StaffMember $doctor): string
    {
        $value = $doctor->specialisation;

        return $value instanceof \BackedEnum ? (string) $value->value : (string) $value;
    }
}
