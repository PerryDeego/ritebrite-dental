<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ClinicalNote;
use App\Models\Patient;
use App\Models\ToothRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ClinicalChartController extends Controller
{
    /**
     * Universal adult tooth statuses shared with the odontogram UI.
     *
     * @var array<string, string>
     */
    private const TOOTH_STATUSES = [
        'healthy' => 'Healthy',
        'caries' => 'Cavity / Caries',
        'filled' => 'Composite / Filling',
        'root_canal' => 'Root Canal',
        'crown' => 'Crown',
        'implant' => 'Dental Implant',
        'braces_bracket' => 'Braces / Ortho',
        'extracted' => 'Extracted / Missing',
    ];

    public function show(Request $request, string $regNumber): JsonResponse
    {
        $patient = $this->resolvePatient($request, $regNumber);

        return response()->json([
            'patient' => $patient,
            'teeth' => $patient->toothRecords()->get()->keyBy('tooth_number'),
            'notes' => $patient->clinicalNotes()
                ->with(['service', 'doctor'])
                ->latest()
                ->get(),
        ]);
    }

    public function upsertTooth(Request $request, string $regNumber): JsonResponse
    {
        $patient = $this->resolvePatient($request, $regNumber);
        $this->authorizeChartWrite($request);

        $validated = $request->validate([
            'tooth_number' => ['required', 'integer', 'min:1', 'max:32'],
            'status' => ['sometimes', 'required', Rule::in(array_keys(self::TOOTH_STATUSES))],
            'surface' => ['nullable', 'string', 'max:20'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $tooth = ToothRecord::updateOrCreate(
            [
                'patient_reg_number' => $patient->reg_number,
                'tooth_number' => $validated['tooth_number'],
            ],
            [
                'status' => $validated['status'] ?? 'healthy',
                'surface' => $validated['surface'] ?? null,
                'notes' => $validated['notes'] ?? null,
                'updated_by_emp' => $request->user()->staffMember?->emp_number,
            ]
        );

        return response()->json([
            'message' => "Tooth #{$tooth->tooth_number} record saved.",
            'tooth' => $tooth,
        ]);
    }

    public function storeNote(Request $request, string $regNumber): JsonResponse
    {
        $patient = $this->resolvePatient($request, $regNumber);
        $this->authorizeChartWrite($request);

        $validated = $request->validate([
            'service_code' => ['nullable', 'string', 'exists:dental_services,service_code'],
            'subjective' => ['required', 'string'],
            'objective' => ['required', 'string'],
            'assessment' => ['required', 'string'],
            'plan' => ['required', 'string'],
        ]);

        $staffMember = $request->user()->staffMember;

        if (! $staffMember) {
            return response()->json([
                'message' => 'Your account is not linked to a staff record. Clinical notes require a practitioner.',
            ], 422);
        }

        $note = ClinicalNote::create([
            'patient_reg_number' => $patient->reg_number,
            'staff_emp_number' => $staffMember->emp_number,
            'service_code' => $validated['service_code'] ?? null,
            'subjective' => $validated['subjective'],
            'objective' => $validated['objective'],
            'assessment' => $validated['assessment'],
            'plan' => $validated['plan'],
        ])->load(['service', 'doctor']);

        return response()->json([
            'message' => 'Clinical note recorded successfully.',
            'note' => $note,
        ], 201);
    }

    /**
     * Doctors may only open charts for patients assigned to them.
     */
    private function resolvePatient(Request $request, string $regNumber): Patient
    {
        $user = $request->user();
        $query = Patient::where('reg_number', strtoupper(trim($regNumber)));

        if ($user->isClinicalRole() && $user->staffMember) {
            $empNumber = $user->staffMember->emp_number;

            $query->whereHas('appointments', function ($appointmentQuery) use ($empNumber) {
                $appointmentQuery->where('staff_emp_number', $empNumber);
            });
        }

        return $query->firstOrFail();
    }

    private function authorizeChartWrite(Request $request): void
    {
        $permissions = $request->user()->roleModel?->permissions ?? [];

        if (! in_array('*', $permissions, true) && ! in_array('patients', $permissions, true)) {
            abort(403, 'You do not have permission to update clinical charts.');
        }
    }
}
