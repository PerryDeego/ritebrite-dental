<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\Patient;
use App\Models\SavedReportView;
use App\Models\Transaction;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AnalyticsController extends Controller
{
    public function report(Request $request): JsonResponse
    {
        $this->authorizeReports($request);

        return response()->json($this->buildReport($request));
    }

    /**
     * @return array<string, mixed>
     */
    private function buildReport(Request $request): array
    {
        $validated = $request->validate([
            'report' => ['required', Rule::in(['appointments', 'income', 'treatments'])],
            'date_from' => ['sometimes', 'date'],
            'date_to' => ['sometimes', 'date', 'after_or_equal:date_from'],
            'doctor' => ['sometimes', 'nullable', 'string', 'exists:staff_members,emp_number'],
        ]);

        $dateFrom = isset($validated['date_from'])
            ? Carbon::parse($validated['date_from'])->startOfDay()
            : now()->subDays(29)->startOfDay();
        $dateTo = isset($validated['date_to'])
            ? Carbon::parse($validated['date_to'])->endOfDay()
            : now()->endOfDay();

        $user = $request->user();

        if ($user->isClinicalRole()) {
            $doctor = $user->staffMember?->emp_number;
            abort_if(! $doctor, 403, 'A linked practitioner profile is required to view reports.');
        } else {
            $doctor = $validated['doctor'] ?? null;
        }

        return match ($validated['report']) {
            'appointments' => $this->appointmentReport($dateFrom, $dateTo, $doctor),
            'income' => $this->incomeReport($dateFrom, $dateTo, $doctor),
            'treatments' => $this->treatmentReport($dateFrom, $dateTo, $doctor),
        };
    }

    /**
     * @return array<string, mixed>
     */
    private function appointmentReport(Carbon $dateFrom, Carbon $dateTo, ?string $doctor): array
    {
        $query = Appointment::with(['patient', 'doctor', 'service'])
            ->whereBetween('scheduled_at', [$dateFrom, $dateTo]);

        if ($doctor) {
            $query->where('staff_emp_number', $doctor);
        }

        $appointments = $query->orderBy('scheduled_at')->get();
        $rows = $appointments->map(fn (Appointment $appointment): array => [
            'id' => $appointment->id,
            'date' => $appointment->scheduled_at->toDateTimeString(),
            'patient_reg_number' => $appointment->patient_reg_number,
            'patient_name' => $appointment->patient?->full_name,
            'doctor' => $appointment->doctor?->full_name,
            'service' => $appointment->service?->service_name,
            'status' => $appointment->status->value,
        ]);

        return [
            'report' => 'appointments',
            'range' => ['date_from' => $dateFrom->toDateString(), 'date_to' => $dateTo->toDateString()],
            'summary' => [
                'total' => $appointments->count(),
                'completed' => $appointments->where('status', AppointmentStatus::Completed)->count(),
                'missed' => $appointments->where('status', AppointmentStatus::Missed)->count(),
                'cancelled' => $appointments->where('status', AppointmentStatus::Cancelled)->count(),
            ],
            'rows' => $rows,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function incomeReport(Carbon $dateFrom, Carbon $dateTo, ?string $doctor): array
    {
        $query = Transaction::with(['patient', 'doctor', 'service'])
            ->whereBetween('created_at', [$dateFrom, $dateTo]);

        if ($doctor) {
            $query->where('staff_emp_number', $doctor);
        }

        $transactions = $query->orderByDesc('created_at')->get();
        $rows = $transactions->map(fn (Transaction $transaction): array => [
            'id' => $transaction->receipt_number,
            'receipt_number' => $transaction->receipt_number,
            'date' => $transaction->created_at->toDateTimeString(),
            'patient_name' => $transaction->patient?->full_name,
            'doctor' => $transaction->doctor?->full_name,
            'service' => $transaction->service?->service_name,
            'amount_charged' => (float) $transaction->amount_charged,
            'insurance_covered' => (float) $transaction->insurance_covered,
            'patient_paid' => (float) $transaction->patient_paid,
            'balance_remaining' => (float) $transaction->balance_remaining,
        ]);

        return [
            'report' => 'income',
            'range' => ['date_from' => $dateFrom->toDateString(), 'date_to' => $dateTo->toDateString()],
            'summary' => [
                'total_charged' => round((float) $rows->sum('amount_charged'), 2),
                'total_collected' => round((float) $rows->sum('patient_paid'), 2),
                'insurance_covered' => round((float) $rows->sum('insurance_covered'), 2),
                'outstanding' => round((float) $rows->sum('balance_remaining'), 2),
            ],
            'rows' => $rows,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function treatmentReport(Carbon $dateFrom, Carbon $dateTo, ?string $doctor): array
    {
        $query = Appointment::with('service')
            ->whereBetween('scheduled_at', [$dateFrom, $dateTo]);

        if ($doctor) {
            $query->where('staff_emp_number', $doctor);
        }

        $rows = $query->selectRaw('service_code, COUNT(*) as visit_count')
            ->groupBy('service_code')
            ->orderByDesc('visit_count')
            ->get()
            ->map(fn (Appointment $appointment): array => [
                'service_code' => $appointment->service_code,
                'service' => $appointment->service?->service_name ?? $appointment->service_code,
                'visits' => (int) $appointment->visit_count,
            ]);

        return [
            'report' => 'treatments',
            'range' => ['date_from' => $dateFrom->toDateString(), 'date_to' => $dateTo->toDateString()],
            'summary' => [
                'distinct_treatments' => $rows->count(),
                'total_visits' => (int) $rows->sum('visits'),
            ],
            'rows' => $rows,
        ];
    }

    public function drilldown(Request $request): JsonResponse
    {
        $this->authorizeReports($request);

        $validated = $request->validate([
            'type' => ['required', Rule::in(['appointment', 'transaction', 'patient'])],
            'id' => ['required'],
        ]);

        $user = $request->user();
        $clinicalEmpNumber = null;

        if ($user->isClinicalRole()) {
            $clinicalEmpNumber = $user->staffMember?->emp_number;
            abort_if(! $clinicalEmpNumber, 403, 'A linked practitioner profile is required to view records.');
        }

        return response()->json(match ($validated['type']) {
            'appointment' => Appointment::with(['patient', 'doctor', 'service', 'transaction'])
                ->when($clinicalEmpNumber, fn ($query) => $query->where('staff_emp_number', $clinicalEmpNumber))
                ->findOrFail($validated['id']),
            'transaction' => Transaction::with(['patient', 'doctor', 'service'])
                ->when($clinicalEmpNumber, fn ($query) => $query->where('staff_emp_number', $clinicalEmpNumber))
                ->findOrFail($validated['id']),
            'patient' => Patient::with([
                'appointments.service',
                'transactions.service',
                'treatmentPlans.items',
                'signedDocuments',
            ])
                ->when($clinicalEmpNumber, function ($query) use ($clinicalEmpNumber): void {
                    $query->where(function ($inner) use ($clinicalEmpNumber): void {
                        $inner->whereHas('appointments', fn ($appointments) => $appointments->where('staff_emp_number', $clinicalEmpNumber))
                            ->orWhereHas('transactions', fn ($transactions) => $transactions->where('staff_emp_number', $clinicalEmpNumber));
                    });
                })
                ->findOrFail($validated['id']),
        });
    }

    public function savedViews(Request $request): JsonResponse
    {
        $this->authorizeReports($request);

        return response()->json(
            SavedReportView::where('user_id', auth()->id())
                ->orderBy('name')
                ->get()
        );
    }

    public function storeSavedView(Request $request): JsonResponse
    {
        $this->authorizeReports($request);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'report_type' => ['required', Rule::in(['appointments', 'income', 'treatments'])],
            'filters' => ['nullable', 'array'],
        ]);

        $view = SavedReportView::updateOrCreate(
            [
                'user_id' => $request->user()->id,
                'name' => $validated['name'],
                'report_type' => $validated['report_type'],
            ],
            ['filters' => $validated['filters'] ?? []]
        );

        return response()->json([
            'message' => 'Report view saved.',
            'view' => $view,
        ], 201);
    }

    public function destroySavedView(Request $request, SavedReportView $savedReportView): JsonResponse
    {
        $this->authorizeReports($request);

        abort_unless($savedReportView->user_id === auth()->id(), 403, 'You cannot delete another user\'s saved view.');

        $savedReportView->delete();

        return response()->json(['message' => 'Saved view deleted.']);
    }

    private function authorizeReports(Request $request): void
    {
        $permissions = $request->user()->roleModel?->permissions ?? [];

        if (! in_array('*', $permissions, true) && ! in_array('reports', $permissions, true)) {
            abort(403, 'You do not have permission to view analytics reports.');
        }
    }

    public function export(Request $request): StreamedResponse
    {
        $this->authorizeReports($request);

        $report = $this->buildReport($request);
        $rows = $report['rows'] ?? [];
        $headers = $rows->isNotEmpty() ? array_keys($rows->first()) : ['no_data'];

        return response()->streamDownload(function () use ($headers, $rows): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, $headers);

            foreach ($rows as $row) {
                fputcsv($handle, array_map(
                    fn ($value) => is_array($value) ? json_encode($value) : (string) $value,
                    $row
                ));
            }

            fclose($handle);
        }, "ritebrite-{$report['report']}-".now()->toDateString().'.csv', [
            'Content-Type' => 'text/csv',
        ]);
    }
}
