<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Http\Controllers\Controller;
use App\Models\AppointmentResponseToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

class AppointmentLinkController extends Controller
{
    public function show(string $token): JsonResponse
    {
        $responseToken = $this->resolveToken($token);
        $appointment = $responseToken->appointment->load(['patient', 'doctor', 'service']);

        return response()->json([
            'appointment' => [
                'id' => $appointment->id,
                'patient_name' => $appointment->patient->full_name,
                'service_name' => $appointment->service->service_name,
                'specialist_type' => $appointment->service->specialist_type->value,
                'doctor_name' => $appointment->doctor->full_name,
                'scheduled_at' => $appointment->scheduled_at->toDateTimeString(),
                'status' => $appointment->status->value,
                'confirmed_at' => $appointment->confirmed_at?->toDateTimeString(),
            ],
            'service_code' => $appointment->service_code,
            'staff_emp_number' => $appointment->staff_emp_number,
            'expires_at' => $responseToken->expires_at->toDateTimeString(),
        ]);
    }

    public function confirm(string $token): JsonResponse
    {
        $responseToken = $this->resolveToken($token);
        $appointment = $responseToken->appointment;

        if ($appointment->status !== AppointmentStatus::Scheduled) {
            return response()->json(['message' => 'This appointment can no longer be confirmed.'], 422);
        }

        $appointment->markConfirmed();
        $responseToken->update(['used_at' => now()]);

        return response()->json([
            'message' => 'Your appointment is confirmed. We look forward to seeing you!',
            'appointment' => $appointment->fresh(['patient', 'doctor', 'service']),
        ]);
    }

    public function reschedule(Request $request, string $token): JsonResponse
    {
        $validated = $request->validate([
            'scheduled_at' => ['required', 'date', 'after:now'],
        ]);

        $responseToken = $this->resolveToken($token);
        $appointment = $responseToken->appointment;

        if ($appointment->status !== AppointmentStatus::Scheduled) {
            return response()->json(['message' => 'This appointment can no longer be rescheduled.'], 422);
        }

        try {
            $appointment->reschedule($validated['scheduled_at']);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        $appointment->markConfirmed();
        $responseToken->update(['used_at' => now()]);

        return response()->json([
            'message' => 'Your appointment has been rescheduled and confirmed.',
            'appointment' => $appointment->fresh(['patient', 'doctor', 'service']),
        ]);
    }

    private function resolveToken(string $token): AppointmentResponseToken
    {
        $responseToken = AppointmentResponseToken::resolve($token);

        abort_unless($responseToken, 404, 'This appointment link is invalid, expired, or has already been used.');

        return $responseToken;
    }
}
