<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Conversation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class MessengerController extends Controller
{
    public function verify(Request $request): Response|JsonResponse
    {
        $verifyToken = config('services.messenger.verify_token');

        if (
            $request->query('hub_mode') !== 'subscribe'
            || ! $verifyToken
            || ! config('services.messenger.app_secret')
            || ! hash_equals($verifyToken, (string) $request->query('hub_verify_token', ''))
        ) {
            return response()->json(['message' => 'Messenger webhook verification failed.'], 403);
        }

        return response((string) $request->query('hub_challenge', ''), 200);
    }

    public function webhook(Request $request): JsonResponse
    {
        $appSecret = config('services.messenger.app_secret');
        $verifyToken = config('services.messenger.verify_token');

        if (! $appSecret || ! $verifyToken) {
            return response()->json(['message' => 'Messenger webhook is not configured.'], 503);
        }

        $expected = 'sha256='.hash_hmac('sha256', $request->getContent(), $appSecret);
        $signature = (string) $request->header('X-Hub-Signature-256', '');

        if (! hash_equals($expected, $signature)) {
            return response()->json(['message' => 'Invalid Messenger signature.'], 403);
        }

        $payload = $request->all();

        if (($payload['object'] ?? null) !== 'page') {
            return response()->json(['status' => 'ignored']);
        }

        foreach ($payload['entry'] ?? [] as $entry) {
            foreach ($entry['messaging'] ?? [] as $event) {
                $this->handleMessagingEvent($event);
            }
        }

        return response()->json(['status' => 'EVENT_RECEIVED']);
    }

    /**
     * @param  array<string, mixed>  $event
     */
    private function handleMessagingEvent(array $event): void
    {
        $senderId = (string) data_get($event, 'sender.id', '');
        $text = (string) data_get($event, 'message.text', '');

        if ($senderId === '' || trim($text) === '') {
            return;
        }

        $conversation = Conversation::where('source', 'messenger')
            ->whereJsonContains('metadata->messenger_psid', $senderId)
            ->first();

        if (! $conversation) {
            $conversation = Conversation::create([
                'source' => 'messenger',
                'visitor_name' => "Messenger user {$senderId}",
                'status' => 'open',
                'metadata' => ['messenger_psid' => $senderId],
                'last_message_at' => now(),
            ]);
        }

        $conversation->messages()->create([
            'sender_type' => 'messenger',
            'sender_id' => $senderId,
            'body' => $text,
        ]);

        $result = AssistantController::answer($text, 'visitor');

        $conversation->messages()->create([
            'sender_type' => 'assistant',
            'body' => $result['answer'],
            'metadata' => ['sources' => $result['sources']],
        ]);

        $conversation->update([
            'status' => $result['needs_handoff'] ? 'pending' : 'open',
            'last_message_at' => now(),
        ]);

        $this->sendMessengerReply($senderId, $result['answer']);
    }

    private function sendMessengerReply(string $recipientId, string $text): void
    {
        $pageToken = config('services.messenger.page_access_token');

        if (! $pageToken) {
            return;
        }

        try {
            Http::connectTimeout(3)->timeout(5)->post('https://graph.facebook.com/v19.0/me/messages', [
                'recipient' => ['id' => $recipientId],
                'message' => ['text' => $text],
                'access_token' => $pageToken,
            ]);
        } catch (Throwable) {
            // The reply is already stored in the shared inbox; delivery can be retried later.
        }
    }
}
