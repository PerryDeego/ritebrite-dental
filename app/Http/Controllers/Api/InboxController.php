<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Conversation;
use App\Models\Lead;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InboxController extends Controller
{
    public function conversations(Request $request): JsonResponse
    {
        $perPage = min(max((int) $request->query('per_page', 20), 1), 100);
        $query = Conversation::withCount(['messages', 'leads'])->with('patient');

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($source = $request->query('source')) {
            $query->where('source', $source);
        }

        if ($search = $request->query('search')) {
            $query->where(function ($inner) use ($search): void {
                $inner->where('visitor_name', 'like', "%{$search}%")
                    ->orWhere('visitor_email', 'like', "%{$search}%")
                    ->orWhere('visitor_phone', 'like', "%{$search}%")
                    ->orWhere('patient_reg_number', 'like', "%{$search}%")
                    ->orWhereHas('patient', function ($patientQuery) use ($search): void {
                        $patientQuery->where('first_name', 'like', "%{$search}%")
                            ->orWhere('last_name', 'like', "%{$search}%");
                    });
            });
        }

        return response()->json(
            $query->latest('last_message_at')->paginate($perPage)
        );
    }

    public function show(Conversation $conversation): JsonResponse
    {
        $conversation->load(['messages', 'leads', 'patient']);

        $patient = $conversation->patient;

        return response()->json(array_merge($conversation->toArray(), [
            'patient_context' => $patient ? [
                'reg_number' => $patient->reg_number,
                'full_name' => $patient->full_name,
                'outstanding_balance' => (float) $patient->outstanding_balance,
                'next_appointment' => $patient->appointments()
                    ->where('scheduled_at', '>=', now())
                    ->orderBy('scheduled_at')
                    ->first(),
                'pending_documents' => $patient->signedDocuments()->where('status', 'pending')->count(),
                'pending_intake' => $patient->intakeForms()->whereNull('signed_at')->count(),
            ] : null,
        ]));
    }

    public function reply(Request $request, Conversation $conversation): JsonResponse
    {
        $validated = $request->validate([
            'body' => ['required', 'string', 'max:5000'],
        ]);

        $message = $conversation->messages()->create([
            'sender_type' => 'staff',
            'sender_id' => $request->user()->username,
            'body' => $validated['body'],
        ]);

        $conversation->update([
            'assigned_to' => $conversation->assigned_to ?? $request->user()->name,
            'status' => 'open',
            'last_message_at' => now(),
        ]);

        return response()->json([
            'message' => 'Reply added to the shared inbox.',
            'conversation_message' => $message,
        ], 201);
    }

    public function assign(Request $request, Conversation $conversation): JsonResponse
    {
        $validated = $request->validate([
            'assignee' => ['nullable', 'string', 'max:100'],
        ]);

        $conversation->update([
            'assigned_to' => $validated['assignee'] ?? $request->user()->name,
            'status' => 'pending',
        ]);

        return response()->json([
            'message' => 'Conversation assigned to a staff member.',
            'conversation' => $conversation->fresh(['messages', 'leads']),
        ]);
    }

    public function close(Conversation $conversation): JsonResponse
    {
        $conversation->update(['status' => 'closed']);

        return response()->json([
            'message' => 'Conversation closed.',
            'conversation' => $conversation,
        ]);
    }

    public function leads(Request $request): JsonResponse
    {
        $perPage = min(max((int) $request->query('per_page', 20), 1), 100);
        $query = Lead::with('conversation');

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        return response()->json($query->latest()->paginate($perPage));
    }

    public function updateLead(Request $request, Lead $lead): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['sometimes', Rule::in(['new', 'contacted', 'converted', 'closed'])],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        $lead->update($validated);

        return response()->json([
            'message' => 'Lead updated.',
            'lead' => $lead->fresh('conversation'),
        ]);
    }
}
