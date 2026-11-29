<?php

namespace Tests\Feature;

use App\Models\AssistantKnowledge;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class MessengerWebhookTest extends TestCase
{
    use RefreshDatabase;

    public function test_webhook_verification_is_disabled_until_credentials_are_configured(): void
    {
        config([
            'services.messenger.verify_token' => null,
            'services.messenger.app_secret' => null,
        ]);

        $uri = '/api/v1/messenger/webhook?hub_mode=subscribe&hub_verify_token=verify-token&hub_challenge=challenge-123';

        $this->getJson($uri)->assertForbidden();

        config([
            'services.messenger.verify_token' => 'verify-token',
            'services.messenger.app_secret' => 'app-secret',
        ]);

        $response = $this->getJson($uri)->assertOk();

        $this->assertSame('challenge-123', $response->getContent());
    }

    public function test_webhook_requires_a_valid_signature_and_stores_messages_in_the_shared_inbox(): void
    {
        config([
            'services.messenger.verify_token' => 'verify-token',
            'services.messenger.app_secret' => 'app-secret',
            'services.messenger.page_access_token' => null,
        ]);
        Http::preventStrayRequests();
        Http::fake(['graph.facebook.com/*' => Http::response([], 200)]);

        $knowledge = AssistantKnowledge::factory()->create([
            'question' => 'What are your hours?',
            'answer' => 'We are open Monday to Friday from 8:00 AM to 5:00 PM.',
            'keywords' => ['hours'],
        ]);
        $payload = $this->messengerPayload('PSID123', 'What are your hours?');

        $this->postJson('/api/v1/messenger/webhook', $payload)->assertForbidden();

        $this->postSignedWebhook($payload, 'app-secret')
            ->assertOk()
            ->assertJsonPath('status', 'EVENT_RECEIVED');

        $this->assertDatabaseHas('conversations', [
            'source' => 'messenger',
            'status' => 'open',
        ]);
        $this->assertDatabaseHas('conversation_messages', [
            'sender_type' => 'messenger',
            'body' => 'What are your hours?',
        ]);
        $this->assertDatabaseHas('conversation_messages', [
            'sender_type' => 'assistant',
            'body' => $knowledge->answer,
        ]);

        Http::assertNothingSent();
    }

    public function test_webhook_sends_a_reply_only_when_a_page_token_is_configured(): void
    {
        config([
            'services.messenger.verify_token' => 'verify-token',
            'services.messenger.app_secret' => 'app-secret',
            'services.messenger.page_access_token' => 'page-token',
        ]);
        Http::preventStrayRequests();
        Http::fake(['graph.facebook.com/*' => Http::response([], 200)]);

        $payload = $this->messengerPayload('PSID456', 'Can I book an appointment?');

        $this->postSignedWebhook($payload, 'app-secret')->assertOk();

        Http::assertSent(function (Request $request): bool {
            $data = $request->data();

            return $request->url() === 'https://graph.facebook.com/v19.0/me/messages'
                && ($data['recipient']['id'] ?? null) === 'PSID456'
                && ($data['access_token'] ?? null) === 'page-token';
        });
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function postSignedWebhook(array $payload, string $secret): TestResponse
    {
        $content = json_encode($payload, JSON_THROW_ON_ERROR);
        $signature = 'sha256='.hash_hmac('sha256', $content, $secret);

        return $this->call('POST', '/api/v1/messenger/webhook', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_HUB_SIGNATURE_256' => $signature,
        ], $content);
    }

    /**
     * @return array<string, mixed>
     */
    private function messengerPayload(string $senderId, string $text): array
    {
        return [
            'object' => 'page',
            'entry' => [
                [
                    'messaging' => [
                        [
                            'sender' => ['id' => $senderId],
                            'recipient' => ['id' => 'PAGE_ID'],
                            'message' => ['text' => $text],
                        ],
                    ],
                ],
            ],
        ];
    }
}
