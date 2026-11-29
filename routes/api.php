<?php

use App\Http\Controllers\Api\AnalyticsController;
use App\Http\Controllers\Api\AppointmentController;
use App\Http\Controllers\Api\AppointmentLinkController;
use App\Http\Controllers\Api\AssistantController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BillingIntelligenceController;
use App\Http\Controllers\Api\ChairsideController;
use App\Http\Controllers\Api\ClinicalChartController;
use App\Http\Controllers\Api\GovernanceController;
use App\Http\Controllers\Api\HrAdminController;
use App\Http\Controllers\Api\InboxController;
use App\Http\Controllers\Api\InboxOperationsController;
use App\Http\Controllers\Api\MessengerController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PatientController;
use App\Http\Controllers\Api\PatientJourneyController;
use App\Http\Controllers\Api\PatientPortalController;
use App\Http\Controllers\Api\PublicBookingController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\RoleAndUserController;
use App\Http\Controllers\Api\SchedulingOperationsController;
use App\Http\Controllers\Api\TransactionController;
use App\Models\DentalService;
use App\Models\HrSystemConfig;
use App\Models\StaffMember;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Public Auth Endpoint
    Route::post('/auth/login', [AuthController::class, 'login']);

    // Patient-Facing Online Booking (Public)
    Route::prefix('public/booking')->group(function () {
        Route::get('/options', [PublicBookingController::class, 'options']);
        Route::get('/availability', [PublicBookingController::class, 'availability']);
        Route::post('/confirm', [PublicBookingController::class, 'book']);
    });

    // Website assistant, shared inbox intake and single-use appointment links
    Route::post('/assistant/chat', [AssistantController::class, 'chat'])
        ->middleware('throttle:assistant-chat');
    Route::get('/messenger/webhook', [MessengerController::class, 'verify']);
    Route::post('/messenger/webhook', [MessengerController::class, 'webhook']);
    Route::prefix('appointment-links')->middleware('throttle:60,1')->group(function () {
        Route::get('/{token}', [AppointmentLinkController::class, 'show']);
        Route::post('/{token}/confirm', [AppointmentLinkController::class, 'confirm']);
        Route::post('/{token}/reschedule', [AppointmentLinkController::class, 'reschedule']);
    });

    // Patient Self-Service Accounts (Public activation & scoped login)
    Route::post('/patient/activate', [PatientPortalController::class, 'activate'])
        ->middleware('throttle:patient-activation');
    Route::post('/patient/login', [PatientPortalController::class, 'login'])
        ->middleware('throttle:patient-login');

    // Staff Portal Routes (Accepts both Session Cookie & Bearer Token)
    Route::middleware(['auth:sanctum', 'staff'])->group(function () {
        // Session & Profile
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::put('/auth/profile', [AuthController::class, 'updateProfile']);
        Route::get('/dashboard/summary', [ReportController::class, 'dashboardSummary']);

        // Shared Reference Lists & Clinic Information
        Route::get('/catalog/services', fn () => DentalService::where('is_active', true)->orderBy('service_code')->get());
        Route::get('/catalog/doctors', fn () => StaffMember::where('is_active', true)
            ->whereIn('specialisation', ['Dentist', 'Dental Surgeon', 'Orthodontist'])
            ->get());

        Route::get('/clinic-information', function () {
            return response()->json([
                'config' => HrSystemConfig::first(),
                'services' => DentalService::where('is_active', true)
                    ->orderBy('service_code')
                    ->get(),
                'doctors' => StaffMember::where('is_active', true)
                    ->whereIn('specialisation', ['Dentist', 'Dental Surgeon', 'Orthodontist'])
                    ->get(['emp_number', 'first_name', 'last_name', 'specialisation', 'contact_number']),
            ]);
        });

        // AI assistant, shared inbox and AI Scribe (single-clinic scoped)
        Route::post('/assistant/staff-ask', [AssistantController::class, 'staffAsk']);
        Route::post('/assistant/scribe', [AssistantController::class, 'scribe']);
        Route::get('/assistant/scribe/drafts', [AssistantController::class, 'scribeDrafts']);
        Route::get('/inbox/conversations', [InboxController::class, 'conversations']);
        Route::get('/inbox/conversations/{conversation}', [InboxController::class, 'show']);
        Route::post('/inbox/conversations/{conversation}/reply', [InboxController::class, 'reply']);
        Route::patch('/inbox/conversations/{conversation}/assign', [InboxController::class, 'assign']);
        Route::patch('/inbox/conversations/{conversation}/close', [InboxController::class, 'close']);
        Route::get('/inbox/leads', [InboxController::class, 'leads']);
        Route::patch('/inbox/leads/{lead}', [InboxController::class, 'updateLead']);
        Route::get('/inbox/canned-replies', [InboxOperationsController::class, 'cannedReplies']);
        Route::post('/inbox/canned-replies', [InboxOperationsController::class, 'storeCannedReply']);
        Route::put('/inbox/canned-replies/{cannedReply}', [InboxOperationsController::class, 'updateCannedReply']);
        Route::delete('/inbox/canned-replies/{cannedReply}', [InboxOperationsController::class, 'destroyCannedReply']);
        Route::patch('/inbox/conversations/{conversation}/triage', [InboxOperationsController::class, 'triage']);
        Route::post('/inbox/conversations/{conversation}/auto-triage', [InboxOperationsController::class, 'autoTriage']);
        Route::get('/inbox/sla-board', [InboxOperationsController::class, 'slaBoard']);

        // Patient Management & 32-Tooth Odontogram / SOAP Notes
        Route::apiResource('patients', PatientController::class);
        Route::post('/patients/{patient}/reset-password', [PatientController::class, 'resetPassword'])
            ->middleware('role:admin_hr');
        Route::middleware('role:admin_hr,front_desk')->group(function () {
            Route::post('/patients/{patient}/documents', [PatientController::class, 'storeDocument']);
            Route::delete('/patients/{patient}/documents/{document}', [PatientController::class, 'destroyDocument']);
            Route::post('/patients/{patient}/signatures', [PatientController::class, 'storeSignedDocument']);
            Route::post('/patients/{patient}/installment-plans', [PatientController::class, 'storeInstallmentPlan']);
            Route::patch('/patients/{patient}/installments/{installment}', [PatientController::class, 'markInstallmentPaid']);
            Route::get('/patients/{patient}/treatment-plans', [PatientJourneyController::class, 'staffPlans']);
            Route::post('/patients/{patient}/treatment-plans', [PatientJourneyController::class, 'storePlan']);
            Route::get('/patients/{patient}/post-op-instructions', [PatientJourneyController::class, 'staffInstructions']);
            Route::post('/patients/{patient}/post-op-instructions', [PatientJourneyController::class, 'storeInstruction']);
        });
        Route::patch('/treatment-plans/{plan}/send', [PatientJourneyController::class, 'sendPlan'])
            ->middleware('role:admin_hr,front_desk');
        Route::get('/patients/{regNumber}/chart', [ClinicalChartController::class, 'show']);
        Route::put('/patients/{regNumber}/chart/tooth', [ClinicalChartController::class, 'upsertTooth']);
        Route::post('/patients/{regNumber}/chart/notes', [ClinicalChartController::class, 'storeNote']);

        // Chairside workflow, SOAP templates and lab cases
        Route::get('/chairside/today', [ChairsideController::class, 'today']);
        Route::get('/chairside/soap-templates', [ChairsideController::class, 'soapTemplates']);
        Route::post('/chairside/soap-templates', [ChairsideController::class, 'storeSoapTemplate']);
        Route::put('/chairside/soap-templates/{soapTemplate}', [ChairsideController::class, 'updateSoapTemplate']);
        Route::delete('/chairside/soap-templates/{soapTemplate}', [ChairsideController::class, 'destroySoapTemplate']);
        Route::get('/chairside/lab-cases', [ChairsideController::class, 'labCases']);
        Route::post('/chairside/lab-cases', [ChairsideController::class, 'storeLabCase']);
        Route::patch('/chairside/lab-cases/{labCase}', [ChairsideController::class, 'updateLabCase']);
        Route::delete('/chairside/lab-cases/{labCase}', [ChairsideController::class, 'destroyLabCase']);
        Route::post('/chairside/scribe-drafts/{scribeDraft}/promote', [ChairsideController::class, 'promoteDraft']);

        // Read-Only Clinical Views (All authenticated roles; internally scoped for doctors)
        Route::get('/appointments', [AppointmentController::class, 'index']);
        Route::get('/appointments/{appointment}', [AppointmentController::class, 'show']);
        Route::get('/scheduling/calendar', [SchedulingOperationsController::class, 'calendar']);
        Route::post('/scheduling/check-conflict', [SchedulingOperationsController::class, 'checkConflict']);
        Route::get('/scheduling/waitlist', [SchedulingOperationsController::class, 'waitlist']);
        Route::post('/scheduling/waitlist', [SchedulingOperationsController::class, 'storeWaitlist']);
        Route::patch('/scheduling/waitlist/{waitlist}', [SchedulingOperationsController::class, 'updateWaitlist']);
        Route::delete('/scheduling/waitlist/{waitlist}', [SchedulingOperationsController::class, 'destroyWaitlist']);
        Route::post('/scheduling/waitlist/{waitlist}/offer', [SchedulingOperationsController::class, 'offerWaitlist']);
        Route::get('/transactions/{transaction}/receipt', [TransactionController::class, 'showReceipt']);
        Route::get('/reports/doctor-income', [ReportController::class, 'doctorIncome']);
        Route::get('/reports/doctor-roster', [ReportController::class, 'doctorRoster']);
        Route::get('/analytics/report', [AnalyticsController::class, 'report']);
        Route::get('/analytics/drilldown', [AnalyticsController::class, 'drilldown']);
        Route::get('/analytics/export', [AnalyticsController::class, 'export']);
        Route::get('/analytics/saved-views', [AnalyticsController::class, 'savedViews']);
        Route::post('/analytics/saved-views', [AnalyticsController::class, 'storeSavedView']);
        Route::delete('/analytics/saved-views/{savedReportView}', [AnalyticsController::class, 'destroySavedView']);
        Route::get('/governance/sessions', [GovernanceController::class, 'sessions']);
        Route::delete('/governance/sessions/{personalAccessToken}', [GovernanceController::class, 'revokeSession']);

        // Front Desk, Admin/HR & Custom Roles with Matching Module Permissions
        Route::middleware('role:admin_hr,front_desk')->group(function () {
            // Appointments & 48-Hr Reminders
            Route::post('/appointments/reminders/dispatch', [AppointmentController::class, 'dispatchReminders']);
            Route::post('/appointments', [AppointmentController::class, 'store']);
            Route::put('/appointments/{appointment}', [AppointmentController::class, 'update']);
            Route::delete('/appointments/{appointment}', [AppointmentController::class, 'destroy']);
            Route::patch('/appointments/{appointment}/reschedule', [AppointmentController::class, 'reschedule']);
            Route::patch('/appointments/{appointment}/cancel', [AppointmentController::class, 'cancel']);
            Route::patch('/appointments/{appointment}/check-in', [SchedulingOperationsController::class, 'checkIn']);
            Route::post('/appointments/{appointment}/response-link', [AppointmentController::class, 'responseLink']);

            // POS Billing & Consultation Receipts
            Route::get('/transactions', [TransactionController::class, 'index']);
            Route::post('/transactions/preview', [TransactionController::class, 'previewSplit']);
            Route::post('/transactions/checkout', [TransactionController::class, 'checkout']);
            Route::get('/billing/aging', [BillingIntelligenceController::class, 'aging']);
            Route::post('/billing/estimates/simulate', [BillingIntelligenceController::class, 'simulateEstimate']);
            Route::get('/billing/estimates', [BillingIntelligenceController::class, 'estimates']);
            Route::post('/billing/estimates', [BillingIntelligenceController::class, 'storeEstimate']);
            Route::delete('/billing/estimates/{feeEstimate}', [BillingIntelligenceController::class, 'destroyEstimate']);
            Route::get('/billing/reminders', [BillingIntelligenceController::class, 'reminders']);
            Route::post('/billing/reminders/dispatch', [BillingIntelligenceController::class, 'dispatchReminders']);

            // Clinic-Wide Financial & Notification Reports
            Route::get('/reports/clinic-income', [ReportController::class, 'clinicIncome']);
            Route::get('/reports/patient-notifications', [ReportController::class, 'patientNotifications']);

            // Patient Notice Log CRUD
            Route::apiResource('notifications', NotificationController::class);
        });

        // HR, System Config, Users & Custom Roles (Admin / HR)
        Route::middleware('role:admin_hr')->prefix('hr')->group(function () {
            Route::get('/config', [HrAdminController::class, 'getConfig']);
            Route::put('/config', [HrAdminController::class, 'updateConfig']);
            Route::put('/services/{service}', [HrAdminController::class, 'updateService']);

            // Staff CRUD & 3-Strike Lockout Recovery
            Route::get('/staff', [HrAdminController::class, 'listStaff']);
            Route::post('/staff', [HrAdminController::class, 'createStaff']);
            Route::put('/staff/{staff}', [HrAdminController::class, 'updateStaff']);
            Route::delete('/staff/{staff}', [HrAdminController::class, 'destroyStaff']);
            Route::post('/users/{user}/unlock', [HrAdminController::class, 'unlockUser']);

            // Users & Custom Roles CRUD
            Route::get('/roles', [RoleAndUserController::class, 'listRoles']);
            Route::post('/roles', [RoleAndUserController::class, 'storeRole']);
            Route::put('/roles/{role}', [RoleAndUserController::class, 'updateRole']);
            Route::delete('/roles/{role}', [RoleAndUserController::class, 'destroyRole']);

            Route::get('/users', [RoleAndUserController::class, 'listUsers']);
            Route::post('/users', [RoleAndUserController::class, 'storeUser']);
            Route::put('/users/{user}', [RoleAndUserController::class, 'updateUser']);
            Route::delete('/users/{user}', [RoleAndUserController::class, 'destroyUser']);

            Route::get('/audit-logs', [GovernanceController::class, 'auditLogs']);
            Route::get('/role-matrix', [GovernanceController::class, 'roleMatrix']);
        });
    });

    // Patient Self-Service (Bearer tokens carrying the patient:self-service ability only)
    Route::middleware(['auth:sanctum', 'patient', 'patient-token:restore'])->prefix('patient')->group(function () {
        Route::get('/me', [PatientPortalController::class, 'me']);
        Route::get('/assistant/conversation', [AssistantController::class, 'patientConversation']);
        Route::post('/assistant/chat', [AssistantController::class, 'patientChat'])
            ->middleware('throttle:patient-assistant');
        Route::post('/logout', [PatientPortalController::class, 'logout']);
        Route::get('/dashboard', [PatientPortalController::class, 'dashboard']);
        Route::get('/appointments', [PatientPortalController::class, 'appointments']);
        Route::post('/appointments', [PatientPortalController::class, 'bookAppointment']);
        Route::post('/appointments/{appointment}/confirm', [PatientPortalController::class, 'confirmAppointment']);
        Route::patch('/appointments/{appointment}/reschedule', [PatientPortalController::class, 'rescheduleAppointment']);
        Route::post('/appointments/{appointment}/response-link', [PatientPortalController::class, 'appointmentResponseLink']);
        Route::get('/documents', [PatientPortalController::class, 'documents']);
        Route::get('/documents/{document}/download', [PatientPortalController::class, 'downloadDocument']);
        Route::get('/intake-forms', [PatientPortalController::class, 'intakeForms']);
        Route::post('/intake-forms', [PatientPortalController::class, 'storeIntakeForm']);
        Route::get('/signed-documents', [PatientPortalController::class, 'signedDocuments']);
        Route::post('/signed-documents/{document}/sign', [PatientPortalController::class, 'signDocument']);
        Route::get('/installments', [PatientPortalController::class, 'installments']);
        Route::get('/transactions', [PatientPortalController::class, 'transactions']);
        Route::get('/receipts/{receiptNumber}', [PatientPortalController::class, 'receipt']);
        Route::get('/records', [PatientPortalController::class, 'records']);
        Route::get('/care-plan', [PatientJourneyController::class, 'carePlan']);
        Route::get('/treatment-plans', [PatientJourneyController::class, 'patientPlans']);
        Route::post('/treatment-plans/simulate', [PatientJourneyController::class, 'simulatePayment']);
        Route::post('/treatment-plans/{plan}/respond', [PatientJourneyController::class, 'respondPlan']);
        Route::get('/post-op-instructions', [PatientJourneyController::class, 'patientInstructions']);
        Route::patch('/post-op-instructions/{instruction}/acknowledge', [PatientJourneyController::class, 'acknowledgeInstruction']);
        Route::put('/profile', [PatientPortalController::class, 'updateProfile']);
        Route::put('/password', [PatientPortalController::class, 'changePassword']);
    });
});
