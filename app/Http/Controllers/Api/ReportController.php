<?php

namespace App\Http\Controllers\Api;

use App\Enums\AppointmentStatus;
use App\Enums\Specialisation;
use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\HrSystemConfig;
use App\Models\Patient;
use App\Models\StaffMember;
use App\Models\Transaction;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    /**
     * Report 1: Clinic-Wide Income Report
     */
    public function clinicIncome(): JsonResponse
    {
        $summary = Transaction::selectRaw('
            COUNT(DISTINCT patient_reg_number) as total_patients,
            COALESCE(SUM(amount_charged), 0) as total_fees_charged,
            COALESCE(SUM(patient_paid), 0) as total_fees_collected_from_patients,
            COALESCE(SUM(insurance_covered), 0) as total_fees_from_health_insurance,
            COALESCE(SUM(balance_remaining), 0) as total_unpaid_patient_balances
        ')->first();

        return response()->json([
            'number_of_patients' => (int) $summary->total_patients,
            'total_fees_charged' => (float) $summary->total_fees_charged,
            'total_fees_collected' => (float) $summary->total_fees_collected_from_patients,
            'total_fees_to_collect_from_insurance' => (float) $summary->total_fees_from_health_insurance,
            'total_unpaid_balances' => (float) $summary->total_unpaid_patient_balances,
        ]);
    }

    /**
     * Report 2: Income Report per Doctor (Scoped if logged in as a Doctor)
     */
    public function doctorIncome(Request $request): JsonResponse
    {
        $user = $request->user();
        $doctorQuery = StaffMember::whereIn('specialisation', [
            Specialisation::Dentist->value,
            Specialisation::DentalSurgeon->value,
            Specialisation::Orthodontist->value,
        ]);

        // Isolate to logged-in doctor if clinical role
        if ($user->isClinicalRole() && $user->staffMember) {
            $doctorQuery->where('emp_number', $user->staffMember->emp_number);
        } elseif ($emp = $request->query('emp_number')) {
            $doctorQuery->where('emp_number', $emp);
        }

        $doctors = $doctorQuery->with(['transactions.patient', 'transactions.service'])->get();

        $report = $doctors->map(function (StaffMember $doc) {
            $txs = $doc->transactions;

            return [
                'emp_number' => $doc->emp_number,
                'doctor_name' => $doc->full_name,
                'specialisation' => $doc->specialisation->value,
                'total_number_of_patients' => $txs->pluck('patient_reg_number')->unique()->count(),
                'total_fees_collected' => round((float) $txs->sum('patient_paid'), 2),
                'total_insurance_billed' => round((float) $txs->sum('insurance_covered'), 2),
                'consultations' => $txs->map(fn (Transaction $tx) => [
                    'receipt_number' => $tx->receipt_number,
                    'date' => $tx->created_at->toDateString(),
                    'patient_reg_number' => $tx->patient_reg_number,
                    'patient_name' => $tx->patient?->full_name,
                    'treatment' => $tx->service?->service_name,
                    'fee_charged' => (float) $tx->amount_charged,
                    'amount_paid' => (float) $tx->patient_paid,
                    'insurance_covered' => (float) $tx->insurance_covered,
                ]),
            ];
        });

        return response()->json($report);
    }

    /**
     * Report 3: Patient Notification Report (6-month recall OR outstanding balance)
     */
    public function patientNotifications(): JsonResponse
    {
        $config = HrSystemConfig::first();
        $inactiveDays = $config ? (int) $config->recall_inactive_days : 180;

        $patients = Patient::needsNotification($inactiveDays)
            ->orderByDesc('outstanding_balance')
            ->orderBy('last_appt_date')
            ->get()
            ->map(function (Patient $p) use ($inactiveDays) {
                $isOverdueVisit = is_null($p->last_appt_date)
                    || $p->last_appt_date->lte(now()->subDays($inactiveDays));

                return [
                    'account_number' => $p->reg_number,
                    'name' => $p->full_name,
                    'contact_number' => $p->phone_number,
                    'contact_address' => trim("{$p->address}, {$p->city}"),
                    'last_visit_date' => $p->last_appt_date?->toDateString() ?? 'Never Visited',
                    'amount_outstanding' => (float) $p->outstanding_balance,
                    'reason' => trim(
                        ($isOverdueVisit ? '6+ Months Inactive' : '').
                            ($isOverdueVisit && $p->outstanding_balance > 0 ? ' & ' : '').
                            ($p->outstanding_balance > 0 ? 'Outstanding Balance' : '')
                    ),
                ];
            });

        return response()->json([
            'total_flagged' => $patients->count(),
            'patients' => $patients,
        ]);
    }

    /**
     * Report 4: Doctor's Patient Roster Report
     */
    public function doctorRoster(Request $request): JsonResponse
    {
        $user = $request->user();
        $doctorQuery = StaffMember::whereIn('specialisation', [
            Specialisation::Dentist->value,
            Specialisation::DentalSurgeon->value,
            Specialisation::Orthodontist->value,
        ]);

        if ($user->isClinicalRole() && $user->staffMember) {
            $doctorQuery->where('emp_number', $user->staffMember->emp_number);
        }

        $rosters = $doctorQuery->with(['appointments.patient'])->get()->map(function (StaffMember $doc) {
            $uniquePatients = $doc->appointments
                ->pluck('patient')
                ->filter()
                ->unique('reg_number')
                ->values();

            return [
                'emp_number' => $doc->emp_number,
                'doctor_name' => $doc->full_name,
                'specialisation' => $doc->specialisation->value,
                'number_of_patients' => $uniquePatients->count(),
                'patients' => $uniquePatients->map(fn (Patient $p) => [
                    'reg_number' => $p->reg_number,
                    'full_name' => $p->full_name,
                    'phone_number' => $p->phone_number,
                    'last_treatment' => $p->last_treatment,
                    'next_appt_date' => $p->next_appt_date?->toDateString(),
                ]),
            ];
        });

        return response()->json($rosters);
    }

    public function dashboardSummary(Request $request): JsonResponse
    {
        $user = $request->user()->load('staffMember');
        $now = now();
        $today = $now->toDateString();

        if ($user->isClinicalRole() && $user->staffMember) {
            $emp = $user->staffMember->emp_number;

            $todaysAppointments = Appointment::with(['patient', 'service'])
                ->where('staff_emp_number', $emp)
                ->whereDate('scheduled_at', $today)
                ->orderBy('scheduled_at')
                ->get();

            $myPatientCount = Appointment::where('staff_emp_number', $emp)
                ->distinct('patient_reg_number')
                ->count('patient_reg_number');

            $myEarnings = Transaction::where('staff_emp_number', $emp)->sum('amount_charged');

            $weeklyVisitCounts = Appointment::forDoctor($emp)
                ->selectRaw('DATE(scheduled_at) as visit_date, COUNT(*) as visit_count')
                ->whereBetween('scheduled_at', [$now->copy()->subDays(6)->startOfDay(), $now->copy()->endOfDay()])
                ->groupByRaw('DATE(scheduled_at)')
                ->pluck('visit_count', 'visit_date');

            $weeklyVisits = collect(range(6, 0))->map(fn (int $daysAgo): array => [
                'date' => $now->copy()->subDays($daysAgo)->toDateString(),
                'visits' => (int) ($weeklyVisitCounts->get($now->copy()->subDays($daysAgo)->toDateString()) ?? 0),
            ]);

            $serviceMix = Appointment::forDoctor($emp)
                ->selectRaw('service_code, COUNT(*) as visit_count')
                ->with('service:service_code,service_name')
                ->where('scheduled_at', '>=', $now->copy()->subDays(30))
                ->groupBy('service_code')
                ->orderByDesc('visit_count')
                ->limit(5)
                ->get()
                ->map(fn (Appointment $appointment): array => [
                    'service' => $appointment->service?->service_name ?? $appointment->service_code,
                    'visits' => (int) $appointment->visit_count,
                ]);

            return response()->json([
                'mode' => 'clinical',
                'kpis' => [
                    'todays_visits' => $todaysAppointments->count(),
                    'assigned_patients' => $myPatientCount,
                    'total_procedures_billed' => (float) $myEarnings,
                    'pending_today' => $todaysAppointments->filter(
                        fn ($appt) => $appt->status === AppointmentStatus::Scheduled
                    )->count(),
                ],
                'todays_schedule' => $todaysAppointments,
                'weekly_visits' => $weeklyVisits,
                'service_mix' => $serviceMix,
            ]);
        }

        // Admin / Front Desk Operational Dashboard
        $todaysAppointments = Appointment::with(['patient', 'doctor', 'service'])
            ->whereDate('scheduled_at', $today)
            ->orderBy('scheduled_at')
            ->get();

        $inactiveDays = (int) (HrSystemConfig::value('recall_inactive_days') ?? 180);

        return response()->json([
            'mode' => 'operational',
            'kpis' => [
                'total_patients' => Patient::count(),
                'todays_visits' => $todaysAppointments->count(),
                'fees_collected' => round((float) Transaction::sum('patient_paid'), 2),
                'insurance_receivable' => round((float) Transaction::sum('insurance_covered'), 2),
                'flagged_recalls' => Patient::needsNotification($inactiveDays)->count(),
            ],
            'todays_schedule' => $todaysAppointments,
        ]);
    }
}
