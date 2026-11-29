<?php

namespace App\Http\Controllers\Api;

use App\Enums\Specialisation;
use App\Http\Controllers\Controller;
use App\Models\DentalService;
use App\Models\HrSystemConfig;
use App\Models\StaffMember;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rules\Enum;

class HrAdminController extends Controller
{
    public function getConfig(): JsonResponse
    {
        return response()->json([
            'config' => HrSystemConfig::firstOrFail(),
            'services' => DentalService::orderBy('service_code')->get(),
        ]);
    }

    public function updateConfig(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'insurance_pct' => ['required', 'numeric', 'min:0', 'max:100'],
            'patient_copay_pct' => ['required', 'numeric', 'min:0', 'max:100'],
            'card_max_limit' => ['required', 'numeric', 'min:0'],
            'usd_to_jmd_rate' => ['required', 'numeric', 'min:1'],
            'reminder_lead_hrs' => ['required', 'integer', 'min:1', 'max:168'],
            'recall_inactive_days' => ['required', 'integer', 'min:30', 'max:730'],
        ]);

        $config = HrSystemConfig::firstOrFail();
        $config->update($validated);

        return response()->json([
            'message' => 'HR system configuration updated.',
            'config' => $config->fresh(),
        ]);
    }

    public function listStaff(): JsonResponse
    {
        return response()->json(
            StaffMember::with('user:id,username,role,is_locked,failed_attempts')
                ->orderBy('emp_seq')
                ->get()
        );
    }

    public function createStaff(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['required', 'string', 'max:60'],
            'last_name' => ['required', 'string', 'max:60'],
            'contact_number' => ['required', 'string', 'max:25'],
            'specialisation' => ['required', new Enum(Specialisation::class)],
            'username' => ['required', 'string', 'max:60', 'unique:users,username'],
            'password' => ['required', 'string', 'min:8'],
            'role' => ['required', 'string', 'exists:roles,slug'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $staff = DB::transaction(function () use ($validated) {
            $user = User::create([
                'username' => $validated['username'],
                'name' => "{$validated['first_name']} {$validated['last_name']}",
                'email' => "{$validated['username']}@ritebritedental.com",
                'password' => $validated['password'], // Auto-hashed by User cast
                'role' => $validated['role'],
            ]);

            return StaffMember::create([
                'user_id' => $user->id,
                'first_name' => $validated['first_name'],
                'last_name' => $validated['last_name'],
                'contact_number' => $validated['contact_number'],
                'specialisation' => $validated['specialisation'],
                'is_active' => $validated['is_active'] ?? true,
            ]);
        });

        return response()->json([
            'message' => "Staff member onboarded with ID {$staff->emp_number}.",
            'staff' => $staff->load('user'),
        ], 201);
    }

    public function updateStaff(Request $request, StaffMember $staff): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['required', 'string', 'max:60'],
            'last_name' => ['required', 'string', 'max:60'],
            'contact_number' => ['required', 'string', 'max:25'],
            'specialisation' => ['required', new Enum(Specialisation::class)],
            'is_active' => ['boolean'],
            'role' => ['sometimes', 'string', 'exists:roles,slug'],
            'password' => ['nullable', 'string', 'min:8'],
        ]);

        DB::transaction(function () use ($staff, $validated) {
            $staff->update([
                'first_name' => $validated['first_name'],
                'last_name' => $validated['last_name'],
                'contact_number' => $validated['contact_number'],
                'specialisation' => $validated['specialisation'],
                'is_active' => $validated['is_active'] ?? $staff->is_active,
            ]);

            if ($staff->user) {
                $userData = [
                    'name' => "{$validated['first_name']} {$validated['last_name']}",
                    'role' => $validated['role'] ?? $staff->user->role,
                ];

                if (! empty($validated['password'])) {
                    $userData['password'] = $validated['password'];
                }

                $staff->user->update($userData);
            }
        });

        return response()->json([
            'message' => "Staff member {$staff->emp_number} updated.",
            'staff' => $staff->fresh()->load('user'),
        ]);
    }

    public function destroyStaff(Request $request, StaffMember $staff): JsonResponse
    {
        if ($staff->user_id === $request->user()?->id) {
            return response()->json(['message' => 'You cannot remove your own staff profile.'], 422);
        }

        if ($staff->appointments()->exists() || Transaction::where('staff_emp_number', $staff->emp_number)->exists()) {
            return response()->json([
                'message' => 'Cannot remove staff linked to appointments or receipts. Deactivate the account instead.',
            ], 422);
        }

        DB::transaction(function () use ($staff) {
            $user = $staff->user;
            $staff->delete();
            $user?->delete();
        });

        return response()->json(['message' => "Staff member {$staff->emp_number} removed."]);
    }

    public function unlockUser(User $user): JsonResponse
    {
        $user->resetLoginAttempts();

        return response()->json([
            'message' => "Account '{$user->username}' has been unlocked.",
        ]);
    }

    public function updateService(Request $request, DentalService $service): JsonResponse
    {
        $validated = $request->validate([
            'base_cost' => ['required', 'numeric', 'min:0'],
            'currency' => ['required', 'in:JMD,USD'],
            'is_active' => ['boolean'],
        ]);

        $service->update($validated);

        return response()->json([
            'message' => "Service {$service->service_code} updated.",
            'service' => $service->fresh(),
        ]);
    }
}
