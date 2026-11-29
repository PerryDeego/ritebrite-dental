<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\ClinicalNote;
use App\Models\LabCase;
use App\Models\ScribeDraft;
use App\Models\SoapTemplate;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ChairsideController extends Controller
{
    /**
     * Today's chairside timeline with safety flags and lab status.
     */
    public function today(Request $request): JsonResponse
    {
        $query = Appointment::with([
            'patient',
            'service',
            'doctor',
            'patient.labCases' => fn ($query) => $query->whereNotIn('status', ['completed']),
        ])
            ->whereDate('scheduled_at', now()->toDateString())
            ->orderBy('scheduled_at');

        if ($request->user()->isClinicalRole() && $request->user()->staffMember) {
            $query->where('staff_emp_number', $request->user()->staffMember->emp_number);
        }

        $appointments = $query->get();

        return response()->json([
            'date' => now()->toDateString(),
            'patients' => $appointments->map(function (Appointment $appointment): array {
                $patient = $appointment->patient;

                return [
                    'appointment' => $appointment,
                    'alerts' => array_values(array_filter([
                        $patient?->allergies ? 'Allergies: '.$patient->allergies : null,
                        $patient && (float) $patient->outstanding_balance > 0 ? 'Outstanding balance' : null,
                        $appointment->status === AppointmentStatus::Scheduled && ! $appointment->confirmed_at
                            ? 'Arrival not confirmed'
                            : null,
                    ])),
                    'checked_in' => (bool) $appointment->checked_in_at,
                    'lab_cases' => $patient?->labCases ?? collect(),
                ];
            }),
        ]);
    }

    public function soapTemplates(): JsonResponse
    {
        return response()->json(
            SoapTemplate::query()->orderBy('name')->get()
        );
    }

    public function storeSoapTemplate(Request $request): JsonResponse
    {
        $this->authorizeChairside($request);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'specialisation' => ['nullable', 'string', 'max:60'],
            'subjective' => ['required', 'string'],
            'objective' => ['required', 'string'],
            'assessment' => ['required', 'string'],
            'plan' => ['required', 'string'],
            'is_active' => ['boolean'],
        ]);

        $template = SoapTemplate::create($validated + [
            'created_by' => $request->user()->username,
        ]);

        return response()->json([
            'message' => 'SOAP template created.',
            'template' => $template,
        ], 201);
    }

    public function updateSoapTemplate(Request $request, SoapTemplate $soapTemplate): JsonResponse
    {
        $this->authorizeChairside($request);

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'specialisation' => ['sometimes', 'nullable', 'string', 'max:60'],
            'subjective' => ['sometimes', 'string'],
            'objective' => ['sometimes', 'string'],
            'assessment' => ['sometimes', 'string'],
            'plan' => ['sometimes', 'string'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $soapTemplate->update($validated);

        return response()->json([
            'message' => 'SOAP template updated.',
            'template' => $soapTemplate,
        ]);
    }

    public function destroySoapTemplate(Request $request, SoapTemplate $soapTemplate): JsonResponse
    {
        $this->authorizeChairside($request);
        $soapTemplate->delete();

        return response()->json(['message' => 'SOAP template deleted.']);
    }

    public function labCases(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['sometimes', Rule::in(['pending', 'in_lab', 'ready', 'completed'])],
            'patient' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);

        $query = LabCase::with(['patient', 'appointment.service']);

        if (! empty($validated['status'])) {
            $query->where('status', $validated['status']);
        }

        if (! empty($validated['patient'])) {
            $search = $validated['patient'];
            $query->where(function ($inner) use ($search): void {
                $inner->where('case_number', 'like', "%{$search}%")
                    ->orWhereHas('patient', function ($patientQuery) use ($search): void {
                        $patientQuery->where('first_name', 'like', "%{$search}%")
                            ->orWhere('last_name', 'like', "%{$search}%")
                            ->orWhere('reg_number', 'like', "%{$search}%");
                    });
            });
        }

        return response()->json(
            $query->orderBy('due_date')->orderByDesc('id')->get()
        );
    }

    public function storeLabCase(Request $request): JsonResponse
    {
        $this->authorizeChairside($request);

        $validated = $request->validate([
            'patient_reg_number' => ['required', 'string', 'exists:patients,reg_number'],
            'appointment_id' => ['nullable', 'integer', 'exists:appointments,id'],
            'lab_name' => ['required', 'string', 'max:120'],
            'case_type' => ['required', 'string', 'max:80'],
            'status' => ['sometimes', Rule::in(['pending', 'in_lab', 'ready', 'completed'])],
            'due_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string'],
        ]);

        $labCase = LabCase::create($validated + [
            'case_number' => $this->nextCaseNumber(),
        ]);

        return response()->json([
            'message' => 'Lab case created.',
            'lab_case' => $labCase->load(['patient', 'appointment']),
        ], 201);
    }

    public function updateLabCase(Request $request, LabCase $labCase): JsonResponse
    {
        $this->authorizeChairside($request);

        $validated = $request->validate([
            'lab_name' => ['sometimes', 'string', 'max:120'],
            'case_type' => ['sometimes', 'string', 'max:80'],
            'status' => ['sometimes', Rule::in(['pending', 'in_lab', 'ready', 'completed'])],
            'due_date' => ['sometimes', 'nullable', 'date'],
            'notes' => ['sometimes', 'nullable', 'string'],
        ]);

        $labCase->update($validated);

        return response()->json([
            'message' => 'Lab case updated.',
            'lab_case' => $labCase->load(['patient', 'appointment']),
        ]);
    }

    public function destroyLabCase(Request $request, LabCase $labCase): JsonResponse
    {
        $this->authorizeChairside($request);
        $labCase->delete();

        return response()->json(['message' => 'Lab case deleted.']);
    }

    /**
     * Promote a reviewed scribe draft into a real clinical note.
     */
    public function promoteDraft(Request $request, ScribeDraft $scribeDraft): JsonResponse
    {
        $this->authorizeChairside($request);

        abort_if(! $scribeDraft->staff_emp_number, 422, 'The draft is not linked to a practitioner.');

        $note = DB::transaction(function () use ($scribeDraft): ClinicalNote {
            $created = ClinicalNote::create([
                'patient_reg_number' => $scribeDraft->patient_reg_number,
                'staff_emp_number' => $scribeDraft->staff_emp_number,
                'service_code' => $scribeDraft->appointment?->service_code,
                'subjective' => $scribeDraft->subjective,
                'objective' => $scribeDraft->objective,
                'assessment' => $scribeDraft->assessment,
                'plan' => $scribeDraft->plan,
            ]);

            $scribeDraft->update(['status' => 'reviewed']);

            return $created;
        });

        return response()->json([
            'message' => 'Reviewed draft promoted to a clinical note.',
            'note' => $note->load(['service', 'doctor']),
        ], 201);
    }

    private function authorizeChairside(Request $request): void
    {
        $permissions = $request->user()->roleModel?->permissions ?? [];

        if (! in_array('*', $permissions, true)
            && ! in_array('patients', $permissions, true)
            && ! $request->user()->isClinicalRole()) {
            abort(403, 'You do not have permission to manage chairside workflows.');
        }
    }

    private function nextCaseNumber(): string
    {
        $sequence = (int) LabCase::max('id') + 1;

        do {
            $candidate = 'LAB-'.str_pad((string) $sequence, 5, '0', STR_PAD_LEFT).'-'.Str::upper(Str::random(4));
        } while (LabCase::where('case_number', $candidate)->exists());

        return $candidate;
    }
}
