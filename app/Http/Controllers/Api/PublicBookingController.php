<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\DentalService;
use App\Models\Patient;
use App\Models\StaffMember;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use RuntimeException;

class PublicBookingController extends Controller
{
    /**
     * Step 1: Return active treatments and specialists for patient selection.
     */
    public function options(): JsonResponse
    {
        return response()->json([
            'services' => DentalService::where('is_active', true)
                ->orderBy('service_code')
                ->get(['service_code', 'service_name', 'specialist_type', 'base_cost', 'currency']),
            'doctors' => StaffMember::where('is_active', true)
                ->whereIn('specialisation', ['Dentist', 'Dental Surgeon', 'Orthodontist'])
                ->get(['emp_number', 'first_name', 'last_name', 'specialisation']),
        ]);
    }

    /**
     * Step 2: Calculate available 30-minute slots for a specialist on a chosen date.
     */
    public function availability(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'staff_emp_number' => ['required', 'string', 'exists:staff_members,emp_number'],
            'date' => ['required', 'date', 'after_or_equal:today'],
        ]);

        $date = Carbon::parse($validated['date'], 'America/Jamaica');

        // Studio closed on Sundays
        if ($date->isSunday()) {
            return response()->json(['slots' => [], 'message' => 'RiteBrite Dental Studio is closed on Sundays.']);
        }

        // Saturday hours: 9:00 AM - 2:00 PM | Mon-Fri: 8:00 AM - 5:00 PM
        $startHour = $date->isSaturday() ? 9 : 8;
        $endHour = $date->isSaturday() ? 14 : 17;

        $bookedTimes = Appointment::where('staff_emp_number', $validated['staff_emp_number'])
            ->whereDate('scheduled_at', $date->toDateString())
            ->whereNotIn('status', [AppointmentStatus::Cancelled])
            ->pluck('scheduled_at')
            ->map(fn ($dt) => Carbon::parse($dt)->format('H:i'))
            ->toArray();

        $slots = [];
        $cursor = $date->copy()->setTime($startHour, 0);
        $end = $date->copy()->setTime($endHour, 0);

        while ($cursor < $end) {
            $timeKey = $cursor->format('H:i');
            $isPast = $cursor->lte(now('America/Jamaica')->addMinutes(30));

            $slots[] = [
                'time' => $timeKey,
                'label' => $cursor->format('g:i A'),
                'datetime' => $cursor->format('Y-m-d H:i:s'),
                'available' => ! $isPast && ! in_array($timeKey, $bookedTimes, true),
            ];

            $cursor->addMinutes(30);
        }

        return response()->json(['slots' => $slots]);
    }

    /**
     * Step 3: Confirm online booking (matches existing PT-XXXXX or registers new patient).
     */
    public function book(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'patient_type' => ['required', 'in:new,existing'],
            'reg_number' => ['required_if:patient_type,existing', 'nullable', 'string'],
            'first_name' => ['required_if:patient_type,new', 'nullable', 'string', 'max:60'],
            'last_name' => ['required_if:patient_type,new', 'nullable', 'string', 'max:60'],
            'phone_number' => ['required_if:patient_type,new', 'nullable', 'string', 'max:25'],
            'email' => [
                'nullable',
                'email',
                'max:120',
                Rule::when(
                    $request->input('patient_type') === 'new',
                    [Rule::unique('patients', 'email')]
                ),
            ],
            'date_of_birth' => ['required_if:patient_type,new', 'nullable', 'date'],
            'address' => ['required_if:patient_type,new', 'nullable', 'string', 'max:255'],
            'allergies' => ['nullable', 'string', 'max:255'],
            'service_code' => ['required', 'string', 'exists:dental_services,service_code'],
            'staff_emp_number' => ['required', 'string', 'exists:staff_members,emp_number'],
            'scheduled_at' => ['required', 'date', 'after:now'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $result = DB::transaction(function () use ($validated) {
                if ($validated['patient_type'] === 'existing') {
                    $patient = Patient::where('reg_number', strtoupper(trim($validated['reg_number'])))
                        ->firstOrFail();
                } else {
                    $patient = Patient::create([
                        'first_name' => $validated['first_name'],
                        'last_name' => $validated['last_name'],
                        'phone_number' => $validated['phone_number'],
                        'email' => $validated['email'] ?? null,
                        'date_of_birth' => $validated['date_of_birth'],
                        'address' => $validated['address'],
                        'city' => 'Kingston',
                        'state' => 'St. Andrew',
                        'allergies' => $validated['allergies'] ?? null,
                    ]);
                }

                $appointment = Appointment::bookSlot([
                    'patient_reg_number' => $patient->reg_number,
                    'staff_emp_number' => $validated['staff_emp_number'],
                    'service_code' => $validated['service_code'],
                    'scheduled_at' => $validated['scheduled_at'],
                    'notes' => trim('[Online Booking] '.($validated['notes'] ?? '')),
                ]);

                return compact('patient', 'appointment');
            });

            return response()->json([
                'message' => 'Your appointment at RiteBrite Dental Studio is confirmed!',
                'reg_number' => $result['patient']->reg_number,
                'patient_name' => $result['patient']->full_name,
                'appointment' => $result['appointment'],
            ], 201);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }
}
