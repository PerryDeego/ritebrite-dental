<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CannedReply;
use App\Models\Conversation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InboxOperationsController extends Controller
{
    public function cannedReplies(Request $request): JsonResponse
    {
        $this->authorizeInbox($request);

        $query = CannedReply::query();

        if ($category = $request->query('category')) {
            $query->where('category', $category);
        }

        return response()->json(
            $query->orderBy('category')->orderBy('title')->get()
        );
    }

    public function storeCannedReply(Request $request): JsonResponse
    {
        $this->authorizeInbox($request);

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:120'],
            'category' => ['nullable', 'string', 'max:60'],
            'body' => ['required', 'string', 'max:5000'],
            'is_active' => ['boolean'],
        ]);

        $reply = CannedReply::create($validated + [
            'created_by' => $request->user()->username,
        ]);

        return response()->json([
            'message' => 'Saved reply created.',
            'canned_reply' => $reply,
        ], 201);
    }

    public function updateCannedReply(Request $request, CannedReply $cannedReply): JsonResponse
    {
        $this->authorizeInbox($request);

        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:120'],
            'category' => ['sometimes', 'nullable', 'string', 'max:60'],
            'body' => ['sometimes', 'string', 'max:5000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $cannedReply->update($validated);

        return response()->json([
            'message' => 'Saved reply updated.',
            'canned_reply' => $cannedReply,
        ]);
    }

    public function destroyCannedReply(Request $request, CannedReply $cannedReply): JsonResponse
    {
        $this->authorizeInbox($request);

        $cannedReply->delete();

        return response()->json(['message' => 'Saved reply deleted.']);
    }

    /**
     * Manual queue controls: priority, tags and SLA deadline.
     */
    public function triage(Request $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeInbox($request);

        $validated = $request->validate([
            'priority' => ['sometimes', Rule::in(['low', 'normal', 'high', 'urgent'])],
            'tags' => ['sometimes', 'array'],
            'tags.*' => ['string', 'max:40'],
            'sla_due_at' => ['sometimes', 'nullable', 'date'],
        ]);

        $conversation->update($validated);

        return response()->json([
            'message' => 'Conversation triage updated.',
            'conversation' => $conversation->fresh(['messages', 'patient']),
        ]);
    }

    /**
     * Rules-based priority, tag and SLA assignment from conversation content.
     */
    public function autoTriage(Request $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeInbox($request);

        $rules = $this->applyRules($conversation);

        return response()->json([
            'message' => 'Conversation triaged using clinic rules.',
            'triage' => $rules,
            'conversation' => $conversation->fresh(['messages', 'patient']),
        ]);
    }

    /**
     * SLA board for the inbox queue.
     */
    public function slaBoard(Request $request): JsonResponse
    {
        $this->authorizeInbox($request);

        $conversations = Conversation::whereNotNull('sla_due_at')
            ->whereNotIn('status', ['closed'])
            ->with('patient')
            ->orderBy('sla_due_at')
            ->get()
            ->map(fn (Conversation $conversation): array => [
                'id' => $conversation->id,
                'visitor_name' => $conversation->visitor_name,
                'patient_name' => $conversation->patient?->full_name,
                'status' => $conversation->status,
                'priority' => $conversation->priority,
                'tags' => $conversation->tags ?? [],
                'sla_due_at' => $conversation->sla_due_at?->toDateTimeString(),
                'is_overdue' => $conversation->sla_due_at?->lt(now()) ?? false,
            ]);

        return response()->json($conversations);
    }

    private function authorizeInbox(Request $request): void
    {
        $permissions = $request->user()->roleModel?->permissions ?? [];

        if (! in_array('*', $permissions, true) && ! in_array('inbox', $permissions, true)) {
            abort(403, 'You do not have permission to manage inbox operations.');
        }
    }

    /**
     * @return array{priority: string, tags: array<int, string>, sla_due_at: string}
     */
    private function applyRules(Conversation $conversation): array
    {
        $body = $conversation->messages()->orderBy('id')->pluck('body')->implode(' ');
        $metadata = json_encode($conversation->metadata ?? []);
        $haystack = mb_strtolower($body.' '.$metadata);

        $tags = [];
        $priority = 'normal';
        $slaHours = 24;

        if (str_contains($haystack, 'handoff') || str_contains($haystack, 'staff member')) {
            $tags[] = 'handoff';
            $priority = 'high';
            $slaHours = 8;
        }

        if (str_contains($haystack, 'balance') || str_contains($haystack, 'refund') || str_contains($haystack, 'insurance')) {
            $tags[] = 'billing';
            $priority = 'high';
            $slaHours = 4;
        }

        if (str_contains($haystack, 'pain') || str_contains($haystack, 'emergency') || str_contains($haystack, 'urgent')) {
            $tags[] = 'urgent-care';
            $priority = 'urgent';
            $slaHours = 1;
        }

        if (str_contains($haystack, 'appointment') || str_contains($haystack, 'reschedule')) {
            $tags[] = 'appointment';
        }

        $slaDueAt = now()->addHours($slaHours);
        $conversation->update([
            'priority' => $priority,
            'tags' => array_values(array_unique($tags)),
            'sla_due_at' => $slaDueAt,
        ]);

        return [
            'priority' => $priority,
            'tags' => array_values(array_unique($tags)),
            'sla_due_at' => $slaDueAt->toDateTimeString(),
        ];
    }
}
