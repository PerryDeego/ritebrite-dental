<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class ProfileController extends Controller
{
    public function update(Request $request): JsonResponse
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

        // Handle Avatar Removal
        if ($request->boolean('remove_avatar') && $user->avatar_path) {
            Storage::disk('public')->delete($user->avatar_path);
            $user->avatar_path = null;
        }

        // Handle New Photo Upload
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

        return response()->json([
            'message' => 'Profile and photo updated successfully.',
            'user' => [
                'id' => $user->id,
                'username' => $user->username,
                'name' => $user->name,
                'email' => $user->email,
                'avatar_url' => $user->avatar_url,
                'role' => (string) $user->role,
                'role_label' => $user->roleEnum()?->label() ?? $user->roleModel?->name ?? (string) $user->role,
                'is_clinical' => $user->isClinicalRole(),
                'permissions' => $user->roleModel?->permissions ?? [],
                'emp_number' => $user->staffMember?->emp_number,
                'staff' => $user->staffMember?->fresh(),
            ],
        ]);
    }
}
