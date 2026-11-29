<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\StaffMember;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class RoleAndUserController extends Controller
{
    // --- ROLES CRUD ---

    public function listRoles(): JsonResponse
    {
        return response()->json(
            Role::withCount('users')->orderByDesc('is_system')->orderBy('name')->get()
        );
    }

    public function storeRole(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'slug' => ['nullable', 'string', 'max:60', 'unique:roles,slug'],
            'is_clinical' => ['boolean'],
            'permissions' => ['required', 'array', 'min:1'],
            'permissions.*' => ['string'],
        ]);

        $slug = ! empty($validated['slug'])
            ? Str::slug($validated['slug'], '_')
            : Str::slug($validated['name'], '_');

        if (Role::where('slug', $slug)->exists()) {
            return response()->json(['message' => "Role slug '{$slug}' already exists."], 422);
        }

        $role = Role::create([
            'name' => $validated['name'],
            'slug' => $slug,
            'is_clinical' => (bool) ($validated['is_clinical'] ?? false),
            'is_system' => false,
            'permissions' => $validated['permissions'],
        ]);

        return response()->json([
            'message' => "Custom role '{$role->name}' created.",
            'role' => $role->loadCount('users'),
        ], 201);
    }

    public function updateRole(Request $request, Role $role): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'is_clinical' => ['boolean'],
            'permissions' => ['required', 'array', 'min:1'],
            'permissions.*' => ['string'],
        ]);

        $role->update([
            'name' => $validated['name'],
            'is_clinical' => $role->is_system ? $role->is_clinical : (bool) ($validated['is_clinical'] ?? false),
            'permissions' => $role->slug === 'admin_hr' ? ['*'] : $validated['permissions'],
        ]);

        return response()->json([
            'message' => "Role '{$role->name}' updated.",
            'role' => $role->fresh()->loadCount('users'),
        ]);
    }

    public function destroyRole(Role $role): JsonResponse
    {
        if ($role->is_system) {
            return response()->json(['message' => 'Core system roles cannot be deleted.'], 422);
        }

        if ($role->users()->exists()) {
            return response()->json(['message' => 'Reassign users before deleting this role.'], 422);
        }

        $role->delete();

        return response()->json(['message' => 'Custom role deleted.']);
    }

    // --- USERS CRUD ---

    public function listUsers(): JsonResponse
    {
        return response()->json(
            User::with(['staffMember', 'roleModel'])
                ->orderByDesc('created_at')
                ->get()
        );
    }

    public function storeUser(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['required', 'string', 'max:60'],
            'last_name' => ['required', 'string', 'max:60'],
            'username' => ['required', 'string', 'max:60', 'unique:users,username'],
            'email' => ['required', 'email', 'max:120', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'role' => ['required', 'string', 'exists:roles,slug'],
            'contact_number' => ['nullable', 'string', 'max:25'],
            'specialisation' => ['nullable', 'in:Dentist,Dental Surgeon,Orthodontist,Administration'],
        ]);

        $user = DB::transaction(function () use ($validated) {
            $u = User::create([
                'username' => $validated['username'],
                'name' => "{$validated['first_name']} {$validated['last_name']}",
                'email' => $validated['email'],
                'password' => $validated['password'],
                'role' => $validated['role'],
            ]);

            StaffMember::create([
                'user_id' => $u->id,
                'first_name' => $validated['first_name'],
                'last_name' => $validated['last_name'],
                'contact_number' => $validated['contact_number'] ?? '876-555-0000',
                'specialisation' => $validated['specialisation'] ?? 'Administration',
                'is_active' => true,
            ]);

            return $u;
        });

        return response()->json([
            'message' => "User '{$user->username}' created successfully.",
            'user' => $user->load(['staffMember', 'roleModel']),
        ], 201);
    }

    public function updateUser(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['required', 'string', 'max:60'],
            'last_name' => ['required', 'string', 'max:60'],
            'email' => ['required', 'email', 'max:120', Rule::unique('users')->ignore($user->id)],
            'role' => ['required', 'string', 'exists:roles,slug'],
            'contact_number' => ['nullable', 'string', 'max:25'],
            'specialisation' => ['nullable', 'in:Dentist,Dental Surgeon,Orthodontist,Administration'],
            'password' => ['nullable', 'string', 'min:8'],
            'is_locked' => ['boolean'],
        ]);

        DB::transaction(function () use ($user, $validated) {
            $user->name = "{$validated['first_name']} {$validated['last_name']}";
            $user->email = $validated['email'];
            $user->role = $validated['role'];

            if (! empty($validated['password'])) {
                $user->password = $validated['password'];
            }
            if (isset($validated['is_locked'])) {
                $user->is_locked = $validated['is_locked'];
                if (! $validated['is_locked']) {
                    $user->failed_attempts = 0;
                }
            }
            $user->save();

            if ($user->staffMember) {
                $user->staffMember->update([
                    'first_name' => $validated['first_name'],
                    'last_name' => $validated['last_name'],
                    'contact_number' => $validated['contact_number'] ?? $user->staffMember->contact_number,
                    'specialisation' => $validated['specialisation'] ?? $user->staffMember->specialisation,
                ]);
            }
        });

        return response()->json([
            'message' => "User '{$user->username}' updated.",
            'user' => $user->fresh()->load(['staffMember', 'roleModel']),
        ]);
    }

    public function destroyUser(Request $request, User $user): JsonResponse
    {
        if ($request->user()->id === $user->id) {
            return response()->json(['message' => 'You cannot delete your own active account.'], 422);
        }

        if ($user->staffMember && ($user->staffMember->transactions()->exists() || $user->staffMember->appointments()->exists())) {
            return response()->json([
                'message' => 'Cannot delete user linked to clinical appointments or receipts. Lock the account instead.',
            ], 422);
        }

        DB::transaction(function () use ($user) {
            $user->staffMember()?->delete();
            $user->delete();
        });

        return response()->json(['message' => 'User account deleted.']);
    }
}
