<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\View\View;

class AuthController extends Controller
{
    public function showLogin(): RedirectResponse|View
    {
        if (Auth::check()) {
            return redirect()->route('dashboard');
        }

        return view('auth.login');
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        $user = User::with('staffMember')
            ->where('username', $credentials['username'])
            ->first();

        if (! $user) {
            return back()->withErrors([
                'username' => 'Invalid username or password.',
            ])->onlyInput('username');
        }

        if ($user->is_locked) {
            return back()->withErrors([
                'username' => 'Account locked after 3 unsuccessful login attempts. Contact HR / System Administrator.',
            ])->onlyInput('username');
        }

        if (! Hash::check($credentials['password'], $user->password)) {
            $user->recordFailedLogin();

            $this->logAudit($user->id, 'LOGIN_FAILED', 'users', (string) $user->id, $request->ip(), [
                'failed_attempts' => $user->failed_attempts,
                'is_locked' => $user->is_locked,
            ]);

            if ($user->is_locked) {
                return back()->withErrors([
                    'username' => 'Maximum login attempts (3) exceeded. Your account is now locked.',
                ])->onlyInput('username');
            }

            $remaining = 3 - $user->failed_attempts;

            return back()->withErrors([
                'username' => "Invalid credentials. {$remaining} attempt(s) remaining before lockout.",
            ])->onlyInput('username');
        }

        $user->resetLoginAttempts();
        Auth::login($user, $request->boolean('remember'));
        $request->session()->regenerate();

        $this->logAudit($user->id, 'LOGIN_SUCCESS', 'users', (string) $user->id, $request->ip());

        return redirect()->intended(route('dashboard'));
    }

    public function dashboard(): View
    {
        $user = Auth::user()->load('staffMember');

        return view('dashboard', ['user' => $user]);
    }

    public function logout(Request $request): RedirectResponse
    {
        $user = Auth::user();

        if ($user) {
            $this->logAudit($user->id, 'LOGOUT', 'users', (string) $user->id, $request->ip());
        }

        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login');
    }

    private function logAudit(int $userId, string $action, string $entity, string $targetId, ?string $ip, array $meta = []): void
    {
        DB::table('audit_logs')->insert([
            'user_id' => $userId,
            'action' => $action,
            'target_entity' => $entity,
            'target_id' => $targetId,
            'ip_address' => $ip,
            'metadata' => json_encode($meta),
            'created_at' => now(),
        ]);
    }
}
