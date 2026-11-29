<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        $user = User::with('staffMember')
            ->where('username', $credentials['username'])
            ->first();

        if (! $user) {
            return response()->json([
                'message' => 'Invalid username or password.',
            ], 401);
        }

        if ($user->is_locked) {
            return response()->json([
                'message' => 'Account locked after 3 unsuccessful login attempts. Contact HR / System Administrator.',
                'is_locked' => true,
            ], 423);
        }

        if (! Hash::check($credentials['password'], $user->password)) {
            $user->recordFailedLogin();

            $this->logAudit($user->id, 'LOGIN_FAILED', 'users', (string) $user->id, $request->ip(), [
                'failed_attempts' => $user->failed_attempts,
                'is_locked' => $user->is_locked,
            ]);

            if ($user->is_locked) {
                return response()->json([
                    'message' => 'Maximum login attempts (3) exceeded. Your account is now locked.',
                    'is_locked' => true,
                ], 423);
            }

            $remaining = 3 - $user->failed_attempts;

            return response()->json([
                'message' => "Invalid credentials. {$remaining} attempt(s) remaining before lockout.",
                'attempts_remaining' => $remaining,
            ], 401);
        }

        $user->resetLoginAttempts();
        $token = $user->createToken('ritebrite-web-session')->plainTextToken;

        $this->logAudit($user->id, 'LOGIN_SUCCESS', 'users', (string) $user->id, $request->ip());

        return response()->json([
            'token' => $token,
            'user' => $this->formatUser($user),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load('staffMember');

        return response()->json($this->formatUser($user));
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        $this->logAudit($user->id, 'LOGOUT', 'users', (string) $user->id, $request->ip());

        $currentAccessToken = $user->currentAccessToken();

        if ($currentAccessToken instanceof PersonalAccessToken) {
            $currentAccessToken->delete();
        }

        $bearerToken = $request->bearerToken();

        if ($bearerToken) {
            $bearerAccessToken = PersonalAccessToken::findToken($bearerToken);

            if ($bearerAccessToken && (int) $bearerAccessToken->tokenable_id === $user->id) {
                $bearerAccessToken->delete();
            }
        }

        if ($request->hasSession()) {
            Auth::guard('web')->logout();

            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json(['message' => 'Successfully signed out.']);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'first_name' => ['required', 'string', 'max:60'],
            'last_name' => ['required', 'string', 'max:60'],
            'email' => ['required', 'email', 'max:120', Rule::unique('users')->ignore($user->id)],
            'contact_number' => ['nullable', 'string', 'max:25'],
            'avatar' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'remove_avatar' => ['nullable', 'boolean'],
            'current_password' => ['nullable', 'required_with:new_password', 'string'],
            'new_password' => ['nullable', 'string', 'min:8', 'confirmed'],
        ]);

        if (! empty($validated['new_password'])) {
            if (! Hash::check($validated['current_password'], $user->password)) {
                return response()->json([
                    'message' => 'Your current password is incorrect.',
                ], 422);
            }
            $user->password = $validated['new_password'];
        }

        if ($request->boolean('remove_avatar') && $user->avatar_path) {
            Storage::disk('public')->delete($user->avatar_path);
            $user->avatar_path = null;
        }

        if ($request->hasFile('avatar')) {
            if ($user->avatar_path) {
                Storage::disk('public')->delete($user->avatar_path);
            }
            $user->avatar_path = $request->file('avatar')->store('avatars', 'public');
        }

        $user->name = trim("{$validated['first_name']} {$validated['last_name']}");
        $user->email = $validated['email'];
        $user->save();

        if ($user->staffMember) {
            $user->staffMember->update([
                'first_name' => $validated['first_name'],
                'last_name' => $validated['last_name'],
                'contact_number' => $validated['contact_number'] ?? $user->staffMember->contact_number,
            ]);
        }

        $user->load('staffMember');

        return response()->json([
            'message' => 'Profile updated successfully.',
            'user' => $this->formatUser($user),
        ]);
    }

    private function formatUser(User $user): array
    {
        $role = $user->roleModel;

        return [
            'id' => $user->id,
            'username' => $user->username,
            'name' => $user->name,
            'email' => $user->email,
            'avatar_url' => $user->avatar_url,
            'role' => (string) $user->role,
            'role_label' => $user->roleEnum()?->label() ?? $role?->name ?? (string) $user->role,
            'is_clinical' => $user->isClinicalRole(),
            'permissions' => $role?->permissions ?? [],
            'emp_number' => $user->staffMember?->emp_number,
            'staff' => $user->staffMember,
        ];
    }

    private function logAudit(?int $userId, string $action, string $entity, string $targetId, ?string $ip, array $meta = []): void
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
