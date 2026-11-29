<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\Patient;
use App\Models\PatientDocument;
use App\Models\PatientIntakeForm;
use App\Models\SignedDocument;
use App\Models\Transaction;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PatientPortalController extends Controller
{
    private const PORTAL_TOKEN_NAME = 'ritebrite-patient-portal';

    private const SELF_SERVICE_ABILITY = 'patient:self-service';

    /**
     * Activate a patient record for email/password self-service.
     */
    public function activate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'reg_number' => ['required', 'string', 'max:12'],
            'email' => ['required', 'email', 'max:120'],
            'date_of_birth' => ['required', 'date'],
            'phone_number' => ['required', 'string', 'max:25'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $validated['email'] = Str::lower(Str::trim($validated['email']));

        $patient = Patient::where('reg_number', Str::upper(Str::trim($validated['reg_number'])))->first();

        if (! $this->matchesActivationIdentity($patient, $validated)) {
            return response()->json([
                'message' => 'Those details do not match a patient record. Check your registration number, email, date of birth and phone number.',
            ], 422);
        }

        if ($patient->password !== null) {
            return response()->json([
                'message' => 'This patient account is already active. Sign in instead.',
            ], 422);
        }

        $patient->password = $validated['password'];
        $patient->save();

        return response()->json([
            'message' => 'Your patient account is ready.',
            'token' => $this->issueToken($patient),
            'patient' => $this->formatPatient($patient),
        ], 201);
    }

    /**
     * Issue a self-service token after verifying the patient's email and password.
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $patient = Patient::where('email', Str::lower(Str::trim($credentials['email'])))
            ->whereNotNull('password')
            ->orderBy('reg_number')
            ->first();

        if (! $patient || ! Hash::check($credentials['password'], $patient->password)) {
            return response()->json([
                'message' => 'Invalid email or password.',
            ], 401);
        }

        return response()->json([
            'token' => $this->issueToken($patient),
            'patient' => $this->formatPatient($patient),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        return response()->json($this->formatPatient($patient));
    }

    public function logout(Request $request): JsonResponse
    {
        $patient = $request->user();
        $accessToken = $patient?->currentAccessToken();

        if ($accessToken instanceof PersonalAccessToken) {
            $accessToken->delete();
        }

        $bearerToken = $request->bearerToken();

        if ($bearerToken && $patient instanceof Patient) {
            $bearerAccessToken = PersonalAccessToken::findToken($bearerToken);

            if (
                $bearerAccessToken
                && $bearerAccessToken->tokenable_type === Patient::class
                && (string) $bearerAccessToken->tokenable_id === (string) $patient->getKey()
            ) {
                $bearerAccessToken->delete();
            }
        }

        return response()->json(['message' => 'Successfully signed out.']);
    }

    /**
     * One payload for the patient home screen: balances, upcoming visits and recent activity.
     */
    public function dashboard(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $upcomingAppointments = $patient->appointments()
            ->with(['doctor', 'service'])
            ->where('scheduled_at', '>=', now())
            ->whereNotIn('status', [AppointmentStatus::Cancelled->value])
            ->orderBy('scheduled_at')
            ->limit(5)
            ->get();

        $recentAppointments = $patient->appointments()
            ->with(['doctor', 'service'])
            ->where('scheduled_at', '<', now())
            ->orderByDesc('scheduled_at')
            ->limit(5)
            ->get();

        $recentTransactions = $patient->transactions()
            ->with(['doctor', 'service'])
            ->latest()
            ->limit(5)
            ->get();

        return response()->json([
            'patient' => $this->formatPatient($patient),
            'upcoming_appointments' => $upcomingAppointments,
            'recent_appointments' => $recentAppointments,
            'recent_transactions' => $recentTransactions,
            'record_summary' => [
                'tooth_records' => $patient->toothRecords()->count(),
                'clinical_notes' => $patient->clinicalNotes()->count(),
                'latest_note' => $patient->clinicalNotes()
                    ->with(['service', 'doctor'])
                    ->latest()
                    ->first(),
            ],
        ]);
    }

    public function appointments(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        return response()->json(
            $patient->appointments()
                ->with(['doctor', 'service'])
                ->orderByDesc('scheduled_at')
                ->get()
        );
    }

    /**
     * Book an appointment for the authenticated patient using the shared booking rules.
     */
    public function bookAppointment(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $validated = $request->validate([
            'service_code' => ['required', 'string', Rule::exists('dental_services', 'service_code')->where('is_active', true)],
            'staff_emp_number' => ['required', 'string', Rule::exists('staff_members', 'emp_number')->where('is_active', true)],
            'scheduled_at' => ['required', 'date', 'after:now'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $appointment = Appointment::bookSlot([
                'patient_reg_number' => $patient->reg_number,
                'staff_emp_number' => $validated['staff_emp_number'],
                'service_code' => $validated['service_code'],
                'scheduled_at' => $validated['scheduled_at'],
                'notes' => trim('[Patient Portal] '.($validated['notes'] ?? '')),
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json([
            'message' => 'Your appointment at RiteBrite Dental Studio is confirmed!',
            'appointment' => $appointment,
        ], 201);
    }

    public function confirmAppointment(Request $request, Appointment $appointment): JsonResponse
    {
        $appointment = $this->resolvePatientAppointment($request, $appointment);

        if ($appointment->status !== AppointmentStatus::Scheduled) {
            return response()->json(['message' => 'This appointment can no longer be confirmed.'], 422);
        }

        return response()->json([
            'message' => 'Your appointment is confirmed.',
            'appointment' => $appointment->markConfirmed(),
        ]);
    }

    public function rescheduleAppointment(Request $request, Appointment $appointment): JsonResponse
    {
        $validated = $request->validate([
            'scheduled_at' => ['required', 'date', 'after:now'],
        ]);

        $appointment = $this->resolvePatientAppointment($request, $appointment);

        if ($appointment->status !== AppointmentStatus::Scheduled) {
            return response()->json(['message' => 'This appointment can no longer be rescheduled.'], 422);
        }

        try {
            $appointment->reschedule($validated['scheduled_at']);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json([
            'message' => 'Your appointment has been rescheduled and confirmed.',
            'appointment' => $appointment->markConfirmed(),
        ]);
    }

    public function appointmentResponseLink(Request $request, Appointment $appointment): JsonResponse
    {
        $appointment = $this->resolvePatientAppointment($request, $appointment);
        $token = $appointment->issueResponseToken();

        return response()->json([
            'message' => 'Appointment confirmation link created.',
            'url' => url('/appointment/respond?token='.$token),
            'expires_at' => now()->addDays(7)->toDateTimeString(),
        ], 201);
    }

    public function documents(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        return response()->json(
            $patient->documents()->latest()->get()
        );
    }

    public function downloadDocument(Request $request, PatientDocument $document): StreamedResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $document = $patient->documents()->whereKey($document->id)->firstOrFail();

        abort_unless(Storage::exists($document->file_path), 404, 'This document is no longer available.');

        return Storage::download($document->file_path, $document->original_name, [
            'Content-Type' => $document->mime_type ?? 'application/octet-stream',
        ]);
    }

    public function intakeForms(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $forms = $patient->intakeForms()->with('appointment')->get()->keyBy('appointment_id');
        $upcoming = $patient->appointments()
            ->with(['doctor', 'service'])
            ->where('scheduled_at', '>=', now())
            ->whereNotIn('status', [AppointmentStatus::Cancelled->value])
            ->orderBy('scheduled_at')
            ->get()
            ->map(fn (Appointment $appointment): array => [
                'appointment' => $appointment,
                'form' => $forms->get($appointment->id),
            ]);

        return response()->json([
            'upcoming_appointments' => $upcoming,
            'forms' => $forms->values(),
        ]);
    }

    public function storeIntakeForm(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'appointment_id' => ['required', 'integer', 'exists:appointments,id'],
            'medical_conditions' => ['nullable', 'string', 'max:2000'],
            'current_medications' => ['nullable', 'string', 'max:2000'],
            'allergies' => ['nullable', 'string', 'max:1000'],
            'smoking_status' => ['nullable', 'string', 'max:30'],
            'pregnancy_status' => ['nullable', 'string', 'max:30'],
            'additional_notes' => ['nullable', 'string', 'max:2000'],
            'signed_name' => ['required', 'string', 'max:100'],
        ]);

        $appointment = $this->resolvePatientAppointment($request, Appointment::findOrFail($validated['appointment_id']));
        unset($validated['appointment_id']);

        $form = PatientIntakeForm::updateOrCreate(
            [
                'patient_reg_number' => $appointment->patient_reg_number,
                'appointment_id' => $appointment->id,
            ],
            [
                ...$validated,
                'signed_at' => now(),
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]
        );

        return response()->json([
            'message' => 'Your intake form was submitted.',
            'form' => $form,
        ], 201);
    }

    public function signedDocuments(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        return response()->json(
            $patient->signedDocuments()->with('appointment')->latest()->get()
        );
    }

    public function signDocument(Request $request, SignedDocument $document): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $validated = $request->validate([
            'signed_name' => ['required', 'string', 'max:100'],
        ]);

        $document = $patient->signedDocuments()->whereKey($document->id)->firstOrFail();

        if ($document->status === 'signed') {
            return response()->json(['message' => 'This document has already been signed.'], 422);
        }

        $document->update([
            'status' => 'signed',
            'signed_name' => $validated['signed_name'],
            'signed_at' => now(),
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'message' => 'Document signed successfully.',
            'document' => $document->fresh('appointment'),
        ]);
    }

    public function installments(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $plans = $patient->installmentPlans()
            ->with(['items' => fn ($query) => $query->orderBy('due_date')])
            ->latest()
            ->get();

        return response()->json([
            'plans' => $plans,
            'total_balance' => (float) $plans->sum('balance_remaining'),
            'outstanding_invoices' => $patient->transactions()
                ->with(['doctor', 'service'])
                ->where('balance_remaining', '>', 0)
                ->latest()
                ->get(),
        ]);
    }

    public function transactions(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        return response()->json(
            $patient->transactions()
                ->with(['doctor', 'service'])
                ->latest()
                ->get()
        );
    }

    public function receipt(Request $request, string $receiptNumber): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $transaction = $patient->transactions()
            ->with(['patient', 'doctor', 'service'])
            ->where('receipt_number', $receiptNumber)
            ->firstOrFail();

        return response()->json($this->formatReceipt($transaction));
    }

    /**
     * Read-only record check with the same shape as the clinical chart API.
     */
    public function records(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        return response()->json([
            'patient' => $this->formatPatient($patient),
            'teeth' => $patient->toothRecords()->get()->keyBy('tooth_number'),
            'notes' => $patient->clinicalNotes()
                ->with(['service', 'doctor'])
                ->latest()
                ->get(),
            'appointments' => $patient->appointments()
                ->with(['doctor', 'service'])
                ->orderByDesc('scheduled_at')
                ->get(),
        ]);
    }

    /**
     * Patients may correct their own contact details but not clinical or balance fields.
     */
    public function updateProfile(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $validated = $request->validate([
            'email' => ['required', 'email', 'max:120', Rule::unique('patients', 'email')->ignore($patient->getKey(), 'reg_number')],
            'phone_number' => ['required', 'string', 'max:25'],
            'address' => ['required', 'string', 'max:255'],
            'city' => ['nullable', 'string', 'max:60'],
            'state' => ['nullable', 'string', 'max:60'],
            'zip_code' => ['nullable', 'string', 'max:20'],
            'allergies' => ['nullable', 'string', 'max:255'],
        ]);

        $validated['email'] = Str::lower(Str::trim($validated['email']));

        $patient->fill($validated)->save();

        return response()->json([
            'message' => 'Your contact details were updated.',
            'patient' => $this->formatPatient($patient->refresh()),
        ]);
    }

    public function changePassword(Request $request): JsonResponse
    {
        /** @var Patient $patient */
        $patient = $request->user();

        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'new_password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        if (! Hash::check($validated['current_password'], $patient->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Your current password is incorrect.'],
            ]);
        }

        $patient->password = $validated['new_password'];
        $patient->save();

        $currentTokenId = $patient->currentAccessToken()?->id;

        $patient->tokens()
            ->when($currentTokenId, fn ($query) => $query->whereKeyNot($currentTokenId))
            ->delete();

        return response()->json(['message' => 'Your password was changed successfully.']);
    }

    private function resolvePatientAppointment(Request $request, Appointment $appointment): Appointment
    {
        /** @var Patient $patient */
        $patient = $request->user();

        return $patient->appointments()->whereKey($appointment->id)->firstOrFail();
    }

    /**
     * @param  array<string, string>  $validated
     */
    private function matchesActivationIdentity(?Patient $patient, array $validated): bool
    {
        if (! $patient) {
            return false;
        }

        return strcasecmp((string) $patient->email, $validated['email']) === 0
            && $patient->date_of_birth?->toDateString() === Carbon::parse($validated['date_of_birth'])->toDateString()
            && $this->normalizePhone($patient->phone_number) === $this->normalizePhone($validated['phone_number']);
    }

    private function normalizePhone(string $phone): string
    {
        return preg_replace('/\D+/', '', $phone) ?? '';
    }

    private function issueToken(Patient $patient): string
    {
        return $patient->createToken(
            self::PORTAL_TOKEN_NAME,
            [self::SELF_SERVICE_ABILITY],
            now()->addDays(30)
        )->plainTextToken;
    }

    /**
     * @return array<string, mixed>
     */
    private function formatPatient(Patient $patient): array
    {
        return [
            'reg_number' => $patient->reg_number,
            'full_name' => $patient->full_name,
            'first_name' => $patient->first_name,
            'last_name' => $patient->last_name,
            'email' => $patient->email,
            'phone_number' => $patient->phone_number,
            'date_of_birth' => $patient->date_of_birth?->toDateString(),
            'address' => $patient->address,
            'city' => $patient->city,
            'state' => $patient->state,
            'zip_code' => $patient->zip_code,
            'allergies' => $patient->allergies,
            'card_balance' => (float) $patient->card_balance,
            'outstanding_balance' => (float) $patient->outstanding_balance,
            'last_appt_date' => $patient->last_appt_date?->toDateString(),
            'next_appt_date' => $patient->next_appt_date?->toDateString(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formatReceipt(Transaction $transaction): array
    {
        return [
            'clinic_name' => 'RiteBrite Dental Studio',
            'tagline' => 'Care done right. Smiles made bright.',
            'receipt_number' => $transaction->receipt_number,
            'issued_at' => $transaction->created_at->format('Y-m-d h:i A'),
            'patient_reg_number' => $transaction->patient->reg_number,
            'patient_name' => $transaction->patient->full_name,
            'doctor_name' => $transaction->doctor->full_name,
            'doctor_specialisation' => $transaction->doctor->specialisation->value,
            'type_of_appointment' => $transaction->service->service_name,
            'amount_charged' => (float) $transaction->amount_charged,
            'insurance_covered' => (float) $transaction->insurance_covered,
            'amount_paid' => (float) $transaction->patient_paid,
            'balance' => (float) $transaction->balance_remaining,
            'remaining_card_limit' => (float) $transaction->patient->card_balance,
            'next_appointment_date' => $transaction->patient->next_appt_date?->toDateString(),
        ];
    }
}
