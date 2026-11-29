<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WebLoginTest extends TestCase
{
    use RefreshDatabase;

    public function test_spa_shell_is_served_for_portal_routes(): void
    {
        foreach (['/', '/login', '/booking', '/patient/login', '/patient/portal', '/dashboard', '/patients', '/patients/PT-10000/chart', '/clinic-information', '/hr-admin'] as $path) {
            $response = $this->get($path);

            $response->assertOk();
            $response->assertSee('RiteBrite Dental Studio | Practice Portal');
            $response->assertSee('<div id="root"></div>', false);
        }
    }

    public function test_api_login_issues_bearer_token_and_resets_failed_attempts(): void
    {
        $user = $this->createStaffUser([
            'failed_attempts' => 2,
        ]);

        $response = $this->postJson('/api/v1/auth/login', [
            'username' => 'admin',
            'password' => 'Admin@RiteBrite2026',
        ]);

        $response->assertOk();
        $response->assertJsonStructure([
            'token',
            'user' => ['id', 'username', 'name', 'role', 'permissions'],
        ]);
        $response->assertJson([
            'user' => [
                'username' => 'admin',
                'role' => UserRole::AdminHr->value,
                'role_label' => 'System Admin / HR',
            ],
        ]);
        $this->assertNotEmpty($response->json('token'));
        $this->assertGuest();
        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'failed_attempts' => 0,
            'is_locked' => false,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $user->id,
            'action' => 'LOGIN_SUCCESS',
        ]);
        $this->assertDatabaseHas('personal_access_tokens', [
            'tokenable_id' => $user->id,
            'name' => 'ritebrite-web-session',
        ]);
    }

    public function test_api_login_rejects_invalid_password_with_remaining_attempts(): void
    {
        $user = $this->createStaffUser();

        $response = $this->postJson('/api/v1/auth/login', [
            'username' => 'admin',
            'password' => 'wrong-password',
        ]);

        $response->assertStatus(401);
        $response->assertJson([
            'message' => 'Invalid credentials. 2 attempt(s) remaining before lockout.',
            'attempts_remaining' => 2,
        ]);
        $this->assertGuest();
        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'failed_attempts' => 1,
            'is_locked' => false,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $user->id,
            'action' => 'LOGIN_FAILED',
        ]);
    }

    public function test_api_login_locks_account_after_three_failures(): void
    {
        $user = $this->createStaffUser();

        for ($attempt = 1; $attempt <= 3; $attempt++) {
            $this->postJson('/api/v1/auth/login', [
                'username' => 'admin',
                'password' => 'wrong-password',
            ])->assertStatus($attempt === 3 ? 423 : 401);
        }

        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'failed_attempts' => 3,
            'is_locked' => true,
        ]);

        $response = $this->postJson('/api/v1/auth/login', [
            'username' => 'admin',
            'password' => 'Admin@RiteBrite2026',
        ]);

        $response->assertStatus(423);
        $response->assertJsonPath('is_locked', true);
        $this->assertGuest();
    }

    public function test_issued_token_authenticates_api_requests_and_logout_revokes_it(): void
    {
        $user = $this->createStaffUser();

        $login = $this->postJson('/api/v1/auth/login', [
            'username' => 'admin',
            'password' => 'Admin@RiteBrite2026',
        ]);
        $login->assertOk();

        $this->withToken($login->json('token'));

        $this->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('username', 'admin');

        $this->postJson('/api/v1/auth/logout')->assertOk();

        $this->assertDatabaseMissing('personal_access_tokens', [
            'tokenable_id' => $user->id,
        ]);
    }

    public function test_logout_clears_web_session_and_bearer_token(): void
    {
        $user = $this->createStaffUser();
        $token = $user->createToken('ritebrite-web-session')->plainTextToken;

        $this->withHeaders(['Origin' => 'http://localhost'])
            ->actingAs($user, 'web')
            ->withToken($token)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $this->assertGuest('web');
        $this->assertDatabaseMissing('personal_access_tokens', [
            'tokenable_id' => $user->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $user->id,
            'action' => 'LOGOUT',
        ]);

        $this->app->make('auth')->forgetGuards();

        $this->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_protected_api_routes_reject_guests(): void
    {
        $this->getJson('/api/v1/auth/me')->assertStatus(401);
        $this->getJson('/api/v1/patients')->assertStatus(401);
        $this->getJson('/api/v1/hr/config')->assertStatus(401);
    }

    public function test_legacy_session_login_still_authenticates_and_signs_out(): void
    {
        $user = $this->createStaffUser();

        $this->post(route('login.store'), [
            'username' => 'admin',
            'password' => 'Admin@RiteBrite2026',
        ])->assertRedirect(route('dashboard'));

        $this->assertAuthenticatedAs($user);

        $this->post(route('logout'))->assertRedirect(route('login'));

        $this->assertGuest();
    }

    private function createStaffUser(array $attributes = []): User
    {
        return User::factory()->create(array_merge([
            'username' => 'admin',
            'name' => 'Marcia Campbell',
            'role' => UserRole::AdminHr->value,
            'password' => 'Admin@RiteBrite2026',
        ], $attributes));
    }
}
