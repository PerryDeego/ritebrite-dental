<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\Patient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Notification::with('sender:id,name')->orderByDesc('created_at');

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($search = $request->query('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('patient_name', 'like', "%{$search}%")
                    ->orWhere('patient_reg_number', 'like', "%{$search}%")
                    ->orWhere('contact_number', 'like', "%{$search}%");
            });
        }

        return response()->json($query->paginate(20));
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'patient_reg_number' => ['required', 'string', 'exists:patients,reg_number'],
            'channel' => ['required', 'in:sms,email,whatsapp'],
            'message' => ['required', 'string', 'max:1000'],
            'status' => ['nullable', 'in:pending,sent,delivered,failed'],
        ]);

        $patient = Patient::findOrFail($validated['patient_reg_number']);
        $status = $validated['status'] ?? 'sent';

        $notification = Notification::create([
            'patient_reg_number' => $patient->reg_number,
            'patient_name' => $patient->full_name,
            'contact_number' => $patient->phone_number,
            'channel' => $validated['channel'],
            'message' => $validated['message'],
            'status' => $status,
            'sent_at' => $status === 'sent' ? now() : null,
            'sent_by' => $request->user()?->id,
        ]);

        return response()->json([
            'message' => "Notice recorded for {$patient->full_name}.",
            'notification' => $notification->load('sender:id,name'),
        ], 201);
    }

    public function show(Notification $notification): JsonResponse
    {
        return response()->json($notification->load('sender:id,name'));
    }

    public function update(Request $request, Notification $notification): JsonResponse
    {
        $validated = $request->validate([
            'channel' => ['sometimes', 'in:sms,email,whatsapp'],
            'message' => ['sometimes', 'string', 'max:1000'],
            'status' => ['sometimes', 'in:pending,sent,delivered,failed'],
        ]);

        if (isset($validated['status']) && $validated['status'] === 'sent' && ! $notification->sent_at) {
            $validated['sent_at'] = now();
        }

        $notification->update($validated);

        return response()->json([
            'message' => 'Notice updated.',
            'notification' => $notification->fresh()->load('sender:id,name'),
        ]);
    }

    public function destroy(Notification $notification): JsonResponse
    {
        $notification->delete();

        return response()->json(['message' => 'Notice deleted.']);
    }
}
