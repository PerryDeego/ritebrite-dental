<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\DentalService;
use App\Models\StaffMember;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rules\Enum;
use RuntimeException;

class AppointmentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Appointment::with(['patient', 'doctor', 'service'])
            ->orderBy('scheduled_at');

        // Isolate schedule to logged-in practitioner if clinical role
        if ($user->isClinicalRole() && $user->staffMember) {
            $query->forDoctor($user->staffMember->emp_number);
        }

        if ($date = $request->query('date')) {
            $query->whereDate('scheduled_at', $date);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        return response()->json($query->get());
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'patient_reg_number' => ['required', 'string', 'exists:patients,reg_number'],
            'staff_emp_number' => ['required', 'string', 'exists:staff_members,emp_number'],
            'service_code' => ['required', 'string', 'exists:dental_services,service_code'],
            'scheduled_at' => ['required', 'date', 'after:now'],
            'notes' => ['nullable', 'string'],
        ]);

        try {
            $appointment = Appointment::bookSlot($validated);

            return response()->json([
                'message' => 'Appointment booked successfully.',
                'appointment' => $appointment,
            ], 201);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        }
    }

    public function show(Appointment $appointment): JsonResponse
    {
        return response()->json($appointment->load(['patient', 'doctor', 'service']));
    }

    public function reschedule(Request $request, Appointment $appointment): JsonResponse
    {
        $validated = $request->validate([
            'scheduled_at' => ['required', 'date', 'after:now'],
        ]);

        try {
            $updated = $appointment->reschedule($validated['scheduled_at']);

            return response()->json([
                'message' => 'Appointment rescheduled.',
                'appointment' => $updated,
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        }
    }

    public function update(Request $request, Appointment $appointment): JsonResponse
    {
        $validated = $request->validate([
            'patient_reg_number' => ['sometimes', 'string', 'exists:patients,reg_number'],
            'staff_emp_number' => ['sometimes', 'string', 'exists:staff_members,emp_number'],
            'service_code' => ['sometimes', 'string', 'exists:dental_services,service_code'],
            'scheduled_at' => ['sometimes', 'date', 'after:now'],
            'status' => ['sometimes', new Enum(AppointmentStatus::class)],
            'notes' => ['nullable', 'string'],
        ]);

        try {
            $updated = DB::transaction(function () use ($validated, $appointment) {
                $doctor = isset($validated['staff_emp_number'])
                    ? StaffMember::where('emp_number', $validated['staff_emp_number'])->firstOrFail()
                    : $appointment->doctor;
                $service = isset($validated['service_code'])
                    ? DentalService::where('service_code', $validated['service_code'])->firstOrFail()
                    : $appointment->service;

                if ($doctor && $service) {
                    $this->assertSpecialistMatch($doctor, $service);
                }

                if (isset($validated['scheduled_at'])) {
                    $scheduledAt = Carbon::parse($validated['scheduled_at']);
                    $empNumber = $validated['staff_emp_number'] ?? $appointment->staff_emp_number;
                    $this->assertSlotAvailable($empNumber, $scheduledAt, $appointment->id);
                    $validated['scheduled_at'] = $scheduledAt;
                }

                $appointment->update($validated);

                if (isset($scheduledAt) && $appointment->patient) {
                    $appointment->patient->update(['next_appt_date' => $scheduledAt->toDateString()]);
                }

                return $appointment->fresh(['patient', 'doctor', 'service']);
            });

            return response()->json([
                'message' => 'Appointment updated.',
                'appointment' => $updated,
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        }
    }

    public function cancel(Appointment $appointment, SchedulingOperationsController $scheduling): JsonResponse
    {
        $appointment->update(['status' => AppointmentStatus::Cancelled]);
        $promoted = $scheduling->promoteFromCancellation($appointment);

        return response()->json([
            'message' => 'Appointment cancelled.',
            'waitlist_promoted' => $promoted ? [
                'waitlist_id' => $promoted->id,
                'patient_name' => $promoted->patient?->full_name,
            ] : null,
        ]);
    }

    public function destroy(Appointment $appointment): JsonResponse
    {
        $appointment->delete();

        return response()->json(['message' => 'Appointment deleted.']);
    }

    private function assertSpecialistMatch(StaffMember $doctor, DentalService $service): void
    {
        $doctorSpec = $doctor->specialisation instanceof \BackedEnum
            ? $doctor->specialisation->value
            : $doctor->specialisation;
        $serviceSpec = $service->specialist_type instanceof \BackedEnum
            ? $service->specialist_type->value
            : $service->specialist_type;

        if ($doctorSpec !== $serviceSpec) {
            throw new RuntimeException(
                "Specialist mismatch: {$service->service_name} requires a {$serviceSpec}, but {$doctor->full_name} is a {$doctorSpec}."
            );
        }
    }

    private function assertSlotAvailable(string $empNumber, Carbon $scheduledAt, ?int $ignoreId = null): void
    {
        $query = Appointment::query()
            ->where('staff_emp_number', $empNumber)
            ->where('scheduled_at', $scheduledAt->toDateTimeString())
            ->whereNotIn('status', [AppointmentStatus::Cancelled]);

        if ($ignoreId) {
            $query->where('id', '!=', $ignoreId);
        }

        if ($query->lockForUpdate()->exists()) {
            throw new RuntimeException(
                "Schedule conflict: Time slot {$scheduledAt->format('Y-m-d h:i A')} is unavailable."
            );
        }
    }

    /**
     * Dispatch reminders for appointments within the HR-configured lead window (default 48 hrs).
     */
    public function dispatchReminders(): JsonResponse
    {
        $dueAppointments = Appointment::with(['patient', 'doctor', 'service'])
            ->dueForReminder()
            ->get();

        $dispatched = [];

        foreach ($dueAppointments as $appt) {
            // Hook for SMS/Email gateway (Twilio / Laravel Mail)
            $appt->markReminderSent();

            $dispatched[] = [
                'appointment_id' => $appt->id,
                'patient_name' => $appt->patient->full_name,
                'phone_number' => $appt->patient->phone_number,
                'doctor_name' => $appt->doctor->full_name,
                'service' => $appt->service->service_name,
                'scheduled_at' => $appt->scheduled_at->toDateTimeString(),
            ];
        }

        return response()->json([
            'message' => count($dispatched).' appointment reminder(s) dispatched.',
            'reminders' => $dispatched,
        ]);
    }

    /**
     * Create a single-use patient confirmation/reschedule link.
     */
    public function responseLink(Appointment $appointment): JsonResponse
    {
        $token = $appointment->issueResponseToken();

        return response()->json([
            'message' => 'Appointment response link created.',
            'url' => url('/appointment/respond?token='.$token),
            'expires_at' => now()->addDays(7)->toDateTimeString(),
        ], 201);
    }
}
