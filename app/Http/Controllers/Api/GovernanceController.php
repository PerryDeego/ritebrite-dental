<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Role;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken;

class GovernanceController extends Controller
{
    private const PERMISSIONS = ['patients', 'appointments', 'billing', 'notifications', 'reports', 'inbox'];

    public function auditLogs(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'action' => ['sometimes', 'string', 'max:100'],
            'entity' => ['sometimes', 'string', 'max:60'],
            'date_from' => ['sometimes', 'date'],
            'date_to' => ['sometimes', 'date', 'after_or_equal:date_from'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $query = AuditLog::with('user:id,name,username');

        if (! empty($validated['action'])) {
            $query->where('action', 'like', "%{$validated['action']}%");
        }

        if (! empty($validated['entity'])) {
            $query->where('target_entity', $validated['entity']);
        }

        if (! empty($validated['date_from'])) {
            $query->where('created_at', '>=', Carbon::parse($validated['date_from'])->startOfDay());
        }

        if (! empty($validated['date_to'])) {
            $query->where('created_at', '<=', Carbon::parse($validated['date_to'])->endOfDay());
        }

        return response()->json(
            $query->orderByDesc('created_at')
                ->paginate(min(max((int) ($validated['per_page'] ?? 20), 1), 100))
        );
    }

    /**
     * Active Sanctum bearer sessions for staff accounts.
     */
    public function sessions(Request $request): JsonResponse
    {
        $query = PersonalAccessToken::query()
            ->where('tokenable_type', User::class);

        if (! $request->user()->hasRole('admin_hr')) {
            $query->where('tokenable_id', $request->user()->id);
        } else {
            $query->with('tokenable:id,name,username');
        }

        $currentToken = $request->user()->currentAccessToken();
        $currentId = $currentToken instanceof PersonalAccessToken ? $currentToken->id : null;

        return response()->json(
            $query->orderByDesc('last_used_at')
                ->get()
                ->map(fn (PersonalAccessToken $token): array => [
                    'id' => $token->id,
                    'name' => $token->name,
                    'user' => $token->tokenable?->name ?? $request->user()->name,
                    'username' => $token->tokenable?->username ?? $request->user()->username,
                    'abilities' => $token->abilities,
                    'last_used_at' => $token->last_used_at?->toDateTimeString(),
                    'created_at' => $token->created_at?->toDateTimeString(),
                    'expires_at' => $token->expires_at?->toDateTimeString(),
                    'is_current' => $token->id === $currentId,
                ])
        );
    }

    public function revokeSession(Request $request, PersonalAccessToken $personalAccessToken): JsonResponse
    {
        abort_unless($personalAccessToken->tokenable_type === User::class, 404);

        $isOwner = (int) $personalAccessToken->tokenable_id === $request->user()->id;
        $isAdmin = $request->user()->hasRole('admin_hr');

        abort_unless($isOwner || $isAdmin, 403, 'You cannot revoke another user\'s session.');

        $target = $personalAccessToken->tokenable;
        $personalAccessToken->delete();

        DB::table('audit_logs')->insert([
            'user_id' => $request->user()->id,
            'action' => 'TOKEN_REVOKED',
            'target_entity' => 'personal_access_tokens',
            'target_id' => (string) $personalAccessToken->id,
            'ip_address' => $request->ip(),
            'metadata' => json_encode([
                'token_name' => $personalAccessToken->name,
                'account' => $target?->username,
            ]),
            'created_at' => now(),
        ]);

        return response()->json(['message' => 'Session revoked.']);
    }

    /**
     * Role/permission matrix for governance review.
     */
    public function roleMatrix(): JsonResponse
    {
        $permissions = self::PERMISSIONS;

        $roles = Role::withCount('users')->orderByDesc('is_system')->orderBy('name')->get()
            ->map(function (Role $role) use ($permissions): array {
                $enabled = $role->permissions ?? [];

                return [
                    'id' => $role->id,
                    'name' => $role->name,
                    'slug' => $role->slug,
                    'is_system' => (bool) $role->is_system,
                    'is_clinical' => (bool) $role->is_clinical,
                    'users_count' => $role->users_count,
                    'permissions' => $enabled,
                    'matrix' => collect($permissions)->mapWithKeys(fn (string $permission): array => [
                        $permission => in_array('*', $enabled, true) || in_array($permission, $enabled, true),
                    ]),
                ];
            });

        return response()->json([
            'permissions' => $permissions,
            'roles' => $roles,
        ]);
    }
}
