<?php

namespace App\Http\Controllers\Api;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\InstallmentPlan;
use App\Models\InstallmentPlanItem;
use App\Models\Patient;
use App\Models\PatientDocument;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PatientController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Patient::query()->orderByDesc('created_at');

        // Role-based Data Isolation: Doctors see only patients assigned to their emp_number
        if ($user->isClinicalRole() && $user->staffMember) {
            $empNumber = $user->staffMember->emp_number;
            $query->whereHas('appointments', function ($q) use ($empNumber) {
                $q->where('staff_emp_number', $empNumber);
            });
        }

        if ($search = $request->query('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('reg_number', 'like', "%{$search}%")
                    ->orWhere('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('phone_number', 'like', "%{$search}%");
            });
        }

        $perPage = min(max((int) $request->query('per_page', 20), 1), 100);

        return response()->json($query->paginate($perPage));
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['required', 'string', 'max:60'],
            'last_name' => ['required', 'string', 'max:60'],
            'email' => ['nullable', 'email', 'max:120'],
            'phone_number' => ['required', 'string', 'max:25'],
            'date_of_birth' => ['required', 'date', 'before:today'],
            'gender' => ['nullable', 'string', 'max:20'],
            'address' => ['required', 'string'],
            'city' => ['nullable', 'string', 'max:60'],
            'state' => ['nullable', 'string', 'max:60'],
            'zip_code' => ['nullable', 'string', 'max:20'],
            'allergies' => ['nullable', 'string'],
            'card_balance' => ['sometimes', 'numeric', 'min:0'],
            'next_appt_date' => ['nullable', 'date'],
        ]);

        $patient = Patient::create($validated);

        return response()->json([
            'message' => "Patient registered successfully with ID {$patient->reg_number}.",
            'patient' => $patient,
        ], 201);
    }

    public function show(Patient $patient): JsonResponse
    {
        return response()->json(
            $patient->load([
                'appointments.doctor',
                'appointments.service',
                'transactions.service',
                'transactions.doctor',
                'documents',
                'signedDocuments',
                'installmentPlans.items',
            ])
        );
    }

    public function update(Request $request, Patient $patient): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['sometimes', 'string', 'max:60'],
            'last_name' => ['sometimes', 'string', 'max:60'],
            'email' => ['nullable', 'email', 'max:120'],
            'phone_number' => ['sometimes', 'string', 'max:25'],
            'date_of_birth' => ['sometimes', 'date', 'before:today'],
            'gender' => ['nullable', 'string', 'max:20'],
            'address' => ['sometimes', 'string'],
            'city' => ['nullable', 'string', 'max:60'],
            'state' => ['nullable', 'string', 'max:60'],
            'zip_code' => ['nullable', 'string', 'max:20'],
            'allergies' => ['nullable', 'string'],
            'card_balance' => ['sometimes', 'numeric', 'min:0'],
            'next_appt_date' => ['nullable', 'date'],
        ]);

        $patient->update($validated);

        return response()->json([
            'message' => 'Patient record updated.',
            'patient' => $patient->fresh(),
        ]);
    }

    public function storeDocument(Request $request, Patient $patient): JsonResponse
    {
        if (! $this->isFrontOffice($request)) {
            return response()->json(['message' => 'Only System Admin / HR or front desk can share documents.'], 403);
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:1000'],
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png,doc,docx', 'max:10240'],
        ]);

        $file = $request->file('file');
        $path = $file->store('patient-documents');

        $document = $patient->documents()->create([
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'file_path' => $path,
            'original_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getMimeType(),
            'size_bytes' => $file->getSize(),
            'uploaded_by' => $request->user()->username,
        ]);

        return response()->json([
            'message' => 'Document shared with the patient.',
            'document' => $document,
        ], 201);
    }

    public function destroyDocument(Request $request, Patient $patient, PatientDocument $document): JsonResponse
    {
        if (! $this->isFrontOffice($request)) {
            return response()->json(['message' => 'Only System Admin / HR or front desk can remove documents.'], 403);
        }

        $document = $patient->documents()->whereKey($document->id)->firstOrFail();

        if (Storage::exists($document->file_path)) {
            Storage::delete($document->file_path);
        }

        $document->delete();

        return response()->json(['message' => 'Document removed.']);
    }

    public function storeSignedDocument(Request $request, Patient $patient): JsonResponse
    {
        if (! $this->isFrontOffice($request)) {
            return response()->json(['message' => 'Only System Admin / HR or front desk can request signatures.'], 403);
        }

        $validated = $request->validate([
            'type' => ['required', 'in:consent,treatment_plan'],
            'title' => ['required', 'string', 'max:150'],
            'content' => ['required', 'string', 'max:12000'],
            'appointment_id' => ['nullable', 'integer', 'exists:appointments,id'],
        ]);

        if (isset($validated['appointment_id'])) {
            $patient->appointments()->whereKey($validated['appointment_id'])->firstOrFail();
        }

        $document = $patient->signedDocuments()->create([
            ...$validated,
            'status' => 'pending',
            'created_by' => $request->user()->username,
        ]);

        return response()->json([
            'message' => 'Document is waiting for the patient signature.',
            'document' => $document,
        ], 201);
    }

    public function storeInstallmentPlan(Request $request, Patient $patient): JsonResponse
    {
        if (! $this->isFrontOffice($request)) {
            return response()->json(['message' => 'Only System Admin / HR or front desk can create installment plans.'], 403);
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:120'],
            'total_amount' => ['required', 'numeric', 'min:0.01'],
            'down_payment' => ['nullable', 'numeric', 'min:0'],
            'frequency' => ['required', 'in:weekly,biweekly,monthly'],
            'start_date' => ['required', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'installments' => ['required', 'array', 'min:1'],
            'installments.*.due_date' => ['required', 'date'],
            'installments.*.amount' => ['required', 'numeric', 'min:0.01'],
        ]);

        $installmentTotal = (float) ($validated['down_payment'] ?? 0)
            + collect($validated['installments'])->sum(fn (array $installment): float => (float) $installment['amount']);

        if (abs($installmentTotal - (float) $validated['total_amount']) > 0.01) {
            throw ValidationException::withMessages([
                'installments' => 'Installment amounts plus the down payment must equal the total plan amount.',
            ]);
        }

        $plan = DB::transaction(function () use ($patient, $validated, $request): InstallmentPlan {
            $plan = $patient->installmentPlans()->create([
                'plan_number' => 'IP-'.now()->format('ymd').'-'.Str::upper(Str::random(4)),
                'title' => $validated['title'],
                'total_amount' => $validated['total_amount'],
                'down_payment' => $validated['down_payment'] ?? 0,
                'frequency' => $validated['frequency'],
                'start_date' => $validated['start_date'],
                'notes' => $validated['notes'] ?? null,
                'created_by' => $request->user()->username,
            ]);

            foreach ($validated['installments'] as $installment) {
                $plan->items()->create($installment);
            }

            return $plan;
        });

        return response()->json([
            'message' => 'Installment plan created.',
            'plan' => $plan->load('items'),
        ], 201);
    }

    public function markInstallmentPaid(Request $request, Patient $patient, InstallmentPlanItem $installment): JsonResponse
    {
        if (! $this->isFrontOffice($request)) {
            return response()->json(['message' => 'Only System Admin / HR or front desk can update installments.'], 403);
        }

        $installment = InstallmentPlanItem::whereHas('plan', fn ($query) => $query->where('patient_reg_number', $patient->reg_number))
            ->whereKey($installment->id)
            ->firstOrFail();

        $installment->update([
            'status' => 'paid',
            'paid_at' => now(),
        ]);

        return response()->json([
            'message' => 'Installment marked as paid.',
            'installment' => $installment->fresh(),
        ]);
    }

    /**
     * Reset a patient's portal password and revoke all existing patient sessions.
     */
    public function resetPassword(Request $request, Patient $patient): JsonResponse
    {
        if (! $request->user()->hasRole(UserRole::AdminHr)) {
            return response()->json(['message' => 'Only System Admin / HR can reset patient passwords.'], 403);
        }

        $validated = $request->validate([
            'password' => ['sometimes', 'string', 'min:8', 'confirmed'],
        ]);

        $newPassword = $validated['password'] ?? Str::password(16, true, true, false, false);

        $patient->password = $newPassword;
        $patient->save();
        $patient->tokens()->delete();

        return response()->json([
            'message' => 'Patient password reset. All existing patient sessions were signed out.',
            'temporary_password' => $newPassword,
            'patient' => [
                'reg_number' => $patient->reg_number,
                'full_name' => $patient->full_name,
                'email' => $patient->email,
            ],
        ]);
    }

    public function destroy(Request $request, Patient $patient): JsonResponse
    {
        if (! $request->user()->hasRole(UserRole::AdminHr)) {
            return response()->json(['message' => 'Only System Admin / HR can delete patient records.'], 403);
        }

        if ($patient->transactions()->exists()) {
            return response()->json([
                'message' => 'Cannot delete a patient with existing financial receipts.',
            ], 422);
        }

        $patient->delete();

        return response()->json(['message' => 'Patient record deleted.']);
    }

    private function isFrontOffice(Request $request): bool
    {
        return $request->user()->hasRole(UserRole::AdminHr, UserRole::FrontDesk);
    }
}
