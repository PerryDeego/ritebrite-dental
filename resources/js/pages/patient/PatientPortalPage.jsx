import { useEffect, useMemo, useState } from "react";
import {
    Activity,
    CalendarClock,
    CalendarDays,
    Calculator,
    Check,
    CheckCircle2,
    ClipboardCheck,
    ClipboardList,
    CreditCard,
    Download,
    FileText,
    Clock,
    Link2,
    ListChecks,
    LogOut,
    MessageSquareText,
    PenLine,
    Receipt,
    RefreshCw,
    ShieldCheck,
    Stethoscope,
    UserRound,
    Wallet,
} from "lucide-react";
import api from "../../api/patient-client";
import PatientAssistant from "../../components/PatientAssistant";
import { PrintHeader } from "../../components/ui/print-header";
import { Field, Modal, inputClass } from "../../components/ui/crud";
import { usePatientAuth } from "../../context/PatientAuthContext";
import { errorMessage, formatDate, formatMoney } from "../../utils/api";
import { notifyError, notifySuccess } from "../../utils/alerts";

const TABS = [
    { id: "overview", label: "Overview", icon: Activity },
    { id: "assistant", label: "Ask assistant", icon: MessageSquareText },
    { id: "appointments", label: "Appointments", icon: CalendarDays },
    { id: "care", label: "Care plan", icon: ListChecks },
    { id: "plans", label: "Plans & estimates", icon: Calculator },
    { id: "forms", label: "Forms & consents", icon: ClipboardCheck },
    { id: "documents", label: "Documents", icon: FileText },
    { id: "balances", label: "Balances", icon: Wallet },
    { id: "records", label: "Record check", icon: ClipboardList },
    { id: "receipts", label: "Receipts", icon: Receipt },
    { id: "profile", label: "My details", icon: UserRound },
];

const TOOTH_STATUSES = {
    healthy: { label: "Healthy", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    caries: { label: "Cavity", className: "bg-rose-50 text-rose-700 border-rose-200" },
    filled: { label: "Filling", className: "bg-sky-50 text-sky-700 border-sky-200" },
    root_canal: { label: "Root canal", className: "bg-violet-50 text-violet-700 border-violet-200" },
    crown: { label: "Crown", className: "bg-amber-50 text-amber-700 border-amber-200" },
    implant: { label: "Implant", className: "bg-indigo-50 text-indigo-700 border-indigo-200" },
    braces_bracket: { label: "Ortho", className: "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200" },
    extracted: { label: "Missing", className: "bg-slate-100 text-slate-500 border-slate-200" },
};

const statusStyles = {
    Scheduled: "bg-violet-50 text-violet-700 border-violet-200",
    Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Cancelled: "bg-rose-50 text-rose-700 border-rose-200",
    Rescheduled: "bg-amber-50 text-amber-700 border-amber-200",
};

function statusClass(status) {
    return statusStyles[status] ?? "bg-slate-100 text-slate-600 border-slate-200";
}

export default function PatientPortalPage() {
    const { patient: authPatient, logout, updatePatient } = usePatientAuth();
    const [activeTab, setActiveTab] = useState("overview");
    const [dashboard, setDashboard] = useState(null);
    const [records, setRecords] = useState(null);
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [receipt, setReceipt] = useState(null);
    const [bookingOpen, setBookingOpen] = useState(false);
    const [documents, setDocuments] = useState([]);
    const [intake, setIntake] = useState(null);
    const [signedDocuments, setSignedDocuments] = useState([]);
    const [installments, setInstallments] = useState(null);
    const [carePlan, setCarePlan] = useState(null);
    const [treatmentPlans, setTreatmentPlans] = useState([]);
    const [postOpInstructions, setPostOpInstructions] = useState([]);
    const [intakeAppointment, setIntakeAppointment] = useState(null);
    const [signingDocument, setSigningDocument] = useState(null);
    const [reschedulingAppointment, setReschedulingAppointment] = useState(null);
    const [simulationPlan, setSimulationPlan] = useState(null);

    const loadPortal = async () => {
        const [
            dashboardResponse,
            recordsResponse,
            transactionsResponse,
            documentsResponse,
            intakeResponse,
            signedResponse,
            installmentsResponse,
            carePlanResponse,
            plansResponse,
            postOpResponse,
        ] = await Promise.all([
            api.get("/patient/dashboard"),
            api.get("/patient/records"),
            api.get("/patient/transactions"),
            api.get("/patient/documents"),
            api.get("/patient/intake-forms"),
            api.get("/patient/signed-documents"),
            api.get("/patient/installments"),
            api.get("/patient/care-plan"),
            api.get("/patient/treatment-plans"),
            api.get("/patient/post-op-instructions"),
        ]);

        setDashboard(dashboardResponse.data);
        setRecords(recordsResponse.data);
        setTransactions(Array.isArray(transactionsResponse.data) ? transactionsResponse.data : []);
        setDocuments(Array.isArray(documentsResponse.data) ? documentsResponse.data : []);
        setIntake(intakeResponse.data);
        setSignedDocuments(Array.isArray(signedResponse.data) ? signedResponse.data : []);
        setInstallments(installmentsResponse.data);
        setCarePlan(carePlanResponse.data);
        setTreatmentPlans(Array.isArray(plansResponse.data) ? plansResponse.data : []);
        setPostOpInstructions(Array.isArray(postOpResponse.data) ? postOpResponse.data : []);
    };

    useEffect(() => {
        let active = true;

        const load = async () => {
            try {
                await loadPortal();
            } catch (error) {
                if (active) {
                    await notifyError(errorMessage(error, "Could not load your patient portal."));
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        };

        load();

        return () => {
            active = false;
        };
    }, []);

    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            await loadPortal();
            notifySuccess("Your latest records are up to date.");
        } catch (error) {
            await notifyError(errorMessage(error, "Could not refresh your records."));
        } finally {
            setRefreshing(false);
        }
    };

    const openReceipt = async (receiptNumber) => {
        try {
            const { data } = await api.get(`/patient/receipts/${receiptNumber}`);
            setReceipt(data);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not open that receipt."));
        }
    };

    const handleBooked = async () => {
        setBookingOpen(false);
        setActiveTab("appointments");

        try {
            await loadPortal();
        } catch (error) {
            await notifyError(errorMessage(error, "Booking confirmed, but records could not be refreshed."));
        }
    };

    const handleConfirm = async (appointment) => {
        try {
            const { data } = await api.post(`/patient/appointments/${appointment.id}/confirm`);
            await notifySuccess(data.message);
            await loadPortal();
        } catch (error) {
            await notifyError(errorMessage(error, "The appointment could not be confirmed."));
        }
    };

    const handleResponseLink = async (appointment) => {
        try {
            const { data } = await api.post(`/patient/appointments/${appointment.id}/response-link`);
            await navigator.clipboard.writeText(data.url);
            await notifySuccess("Confirmation link copied to your clipboard.");
        } catch (error) {
            await notifyError(errorMessage(error, "Could not create a confirmation link."));
        }
    };

    const handlePlanDecision = async (plan, decision, notes) => {
        try {
            const { data } = await api.post(`/patient/treatment-plans/${plan.id}/respond`, {
                decision,
                notes: notes || null,
            });
            await notifySuccess(data.message);
            await loadPortal();
        } catch (error) {
            await notifyError(errorMessage(error, "Your response could not be saved."));
        }
    };

    const handleAcknowledgeInstruction = async (instruction) => {
        try {
            const { data } = await api.patch(
                `/patient/post-op-instructions/${instruction.id}/acknowledge`
            );
            await notifySuccess(data.message);
            await loadPortal();
        } catch (error) {
            await notifyError(errorMessage(error, "The instructions could not be acknowledged."));
        }
    };

    const handlePortalChanged = async (message) => {
        notifySuccess(message);
        await loadPortal();
    };

    const patient = dashboard?.patient ?? authPatient;

    return (
        <div className="plum-glow min-h-screen bg-paper text-ink">
            <header className="bg-ink text-white">
                <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="flex items-center gap-3">
                        <span className="accent-gradient inline-flex size-11 items-center justify-center rounded-xl text-sm font-extrabold text-white">
                            RB.
                        </span>
                        <div>
                            <p className="font-display text-base font-extrabold">
                                RiteBrite Dental Studio
                            </p>
                            <p className="text-[10px] font-bold tracking-[0.14em] text-accent-bright uppercase">
                                Patient self-service portal
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <div className="text-right">
                            <p className="text-xs font-bold">{patient?.full_name}</p>
                            <p className="font-mono text-[10px] text-white/60">
                                {patient?.reg_number}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={logout}
                            className="focus-ring inline-flex items-center gap-2 rounded-xl border border-white/20 px-3.5 py-2 text-xs font-bold text-white/80 transition hover:bg-white/10 hover:text-white"
                        >
                            <LogOut className="h-3.5 w-3.5" />
                            Sign out
                        </button>
                    </div>
                </div>
            </header>

            <div className="border-b border-slate-200 bg-white print:hidden">
                <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 sm:px-6">
                    {TABS.map(({ id, label, icon: Icon }) => (
                        <button
                            key={id}
                            type="button"
                            onClick={() => setActiveTab(id)}
                            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-xs font-extrabold transition ${
                                activeTab === id
                                    ? "border-accent text-accent"
                                    : "border-transparent text-slate-500 hover:text-ink"
                            }`}
                        >
                            <Icon className="h-4 w-4" />
                            {label}
                        </button>
                    ))}
                </nav>
            </div>

            <main className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
                {loading ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm font-semibold text-slate-400">
                        Loading your portal…
                    </div>
                ) : (
                    <>
                        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <p className="text-xs font-extrabold tracking-[0.18em] text-accent uppercase">
                                    {patient?.reg_number}
                                </p>
                                <h1 className="font-display mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
                                    {TABS.find((tab) => tab.id === activeTab)?.label}
                                </h1>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => setBookingOpen(true)}
                                    className="focus-ring accent-gradient inline-flex items-center gap-2 self-start rounded-xl px-4 py-2.5 text-xs font-bold text-white transition hover:brightness-110"
                                >
                                    <CalendarDays className="h-4 w-4" />
                                    Book appointment
                                </button>
                                <button
                                    type="button"
                                    onClick={handleRefresh}
                                    disabled={refreshing}
                                    className="focus-ring inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-accent-soft/50 disabled:opacity-60"
                                >
                                    <RefreshCw
                                        className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                                    />
                                    Refresh records
                                </button>
                            </div>
                        </div>

                        {activeTab === "overview" && (
                            <OverviewTab
                                dashboard={dashboard}
                                onOpenReceipt={openReceipt}
                                onBook={() => setBookingOpen(true)}
                            />
                        )}
                        {activeTab === "assistant" && <PatientAssistant />}
                        {activeTab === "appointments" && (
                            <AppointmentsTab
                                appointments={records?.appointments ?? []}
                                onBook={() => setBookingOpen(true)}
                                onConfirm={handleConfirm}
                                onReschedule={setReschedulingAppointment}
                                onLink={handleResponseLink}
                            />
                        )}
                        {activeTab === "care" && (
                            <CarePlanTab
                                carePlan={carePlan}
                                instructions={postOpInstructions}
                                onAcknowledge={handleAcknowledgeInstruction}
                                onOpenPlans={() => setActiveTab("plans")}
                            />
                        )}
                        {activeTab === "plans" && (
                            <TreatmentPlansTab
                                plans={treatmentPlans}
                                onDecision={handlePlanDecision}
                                onSimulate={setSimulationPlan}
                            />
                        )}
                        {activeTab === "forms" && (
                            <FormsTab
                                data={intake}
                                documents={signedDocuments}
                                onStartForm={setIntakeAppointment}
                                onSign={setSigningDocument}
                            />
                        )}
                        {activeTab === "documents" && <DocumentsTab documents={documents} />}
                        {activeTab === "balances" && (
                            <BalancesTab data={installments} onOpenReceipt={openReceipt} />
                        )}
                        {activeTab === "records" && <RecordsTab records={records} />}
                        {activeTab === "receipts" && (
                            <ReceiptsTab transactions={transactions} onOpenReceipt={openReceipt} />
                        )}
                        {activeTab === "profile" && (
                            <ProfileTab
                                patient={patient}
                                onSaved={updatePatient}
                                onBook={() => setBookingOpen(true)}
                            />
                        )}
                    </>
                )}
            </main>

            <BookingModal
                open={bookingOpen}
                onClose={() => setBookingOpen(false)}
                onBooked={handleBooked}
            />

            <IntakeModal
                appointment={intakeAppointment}
                onClose={() => setIntakeAppointment(null)}
                onSaved={handlePortalChanged}
            />

            <SignDocumentModal
                document={signingDocument}
                onClose={() => setSigningDocument(null)}
                onSigned={handlePortalChanged}
            />

            <RescheduleModal
                appointment={reschedulingAppointment}
                onClose={() => setReschedulingAppointment(null)}
                onSaved={handlePortalChanged}
            />

            <PaymentSimulatorModal
                plan={simulationPlan}
                onClose={() => setSimulationPlan(null)}
            />

            <Modal
                open={Boolean(receipt)}
                onClose={() => setReceipt(null)}
                title={`Receipt ${receipt?.receipt_number ?? ""}`}
                size="lg"
                footer={
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="focus-ring accent-gradient rounded-xl px-5 py-2.5 text-sm font-bold text-white"
                    >
                        Print receipt
                    </button>
                }
            >
                {receipt && <ReceiptDocument receipt={receipt} />}
            </Modal>

            <footer className="mx-auto max-w-6xl px-6 py-8 text-center text-[11px] text-slate-400">
                Your health information is private. Sign out when using a shared device.
            </footer>
        </div>
    );
}

function OverviewTab({ dashboard, onOpenReceipt, onBook }) {
    const upcoming = dashboard?.upcoming_appointments ?? [];
    const recent = dashboard?.recent_appointments ?? [];
    const transactions = dashboard?.recent_transactions ?? [];
    const patient = dashboard?.patient;

    return (
        <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                    icon={CreditCard}
                    label="Health card balance"
                    value={formatMoney(patient?.card_balance ?? 0)}
                    tone="text-emerald-600"
                />
                <StatCard
                    icon="J$"
                    label="Outstanding balance"
                    value={formatMoney(patient?.outstanding_balance ?? 0)}
                    tone="text-rose-600"
                />
                <StatCard
                    icon={CalendarDays}
                    label="Upcoming visits"
                    value={String(upcoming.length)}
                    tone="text-violet-600"
                />
                <StatCard
                    icon={Stethoscope}
                    label="Chart entries"
                    value={String(
                        (dashboard?.record_summary?.tooth_records ?? 0) +
                            (dashboard?.record_summary?.clinical_notes ?? 0)
                    )}
                    tone="text-fuchsia-600"
                />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h2 className="font-display flex items-center gap-2 text-base font-extrabold">
                        <CalendarDays className="h-5 w-5 text-accent" />
                        Next appointment
                    </h2>
                    {upcoming.length ? (
                        <div className="mt-4 rounded-xl border border-accent-bright/30 bg-accent-soft/40 p-4">
                            <p className="text-sm font-extrabold text-ink">
                                {upcoming[0].service?.service_name}
                            </p>
                            <p className="mt-1 text-xs text-slate-600">
                                {formatDate(upcoming[0].scheduled_at, true)} ·{" "}
                                {upcoming[0].doctor?.full_name}
                            </p>
                            <p className="mt-2 text-[11px] text-slate-500">
                                {upcoming[0].doctor?.specialisation} · {upcoming[0].status}
                            </p>
                        </div>
                    ) : (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                            <span>No upcoming visits are booked.</span>
                            <button
                                type="button"
                                onClick={onBook}
                                className="font-bold text-accent hover:underline"
                            >
                                Book one now →
                            </button>
                        </div>
                    )}

                    <h3 className="mt-6 text-xs font-extrabold tracking-wider text-slate-500 uppercase">
                        Recent visits
                    </h3>
                    <div className="mt-2 space-y-2">
                        {recent.length ? (
                            recent.slice(0, 3).map((appointment) => (
                                <div
                                    key={appointment.id}
                                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5"
                                >
                                    <div className="min-w-0">
                                        <p className="truncate text-xs font-bold text-ink">
                                            {appointment.service?.service_name}
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                            {formatDate(appointment.scheduled_at)}
                                        </p>
                                    </div>
                                    <span
                                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusClass(appointment.status)}`}
                                    >
                                        {appointment.status}
                                    </span>
                                </div>
                            ))
                        ) : (
                            <p className="text-xs text-slate-400">No previous visits on file.</p>
                        )}
                    </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h2 className="font-display flex items-center gap-2 text-base font-extrabold">
                        <Receipt className="h-5 w-5 text-accent" />
                        Recent payments
                    </h2>
                    <div className="mt-4 space-y-2">
                        {transactions.length ? (
                            transactions.slice(0, 4).map((transaction) => (
                                <button
                                    key={transaction.receipt_number}
                                    type="button"
                                    onClick={() => onOpenReceipt(transaction.receipt_number)}
                                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5 text-left transition hover:bg-accent-soft/30"
                                >
                                    <div className="min-w-0">
                                        <p className="truncate font-mono text-[11px] font-bold text-accent">
                                            {transaction.receipt_number}
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                            {transaction.service?.service_name} ·{" "}
                                            {formatDate(transaction.created_at)}
                                        </p>
                                    </div>
                                    <span className="shrink-0 text-xs font-extrabold text-ink">
                                        {formatMoney(transaction.patient_paid)}
                                    </span>
                                </button>
                            ))
                        ) : (
                            <p className="text-xs text-slate-400">No payments recorded yet.</p>
                        )}
                    </div>

                    <div className="mt-5 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-[11px] leading-5 text-emerald-800">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                        You can review every treatment note and receipt in the tabs above.
                    </div>
                </section>
            </div>
        </div>
    );
}

function StatCard({ icon: Icon, label, value, tone }) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                    {label}
                </p>
                {typeof Icon === "string" ? (
                    <span className="font-display text-sm font-extrabold text-accent">{Icon}</span>
                ) : (
                    <Icon className="h-4 w-4 text-accent" />
                )}
            </div>
            <p className={`font-display mt-3 text-2xl font-extrabold ${tone}`}>{value}</p>
        </div>
    );
}

function AppointmentsTab({ appointments, onBook, onConfirm, onReschedule, onLink }) {
    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <div>
                    <h2 className="font-display text-base font-extrabold">My appointments</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                        {appointments.length} appointment(s) on your record
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onBook}
                    className="focus-ring accent-gradient inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-110"
                >
                    <CalendarDays className="h-4 w-4" />
                    Book a visit
                </button>
            </div>

            {appointments.length ? (
                <div className="divide-y divide-slate-100">
                    {appointments.map((appointment) => {
                        const upcoming =
                            new Date(appointment.scheduled_at).getTime() > Date.now() &&
                            appointment.status === "Scheduled";

                        return (
                            <div
                                key={appointment.id}
                                className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center"
                            >
                                <div>
                                    <p className="text-sm font-extrabold text-ink">
                                        {appointment.service?.service_name}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-500">
                                        {formatDate(appointment.scheduled_at, true)} ·{" "}
                                        {appointment.doctor?.full_name} (
                                        {appointment.doctor?.specialisation})
                                    </p>
                                    {appointment.confirmed_at && (
                                        <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                                            <CheckCircle2 className="h-3.5 w-3.5" /> Confirmed
                                        </p>
                                    )}
                                    {appointment.notes && (
                                        <p className="mt-1.5 text-[11px] leading-5 text-slate-500">
                                            {appointment.notes}
                                        </p>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                                    <span
                                        className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${statusClass(appointment.status)}`}
                                    >
                                        {appointment.status}
                                    </span>
                                    {upcoming && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => onConfirm(appointment)}
                                                className="focus-ring rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 transition hover:bg-emerald-100"
                                            >
                                                Confirm
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onReschedule(appointment)}
                                                className="focus-ring rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-600 transition hover:bg-accent-soft/50"
                                            >
                                                Reschedule
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onLink(appointment)}
                                                className="focus-ring rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-600 transition hover:bg-accent-soft/50"
                                                title="Copy confirmation link"
                                            >
                                                <Link2 className="h-3.5 w-3.5" />
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <p className="p-10 text-center text-sm text-slate-400">
                    No appointments are linked to your record yet.
                </p>
            )}
        </section>
    );
}

const tomorrow = () => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return date.toISOString().slice(0, 10);
};

const emptyBookingForm = () => ({
    service_code: "",
    staff_emp_number: "",
    date: tomorrow(),
    scheduled_at: "",
    notes: "",
});

function BookingModal({ open, onClose, onBooked }) {
    const [services, setServices] = useState([]);
    const [doctors, setDoctors] = useState([]);
    const [form, setForm] = useState(emptyBookingForm);
    const [slots, setSlots] = useState([]);
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [loadingSlots, setLoadingSlots] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!open) return;

        let active = true;
        setForm(emptyBookingForm());
        setSlots([]);
        setLoadingOptions(true);

        api.get("/public/booking/options")
            .then(({ data }) => {
                if (!active) return;

                setServices(Array.isArray(data.services) ? data.services : []);
                setDoctors(Array.isArray(data.doctors) ? data.doctors : []);
            })
            .catch((error) => notifyError(errorMessage(error, "Booking options could not be loaded.")))
            .finally(() => {
                if (active) {
                    setLoadingOptions(false);
                }
            });

        return () => {
            active = false;
        };
    }, [open]);

    const selectedService = services.find((service) => service.service_code === form.service_code);

    const eligibleDoctors = useMemo(() => {
        if (!selectedService) return doctors;

        return doctors.filter(
            (doctor) => doctor.specialisation === selectedService.specialist_type
        );
    }, [doctors, selectedService]);

    useEffect(() => {
        if (!open || !form.staff_emp_number || !form.date) {
            setSlots([]);
            return;
        }

        let active = true;
        setLoadingSlots(true);

        const query = new URLSearchParams({
            staff_emp_number: form.staff_emp_number,
            date: form.date,
        });

        api.get(`/public/booking/availability?${query.toString()}`)
            .then(({ data }) => {
                if (active) {
                    setSlots(Array.isArray(data.slots) ? data.slots : []);
                }
            })
            .catch(() => {
                if (active) {
                    setSlots([]);
                }
            })
            .finally(() => {
                if (active) {
                    setLoadingSlots(false);
                }
            });

        return () => {
            active = false;
        };
    }, [open, form.staff_emp_number, form.date]);

    const updateField = (field, value) => {
        setForm((previous) => ({ ...previous, [field]: value }));
    };

    const handleServiceChange = (serviceCode) => {
        const service = services.find((item) => item.service_code === serviceCode);
        const match = service
            ? doctors.find((doctor) => doctor.specialisation === service.specialist_type)
            : null;

        setForm((previous) => ({
            ...previous,
            service_code: serviceCode,
            staff_emp_number: match?.emp_number ?? "",
            scheduled_at: "",
        }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        if (!form.scheduled_at) {
            await notifyError("Choose an available time slot before confirming.");
            return;
        }

        setSubmitting(true);

        try {
            const { data } = await api.post("/patient/appointments", {
                service_code: form.service_code,
                staff_emp_number: form.staff_emp_number,
                scheduled_at: form.scheduled_at,
                notes: form.notes,
            });
            await notifySuccess(data.message);
            await onBooked(data);
        } catch (error) {
            await notifyError(errorMessage(error, "Unable to confirm this appointment."));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Book an appointment"
            description="Choose a treatment, specialist and available time. Your details are filled in automatically."
            size="lg"
            footer={
                <>
                    <button
                        type="button"
                        onClick={onClose}
                        className="focus-ring rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-accent-soft/60"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="patient-booking-form"
                        disabled={submitting || loadingOptions}
                        className="focus-ring accent-gradient inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                    >
                        <CalendarDays className="h-4 w-4" />
                        {submitting ? "Confirming…" : "Confirm appointment"}
                    </button>
                </>
            }
        >
            <form id="patient-booking-form" onSubmit={handleSubmit} className="space-y-4">
                {loadingOptions ? (
                    <p className="p-8 text-center text-sm text-slate-400">Loading booking options…</p>
                ) : (
                    <>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Procedure">
                                <select
                                    required
                                    className={inputClass}
                                    value={form.service_code}
                                    onChange={(event) => handleServiceChange(event.target.value)}
                                >
                                    <option value="">Select a procedure</option>
                                    {services.map((service) => (
                                        <option key={service.service_code} value={service.service_code}>
                                            {service.service_name}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field label="Specialist">
                                <select
                                    required
                                    className={inputClass}
                                    value={form.staff_emp_number}
                                    onChange={(event) => {
                                        updateField("staff_emp_number", event.target.value);
                                        updateField("scheduled_at", "");
                                    }}
                                >
                                    <option value="">Select a specialist</option>
                                    {eligibleDoctors.map((doctor) => (
                                        <option key={doctor.emp_number} value={doctor.emp_number}>
                                            {doctor.first_name} {doctor.last_name} ·{" "}
                                            {doctor.specialisation}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                        </div>

                        <Field
                            label="Appointment date"
                            hint="30-minute slots · closed Sundays"
                        >
                            <input
                                required
                                type="date"
                                min={new Date().toISOString().slice(0, 10)}
                                className={inputClass}
                                value={form.date}
                                onChange={(event) => {
                                    updateField("date", event.target.value);
                                    updateField("scheduled_at", "");
                                }}
                            />
                        </Field>

                        <div>
                            <p className="mb-2 text-xs font-bold text-slate-700">Available times</p>
                            {loadingSlots ? (
                                <p className="flex items-center gap-2 text-xs text-slate-400">
                                    <Clock className="h-4 w-4" /> Checking availability…
                                </p>
                            ) : slots.length ? (
                                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                                    {slots.map((slot) => (
                                        <button
                                            key={slot.datetime}
                                            type="button"
                                            disabled={!slot.available}
                                            onClick={() => updateField("scheduled_at", slot.datetime)}
                                            className={`rounded-lg border px-2 py-2 text-xs font-bold transition ${
                                                form.scheduled_at === slot.datetime
                                                    ? "accent-gradient border-transparent text-white"
                                                    : slot.available
                                                      ? "border-slate-300 bg-white text-ink hover:bg-accent-soft/60"
                                                      : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                                            }`}
                                        >
                                            {slot.label}
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                                    Select a specialist and date to view available times.
                                </p>
                            )}
                        </div>

                        <Field label="Notes for the clinic (optional)">
                            <textarea
                                rows="3"
                                maxLength={255}
                                className={inputClass}
                                value={form.notes}
                                onChange={(event) => updateField("notes", event.target.value)}
                            />
                        </Field>
                    </>
                )}
            </form>
        </Modal>
    );
}

const toDateInput = (value) => {
    if (!value) return tomorrow();
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? tomorrow() : date.toISOString().slice(0, 10);
};

const formatBytes = (bytes) => {
    if (!bytes) return "—";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const emptyIntakeForm = () => ({
    medical_conditions: "",
    current_medications: "",
    allergies: "",
    smoking_status: "never",
    pregnancy_status: "not_applicable",
    additional_notes: "",
    signed_name: "",
});

function FormsTab({ data, documents, onStartForm, onSign }) {
    const upcoming = data?.upcoming_appointments ?? [];
    const forms = data?.forms ?? [];
    const pendingDocuments = documents.filter((document) => document.status === "pending");
    const signedDocuments = documents.filter((document) => document.status === "signed");

    return (
        <div className="space-y-5">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-200 px-5 py-4">
                    <h2 className="font-display text-base font-extrabold">Pre-visit intake</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                        Complete a health declaration before each upcoming visit.
                    </p>
                </div>
                {upcoming.length ? (
                    <div className="divide-y divide-slate-100">
                        {upcoming.map(({ appointment, form }) => (
                            <div
                                key={appointment.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                            >
                                <div>
                                    <p className="text-sm font-extrabold text-ink">
                                        {appointment.service?.service_name}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-500">
                                        {formatDate(appointment.scheduled_at, true)} ·{" "}
                                        {appointment.doctor?.full_name}
                                    </p>
                                </div>
                                {form?.is_complete ? (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                                        <CheckCircle2 className="h-3.5 w-3.5" /> Submitted
                                    </span>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => onStartForm(appointment)}
                                        className="focus-ring accent-gradient rounded-lg px-3 py-1.5 text-[11px] font-bold text-white transition hover:brightness-110"
                                    >
                                        Complete form
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="p-10 text-center text-sm text-slate-400">
                        No upcoming visits need an intake form.
                    </p>
                )}
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-200 px-5 py-4">
                    <h2 className="font-display text-base font-extrabold">Consents & treatment plans</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                        Review and sign documents shared by the clinic.
                    </p>
                </div>
                {pendingDocuments.length || signedDocuments.length ? (
                    <div className="divide-y divide-slate-100">
                        {[...pendingDocuments, ...signedDocuments].map((document) => (
                            <div
                                key={document.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-extrabold text-ink">
                                        {document.title}
                                    </p>
                                    <p className="mt-1 text-[11px] text-slate-500">
                                        {document.type === "consent" ? "Consent" : "Treatment plan"} ·{" "}
                                        {formatDate(document.created_at)}
                                    </p>
                                </div>
                                {document.status === "signed" ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                                        <CheckCircle2 className="h-4 w-4" /> Signed{" "}
                                        {formatDate(document.signed_at)}
                                    </span>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => onSign(document)}
                                        className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-accent-bright/40 bg-accent-soft/40 px-3 py-1.5 text-[11px] font-bold text-accent transition hover:bg-accent-soft/70"
                                    >
                                        <PenLine className="h-3.5 w-3.5" /> Review & sign
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="p-10 text-center text-sm text-slate-400">
                        No documents are waiting for your signature.
                    </p>
                )}
                {forms.length > 0 && pendingDocuments.length === 0 && (
                    <p className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">
                        {forms.length} completed form(s) on file.
                    </p>
                )}
            </section>
        </div>
    );
}

function DocumentsTab({ documents }) {
    const download = async (document) => {
        try {
            const { data } = await api.get(`/patient/documents/${document.id}/download`, {
                responseType: "blob",
            });
            const url = URL.createObjectURL(data);
            const link = window.document.createElement("a");
            link.href = url;
            link.download = document.original_name;
            window.document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not download that document."));
        }
    };

    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="font-display text-base font-extrabold">Shared documents</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                    Forms, plans and letters shared securely by the clinic.
                </p>
            </div>
            {documents.length ? (
                <div className="divide-y divide-slate-100">
                    {documents.map((document) => (
                        <div
                            key={document.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft/60 text-accent">
                                    <FileText className="h-5 w-5" />
                                </span>
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-extrabold text-ink">
                                        {document.title}
                                    </p>
                                    <p className="mt-1 text-[11px] text-slate-500">
                                        {formatDate(document.created_at)} ·{" "}
                                        {formatBytes(document.size_bytes)}
                                        {document.description ? ` · ${document.description}` : ""}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => download(document)}
                                className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 transition hover:bg-accent-soft/50"
                            >
                                <Download className="h-3.5 w-3.5" /> Download
                            </button>
                        </div>
                    ))}
                </div>
            ) : (
                <p className="p-10 text-center text-sm text-slate-400">
                    The clinic has not shared any documents yet.
                </p>
            )}
        </section>
    );
}

function BalancesTab({ data, onOpenReceipt }) {
    const plans = data?.plans ?? [];
    const invoices = data?.outstanding_invoices ?? [];

    return (
        <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
                <StatCard
                    icon={Wallet}
                    label="Installment balance"
                    value={formatMoney(data?.total_balance ?? 0)}
                    tone="text-rose-600"
                />
                <StatCard
                    icon={Receipt}
                    label="Unpaid invoices"
                    value={String(invoices.length)}
                    tone="text-violet-600"
                />
            </div>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-200 px-5 py-4">
                    <h2 className="font-display text-base font-extrabold">Installment plans</h2>
                </div>
                {plans.length ? (
                    <div className="divide-y divide-slate-100">
                        {plans.map((plan) => (
                            <div key={plan.id} className="px-5 py-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <p className="text-sm font-extrabold text-ink">{plan.title}</p>
                                        <p className="mt-1 font-mono text-[10px] text-slate-500">
                                            {plan.plan_number} · {plan.frequency}
                                        </p>
                                    </div>
                                    <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-700">
                                        {formatMoney(plan.balance_remaining)} due
                                    </span>
                                </div>
                                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                    {(plan.items ?? []).map((item) => (
                                        <div
                                            key={item.id}
                                            className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
                                        >
                                            <p className="text-[11px] font-bold text-ink">
                                                {formatDate(item.due_date)}
                                            </p>
                                            <p className="mt-1 text-[10px] text-slate-500">
                                                {formatMoney(item.amount)} · {item.status}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="p-10 text-center text-sm text-slate-400">
                        No installment plans are active.
                    </p>
                )}
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-200 px-5 py-4">
                    <h2 className="font-display text-base font-extrabold">Outstanding invoices</h2>
                </div>
                {invoices.length ? (
                    <div className="divide-y divide-slate-100">
                        {invoices.map((invoice) => (
                            <button
                                key={invoice.receipt_number}
                                type="button"
                                onClick={() => onOpenReceipt(invoice.receipt_number)}
                                className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-accent-soft/30"
                            >
                                <div>
                                    <p className="font-mono text-[11px] font-bold text-accent">
                                        {invoice.receipt_number}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-500">
                                        {invoice.service?.service_name} · {formatDate(invoice.created_at)}
                                    </p>
                                </div>
                                <span className="text-sm font-extrabold text-rose-600">
                                    {formatMoney(invoice.balance_remaining)}
                                </span>
                            </button>
                        ))}
                    </div>
                ) : (
                    <p className="p-10 text-center text-sm text-slate-400">
                        You have no outstanding invoice balances.
                    </p>
                )}
            </section>
        </div>
    );
}

function IntakeModal({ appointment, onClose, onSaved }) {
    const [form, setForm] = useState(emptyIntakeForm);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (appointment) {
            setForm(emptyIntakeForm());
        }
    }, [appointment]);

    const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);

        try {
            const { data } = await api.post("/patient/intake-forms", {
                appointment_id: appointment.id,
                ...form,
            });
            onClose();
            await onSaved(data.message);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not submit the intake form."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={Boolean(appointment)}
            onClose={onClose}
            title="Pre-visit health declaration"
            description={`For ${formatDate(appointment?.scheduled_at, true)} with ${appointment?.doctor?.full_name ?? "your specialist"}.`}
            size="lg"
            footer={
                <>
                    <button
                        type="button"
                        onClick={onClose}
                        className="focus-ring rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-accent-soft/60"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="patient-intake-form"
                        disabled={saving}
                        className="focus-ring accent-gradient rounded-xl px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                    >
                        {saving ? "Submitting…" : "Submit declaration"}
                    </button>
                </>
            }
        >
            <form id="patient-intake-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
                <Field label="Medical conditions">
                    <textarea
                        rows="3"
                        className={inputClass}
                        value={form.medical_conditions}
                        onChange={(event) => update("medical_conditions", event.target.value)}
                    />
                </Field>
                <Field label="Current medications">
                    <textarea
                        rows="3"
                        className={inputClass}
                        value={form.current_medications}
                        onChange={(event) => update("current_medications", event.target.value)}
                    />
                </Field>
                <Field label="Allergies">
                    <input
                        className={inputClass}
                        value={form.allergies}
                        onChange={(event) => update("allergies", event.target.value)}
                    />
                </Field>
                <Field label="Smoking status">
                    <select
                        className={inputClass}
                        value={form.smoking_status}
                        onChange={(event) => update("smoking_status", event.target.value)}
                    >
                        <option value="never">Never</option>
                        <option value="former">Former</option>
                        <option value="current">Current</option>
                    </select>
                </Field>
                <Field label="Pregnancy status">
                    <select
                        className={inputClass}
                        value={form.pregnancy_status}
                        onChange={(event) => update("pregnancy_status", event.target.value)}
                    >
                        <option value="not_applicable">Not applicable</option>
                        <option value="no">No</option>
                        <option value="yes">Yes</option>
                        <option value="unsure">Unsure</option>
                    </select>
                </Field>
                <Field label="Anything else we should know?">
                    <textarea
                        rows="3"
                        className={inputClass}
                        value={form.additional_notes}
                        onChange={(event) => update("additional_notes", event.target.value)}
                    />
                </Field>
                <Field label="Type your full name to declare this information is accurate">
                    <input
                        required
                        className={inputClass}
                        value={form.signed_name}
                        onChange={(event) => update("signed_name", event.target.value)}
                    />
                </Field>
            </form>
        </Modal>
    );
}

function SignDocumentModal({ document, onClose, onSigned }) {
    const [signedName, setSignedName] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (document) {
            setSignedName("");
        }
    }, [document]);

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);

        try {
            const { data } = await api.post(`/patient/signed-documents/${document.id}/sign`, {
                signed_name: signedName,
            });
            onClose();
            await onSigned(data.message);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not sign this document."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={Boolean(document)}
            onClose={onClose}
            title={document?.title ?? ""}
            description="Read the document, then type your full name to sign it digitally."
            size="lg"
            footer={
                <>
                    <button
                        type="button"
                        onClick={onClose}
                        className="focus-ring rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-accent-soft/60"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="patient-sign-form"
                        disabled={saving}
                        className="focus-ring accent-gradient rounded-xl px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                    >
                        {saving ? "Signing…" : "Sign document"}
                    </button>
                </>
            }
        >
            <form id="patient-sign-form" onSubmit={submit} className="space-y-4">
                <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-700">
                    {document?.content}
                </div>
                <Field label="Type your full name">
                    <input
                        required
                        className={inputClass}
                        value={signedName}
                        onChange={(event) => setSignedName(event.target.value)}
                    />
                </Field>
                <p className="text-[11px] leading-5 text-slate-500">
                    Your name, the time, IP address and browser details are saved with the signed
                    record.
                </p>
            </form>
        </Modal>
    );
}

function RescheduleModal({ appointment, onClose, onSaved }) {
    const [date, setDate] = useState(tomorrow());
    const [slots, setSlots] = useState([]);
    const [scheduledAt, setScheduledAt] = useState("");
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!appointment) return;

        const appointmentDate = toDateInput(appointment.scheduled_at);
        setDate(appointmentDate);
        setScheduledAt("");
        setSlots([]);
        setLoading(true);

        const query = new URLSearchParams({
            staff_emp_number: appointment.staff_emp_number,
            date: appointmentDate,
        });

        api.get(`/public/booking/availability?${query.toString()}`)
            .then(({ data }) => setSlots(Array.isArray(data.slots) ? data.slots : []))
            .catch(() => setSlots([]))
            .finally(() => setLoading(false));
    }, [appointment]);

    useEffect(() => {
        if (!appointment) return;

        setLoading(true);
        const query = new URLSearchParams({
            staff_emp_number: appointment.staff_emp_number,
            date,
        });

        api.get(`/public/booking/availability?${query.toString()}`)
            .then(({ data }) => {
                setSlots(Array.isArray(data.slots) ? data.slots : []);
                setScheduledAt("");
            })
            .catch(() => setSlots([]))
            .finally(() => setLoading(false));
    }, [appointment, date]);

    const submit = async (event) => {
        event.preventDefault();
        if (!scheduledAt) {
            await notifyError("Choose an available time slot.");
            return;
        }

        setSaving(true);

        try {
            const { data } = await api.patch(`/patient/appointments/${appointment.id}/reschedule`, {
                scheduled_at: scheduledAt,
            });
            onClose();
            await onSaved(data.message);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not reschedule this appointment."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            open={Boolean(appointment)}
            onClose={onClose}
            title="Reschedule appointment"
            description={`Current time: ${formatDate(appointment?.scheduled_at, true)}`}
            footer={
                <>
                    <button
                        type="button"
                        onClick={onClose}
                        className="focus-ring rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-accent-soft/60"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="patient-reschedule-form"
                        disabled={saving}
                        className="focus-ring accent-gradient rounded-xl px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                    >
                        {saving ? "Saving…" : "Confirm new time"}
                    </button>
                </>
            }
        >
            <form id="patient-reschedule-form" onSubmit={submit} className="space-y-4">
                <Field label="New date">
                    <input
                        required
                        type="date"
                        min={new Date().toISOString().slice(0, 10)}
                        className={inputClass}
                        value={date}
                        onChange={(event) => setDate(event.target.value)}
                    />
                </Field>
                <div>
                    <p className="mb-2 text-xs font-bold text-slate-700">Available times</p>
                    {loading ? (
                        <p className="flex items-center gap-2 text-xs text-slate-400">
                            <Clock className="h-4 w-4" /> Checking availability…
                        </p>
                    ) : slots.length ? (
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                            {slots.map((slot) => (
                                <button
                                    key={slot.datetime}
                                    type="button"
                                    disabled={!slot.available}
                                    onClick={() => setScheduledAt(slot.datetime)}
                                    className={`rounded-lg border px-2 py-2 text-xs font-bold transition ${
                                        scheduledAt === slot.datetime
                                            ? "accent-gradient border-transparent text-white"
                                            : slot.available
                                              ? "border-slate-300 bg-white text-ink hover:bg-accent-soft/60"
                                              : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                                    }`}
                                >
                                    {slot.label}
                                </button>
                            ))}
                        </div>
                    ) : (
                        <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                            No slots are available on this date.
                        </p>
                    )}
                </div>
            </form>
        </Modal>
    );
}

function RecordsTab({ records }) {
    const teeth = records?.teeth ?? {};
    const notes = records?.notes ?? [];

    return (
        <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="font-display text-base font-extrabold">32-tooth chart</h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                            Read-only snapshot of your current odontogram.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {Object.entries(TOOTH_STATUSES).map(([key, value]) => (
                            <span
                                key={key}
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${value.className}`}
                            >
                                {value.label}
                            </span>
                        ))}
                    </div>
                </div>

                <div className="mt-5 grid grid-cols-8 gap-1.5 sm:grid-cols-16">
                    {Array.from({ length: 32 }, (_, index) => index + 1).map((number) => {
                        const record = teeth[String(number)];
                        const status = record?.status ?? "healthy";
                        const style = TOOTH_STATUSES[status] ?? TOOTH_STATUSES.healthy;

                        return (
                            <div
                                key={number}
                                title={`Tooth #${number}: ${style.label}`}
                                className={`flex aspect-square items-center justify-center rounded-lg border text-[11px] font-extrabold ${style.className}`}
                            >
                                {number}
                            </div>
                        );
                    })}
                </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-200 px-5 py-4">
                    <h2 className="font-display text-base font-extrabold">Clinical notes</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                        SOAP entries recorded during your visits.
                    </p>
                </div>

                {notes.length ? (
                    <div className="divide-y divide-slate-100">
                        {notes.map((note) => (
                            <article key={note.id} className="px-5 py-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs font-extrabold text-ink">
                                        {note.service?.service_name ?? "Consultation"}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                        {formatDate(note.created_at, true)} · {note.doctor?.full_name}
                                    </p>
                                </div>
                                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                    {[
                                        ["Subjective", note.subjective],
                                        ["Objective", note.objective],
                                        ["Assessment", note.assessment],
                                        ["Plan", note.plan],
                                    ].map(([label, value]) => (
                                        <div
                                            key={label}
                                            className="rounded-xl bg-paper/80 p-3 text-[11px] leading-5"
                                        >
                                            <p className="font-extrabold text-accent">{label}</p>
                                            <p className="mt-0.5 text-slate-600">{value}</p>
                                        </div>
                                    ))}
                                </div>
                            </article>
                        ))}
                    </div>
                ) : (
                    <p className="p-10 text-center text-sm text-slate-400">
                        No clinical notes have been recorded yet.
                    </p>
                )}
            </section>
        </div>
    );
}

function ReceiptsTab({ transactions, onOpenReceipt }) {
    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="font-display text-base font-extrabold">Payment receipts</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                    Select a receipt to view or print the full breakdown.
                </p>
            </div>

            {transactions.length ? (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-xs">
                        <thead className="bg-paper/80 text-[11px] font-extrabold tracking-wider text-slate-500 uppercase">
                            <tr>
                                <th className="px-5 py-3">Receipt</th>
                                <th className="px-5 py-3">Treatment</th>
                                <th className="px-5 py-3">Date</th>
                                <th className="px-5 py-3 text-right">Paid</th>
                                <th className="px-5 py-3 text-right">Balance</th>
                                <th className="px-5 py-3" />
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {transactions.map((transaction) => (
                                <tr key={transaction.receipt_number} className="hover:bg-paper/60">
                                    <td className="px-5 py-3 font-mono font-bold text-accent">
                                        {transaction.receipt_number}
                                    </td>
                                    <td className="px-5 py-3 font-semibold text-ink">
                                        {transaction.service?.service_name}
                                    </td>
                                    <td className="px-5 py-3 text-slate-500">
                                        {formatDate(transaction.created_at)}
                                    </td>
                                    <td className="px-5 py-3 text-right font-bold text-ink">
                                        {formatMoney(transaction.patient_paid)}
                                    </td>
                                    <td className="px-5 py-3 text-right text-slate-500">
                                        {formatMoney(transaction.balance_remaining)}
                                    </td>
                                    <td className="px-5 py-3 text-right">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                onOpenReceipt(transaction.receipt_number)
                                            }
                                            className="font-bold text-accent hover:underline"
                                        >
                                            View
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <p className="p-10 text-center text-sm text-slate-400">
                    No receipts are available for your account yet.
                </p>
            )}
        </section>
    );
}

function ReceiptDocument({ receipt }) {
    return (
        <div className="text-sm">
            <PrintHeader documentTitle="Consultation Receipt" />
            <div className="text-center">
                <h2 className="font-display text-xl font-extrabold text-ink">
                    {receipt.clinic_name}
                </h2>
                <p className="text-[11px] text-slate-500">{receipt.tagline}</p>
                <p className="mt-4 font-mono text-xs font-bold text-accent">
                    {receipt.receipt_number}
                </p>
            </div>

            <dl className="mt-6 grid gap-3 sm:grid-cols-2">
                {[
                    ["Issued", receipt.issued_at],
                    ["Patient", `${receipt.patient_name} (${receipt.patient_reg_number})`],
                    ["Practitioner", `${receipt.doctor_name} · ${receipt.doctor_specialisation}`],
                    ["Treatment", receipt.type_of_appointment],
                ].map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-paper/80 p-3">
                        <dt className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                            {label}
                        </dt>
                        <dd className="mt-0.5 text-xs font-bold text-ink">{value}</dd>
                    </div>
                ))}
            </dl>

            <div className="mt-6 space-y-2 rounded-xl border border-slate-200 p-4 text-xs">
                {[
                    ["Amount charged", receipt.amount_charged],
                    ["Health Card covered", receipt.insurance_covered],
                    ["You paid", receipt.amount_paid],
                    ["Remaining balance", receipt.balance],
                    ["Remaining card limit", receipt.remaining_card_limit],
                ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-3">
                        <span className="text-slate-500">{label}</span>
                        <strong className="text-ink">{formatMoney(value)}</strong>
                    </div>
                ))}
            </div>

            {receipt.next_appointment_date && (
                <p className="mt-4 flex items-center gap-2 text-xs font-bold text-accent">
                    <CheckCircle2 className="h-4 w-4" />
                    Next visit: {formatDate(receipt.next_appointment_date)}
                </p>
            )}
        </div>
    );
}

function ProfileTab({ patient, onSaved, onBook }) {
    const [details, setDetails] = useState(() => ({
        email: patient?.email ?? "",
        phone_number: patient?.phone_number ?? "",
        address: patient?.address ?? "",
        city: patient?.city ?? "",
        state: patient?.state ?? "",
        zip_code: patient?.zip_code ?? "",
        allergies: patient?.allergies ?? "",
    }));
    const [passwords, setPasswords] = useState({
        current_password: "",
        new_password: "",
        new_password_confirmation: "",
    });
    const [savingDetails, setSavingDetails] = useState(false);
    const [savingPassword, setSavingPassword] = useState(false);

    const updateDetail = (field, value) => {
        setDetails((previous) => ({ ...previous, [field]: value }));
    };

    const updatePassword = (field, value) => {
        setPasswords((previous) => ({ ...previous, [field]: value }));
    };

    const saveDetails = async (event) => {
        event.preventDefault();
        setSavingDetails(true);
        try {
            const { data } = await api.put("/patient/profile", details);
            onSaved(data.patient);
            notifySuccess(data.message);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not update your details."));
        } finally {
            setSavingDetails(false);
        }
    };

    const savePassword = async (event) => {
        event.preventDefault();
        setSavingPassword(true);
        try {
            const { data } = await api.put("/patient/password", passwords);
            setPasswords({
                current_password: "",
                new_password: "",
                new_password_confirmation: "",
            });
            notifySuccess(data.message);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not change your password."));
        } finally {
            setSavingPassword(false);
        }
    };

    return (
        <div className="grid gap-5 lg:grid-cols-2">
            <form onSubmit={saveDetails} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div>
                    <h2 className="font-display flex items-center gap-2 text-base font-extrabold">
                        <UserRound className="h-5 w-5 text-accent" />
                        Contact details
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                        Keep your contact information current for appointment reminders.
                    </p>
                </div>

                <Field label="Email address">
                    <input
                        required
                        type="email"
                        value={details.email}
                        onChange={(event) => updateDetail("email", event.target.value)}
                        className={inputClass}
                    />
                </Field>
                <Field label="Phone number">
                    <input
                        required
                        value={details.phone_number}
                        onChange={(event) => updateDetail("phone_number", event.target.value)}
                        className={inputClass}
                    />
                </Field>
                <Field label="Address">
                    <input
                        required
                        value={details.address}
                        onChange={(event) => updateDetail("address", event.target.value)}
                        className={inputClass}
                    />
                </Field>
                <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="City">
                        <input
                            value={details.city}
                            onChange={(event) => updateDetail("city", event.target.value)}
                            className={inputClass}
                        />
                    </Field>
                    <Field label="Parish / State">
                        <input
                            value={details.state}
                            onChange={(event) => updateDetail("state", event.target.value)}
                            className={inputClass}
                        />
                    </Field>
                    <Field label="Postal code">
                        <input
                            value={details.zip_code}
                            onChange={(event) => updateDetail("zip_code", event.target.value)}
                            className={inputClass}
                        />
                    </Field>
                </div>
                <Field label="Allergies">
                    <input
                        value={details.allergies}
                        onChange={(event) => updateDetail("allergies", event.target.value)}
                        className={inputClass}
                    />
                </Field>

                <button
                    type="submit"
                    disabled={savingDetails}
                    className="focus-ring accent-gradient rounded-xl px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                >
                    {savingDetails ? "Saving…" : "Save details"}
                </button>
            </form>

            <form onSubmit={savePassword} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div>
                    <h2 className="font-display flex items-center gap-2 text-base font-extrabold">
                        <FileText className="h-5 w-5 text-accent" />
                        Account security
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                        Changing your password signs out your other patient sessions.
                    </p>
                </div>

                <Field label="Current password">
                    <input
                        required
                        type="password"
                        autoComplete="current-password"
                        value={passwords.current_password}
                        onChange={(event) => updatePassword("current_password", event.target.value)}
                        className={inputClass}
                    />
                </Field>
                <Field label="New password">
                    <input
                        required
                        minLength={8}
                        type="password"
                        autoComplete="new-password"
                        value={passwords.new_password}
                        onChange={(event) => updatePassword("new_password", event.target.value)}
                        className={inputClass}
                    />
                </Field>
                <Field label="Confirm new password">
                    <input
                        required
                        minLength={8}
                        type="password"
                        autoComplete="new-password"
                        value={passwords.new_password_confirmation}
                        onChange={(event) =>
                            updatePassword("new_password_confirmation", event.target.value)
                        }
                        className={inputClass}
                    />
                </Field>

                <button
                    type="submit"
                    disabled={savingPassword}
                    className="focus-ring accent-gradient rounded-xl px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                >
                    {savingPassword ? "Updating…" : "Change password"}
                </button>

                <div className="mt-6 rounded-xl border border-accent-bright/30 bg-accent-soft/40 p-4 text-[11px] leading-5 text-slate-600">
                    <p className="font-extrabold text-accent">Need an appointment?</p>
                    <p className="mt-1">
                        Choose a specialist and time slot without leaving your portal.
                    </p>
                    <button
                        type="button"
                        onClick={onBook}
                        className="mt-2 inline-block font-bold text-accent hover:underline"
                    >
                        Book a visit →
                    </button>
                </div>
            </form>
        </div>
    );
}

function CarePlanTab({ carePlan, instructions, onAcknowledge, onOpenPlans }) {
    const tasks = carePlan?.tasks ?? [];
    const progress = carePlan?.progress ?? { completed: 0, total: 0, percent: 0 };
    const nextAppointment = carePlan?.next_appointment;
    const recall = carePlan?.recall;
    const pending = (instructions ?? []).filter((item) => !item.acknowledged_at);
    const acknowledged = (instructions ?? []).filter((item) => item.acknowledged_at);

    return (
        <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h2 className="font-display flex items-center gap-2 text-base font-extrabold">
                            <ListChecks className="h-5 w-5 text-accent" />
                            Your care checklist
                        </h2>
                        <p className="mt-1 text-xs text-slate-500">
                            {progress.completed} of {progress.total} steps complete
                        </p>
                    </div>
                    <span className="font-display text-2xl font-extrabold text-accent">
                        {progress.percent}%
                    </span>
                </div>

                <div className="mt-4 h-2 overflow-hidden rounded-full bg-accent-soft/60">
                    <div
                        className="accent-gradient h-full rounded-full transition-all"
                        style={{ width: `${progress.percent}%` }}
                    />
                </div>

                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {tasks.map((task) => (
                        <div
                            key={task.key}
                            className={`flex items-center gap-3 rounded-xl border px-3 py-3 text-xs ${
                                task.complete
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                    : "border-slate-200 bg-slate-50 text-slate-600"
                            }`}
                        >
                            <span
                                className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full ${
                                    task.complete
                                        ? "bg-emerald-600 text-white"
                                        : "border border-slate-300 bg-white text-slate-400"
                                }`}
                            >
                                {task.complete ? <Check className="size-3.5" /> : <span className="text-[9px]">•</span>}
                            </span>
                            <span className="font-bold">{task.label}</span>
                        </div>
                    ))}
                </div>

                {tasks.some((task) => task.key === "treatment_plan" && !task.complete) && (
                    <button
                        type="button"
                        onClick={onOpenPlans}
                        className="focus-ring mt-4 inline-flex items-center gap-1.5 rounded-lg border border-accent-bright/40 bg-accent-soft/40 px-3 py-1.5 text-[11px] font-bold text-accent transition hover:bg-accent-soft/70"
                    >
                        Review treatment plans →
                    </button>
                )}
            </section>

            <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h2 className="font-display text-base font-extrabold">Your next visit</h2>
                    {nextAppointment ? (
                        <div className="mt-4 rounded-xl border border-accent-bright/30 bg-accent-soft/40 p-4">
                            <p className="text-sm font-extrabold text-ink">
                                {nextAppointment.service?.service_name ?? "Consultation"}
                            </p>
                            <p className="mt-1 text-xs text-slate-600">
                                {formatDate(nextAppointment.scheduled_at, true)} ·{" "}
                                {nextAppointment.doctor?.full_name}
                            </p>
                            <p className="mt-2 text-[11px] text-slate-500">
                                {nextAppointment.doctor?.specialisation} · {nextAppointment.status}
                            </p>
                        </div>
                    ) : (
                        <p className="mt-4 rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                            No upcoming visit is booked. Use the Book appointment button above.
                        </p>
                    )}

                    <div className="mt-5 rounded-xl border border-slate-200 bg-paper/70 p-4 text-xs">
                        <p className="font-extrabold text-ink">Recall check</p>
                        <p className="mt-1 text-slate-600">
                            {recall?.overdue
                                ? `You are overdue for a routine visit (${recall.due}-day recall).`
                                : `Routine recall is every ${recall?.due ?? 180} days.`}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                            Last visit: {recall?.last_visit ? formatDate(recall.last_visit) : "not recorded"}
                        </p>
                    </div>
                </section>

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                    <div className="border-b border-slate-200 px-5 py-4">
                        <h2 className="font-display flex items-center gap-2 text-base font-extrabold">
                            <Stethoscope className="h-5 w-5 text-accent" />
                            Post-operative instructions
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                            Acknowledge after-care notes issued by your clinician.
                        </p>
                    </div>

                    {pending.length || acknowledged.length ? (
                        <div className="divide-y divide-slate-100">
                            {[...pending, ...acknowledged].map((instruction) => (
                                <article key={instruction.id} className="px-5 py-4">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-sm font-extrabold text-ink">
                                                {instruction.title}
                                            </p>
                                            <p className="mt-1 text-[11px] text-slate-500">
                                                Issued {formatDate(instruction.sent_at ?? instruction.created_at)}
                                                {instruction.appointment
                                                    ? ` · ${formatDate(instruction.appointment.scheduled_at)}`
                                                    : ""}
                                            </p>
                                        </div>
                                        {instruction.acknowledged_at ? (
                                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                                                <CheckCircle2 className="size-3.5" /> Acknowledged
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => onAcknowledge(instruction)}
                                                className="focus-ring accent-gradient rounded-lg px-3 py-1.5 text-[11px] font-bold text-white transition hover:brightness-110"
                                            >
                                                Mark as read
                                            </button>
                                        )}
                                    </div>
                                    <p className="mt-3 whitespace-pre-wrap text-xs leading-6 text-slate-600">
                                        {instruction.body}
                                    </p>
                                </article>
                            ))}
                        </div>
                    ) : (
                        <p className="p-10 text-center text-sm text-slate-400">
                            No post-operative instructions have been issued yet.
                        </p>
                    )}
                </section>
            </div>
        </div>
    );
}

const planStatusClass = (status) => {
    const value = String(status ?? "").toLowerCase();

    if (value === "approved") return "border-emerald-200 bg-emerald-50 text-emerald-700";
    if (value === "declined") return "border-rose-200 bg-rose-50 text-rose-700";
    if (value === "sent") return "border-amber-200 bg-amber-50 text-amber-700";
    return "border-slate-200 bg-slate-50 text-slate-600";
};

function TreatmentPlansTab({ plans, onDecision, onSimulate }) {
    return (
        <section className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="font-display text-base font-extrabold">Treatment plans</h2>
                <p className="mt-1 text-xs text-slate-500">
                    Review, approve or decline plans shared by the clinic, then estimate your payment.
                </p>
            </div>

            {plans.length ? (
                plans.map((plan) => (
                    <PlanCard
                        key={plan.id}
                        plan={plan}
                        onDecision={onDecision}
                        onSimulate={onSimulate}
                    />
                ))
            ) : (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400 shadow-xs">
                    No treatment plans have been shared with you yet.
                </div>
            )}
        </section>
    );
}

function PlanCard({ plan, onDecision, onSimulate }) {
    const [notes, setNotes] = useState("");
    const items = plan.items ?? [];

    return (
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-accent">
                            {plan.plan_number}
                        </span>
                        <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold capitalize ${planStatusClass(plan.status)}`}
                        >
                            {plan.status}
                        </span>
                    </div>
                    <h3 className="font-display mt-2 text-base font-extrabold text-ink">
                        {plan.title}
                    </h3>
                    {plan.description && (
                        <p className="mt-1 text-xs leading-5 text-slate-600">{plan.description}</p>
                    )}
                    <p className="mt-2 text-[11px] text-slate-500">
                        Issued {formatDate(plan.sent_at ?? plan.created_at)}
                        {plan.decided_at ? ` · Responded ${formatDate(plan.decided_at)}` : ""}
                    </p>
                </div>
                <div className="text-right">
                    <p className="text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                        Plan total
                    </p>
                    <p className="font-display text-xl font-extrabold text-ink">
                        {formatMoney(plan.total_amount)}
                    </p>
                </div>
            </div>

            {items.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[520px] text-left text-xs">
                        <thead className="bg-accent-soft/50 text-[10px] font-extrabold tracking-wide text-ink uppercase">
                            <tr>
                                <th className="px-3 py-2">Treatment</th>
                                <th className="px-3 py-2 text-right">Qty</th>
                                <th className="px-3 py-2 text-right">Unit cost</th>
                                <th className="px-3 py-2 text-right">Line total</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {items.map((item) => (
                                <tr key={item.id ?? `${item.service_code}-${item.description}`}>
                                    <td className="px-3 py-2 font-semibold text-ink">
                                        {item.description || item.service_code}
                                    </td>
                                    <td className="px-3 py-2 text-right text-slate-600">
                                        {item.quantity}
                                    </td>
                                    <td className="px-3 py-2 text-right text-slate-600">
                                        {formatMoney(item.unit_cost)}
                                    </td>
                                    <td className="px-3 py-2 text-right font-bold text-ink">
                                        {formatMoney(
                                            item.line_total ??
                                                Number(item.quantity) * Number(item.unit_cost)
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {plan.decision_notes && (
                <p className="mt-3 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600">
                    <span className="font-extrabold text-ink">Your note:</span> {plan.decision_notes}
                </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <button
                    type="button"
                    onClick={() => onSimulate(plan)}
                    className="focus-ring inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-600 transition hover:bg-accent-soft/50"
                >
                    <Calculator className="size-3.5" /> Estimate payments
                </button>

                {plan.status === "sent" && (
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                        <input
                            aria-label="Response note"
                            placeholder="Optional note to the clinic"
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            className={`${inputClass} sm:w-56`}
                        />
                        <button
                            type="button"
                            onClick={() => onDecision(plan, "declined", notes)}
                            className="focus-ring rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100"
                        >
                            Decline
                        </button>
                        <button
                            type="button"
                            onClick={() => onDecision(plan, "approved", notes)}
                            className="focus-ring accent-gradient rounded-lg px-3 py-1.5 text-[11px] font-bold text-white transition hover:brightness-110"
                        >
                            Approve plan
                        </button>
                    </div>
                )}
            </div>
        </article>
    );
}

function PaymentSimulatorModal({ plan, onClose }) {
    const [form, setForm] = useState({
        down_payment: "",
        frequency: "monthly",
        use_health_card: true,
    });
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (plan) {
            setForm({ down_payment: "", frequency: "monthly", use_health_card: true });
            setResult(null);
        }
    }, [plan]);

    const update = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }));
    };

    const submit = async (event) => {
        event.preventDefault();
        setLoading(true);

        try {
            const { data } = await api.post("/patient/treatment-plans/simulate", {
                plan_id: plan.id,
                down_payment: Number(form.down_payment || 0),
                frequency: form.frequency,
                use_health_card: form.use_health_card,
            });
            setResult(data);
        } catch (error) {
            await notifyError(errorMessage(error, "The payment estimate could not be calculated."));
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            open={Boolean(plan)}
            onClose={onClose}
            title="Payment estimate"
            description={`Rules-based estimate for ${plan?.plan_number ?? "this plan"}. Nothing is charged.`}
            size="lg"
            footer={
                <button
                    type="button"
                    onClick={onClose}
                    className="focus-ring rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-accent-soft/60"
                >
                    Close
                </button>
            }
        >
            <form onSubmit={submit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Down payment" hint="Optional amount you can pay up front">
                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            className={inputClass}
                            value={form.down_payment}
                            onChange={(event) => update("down_payment", event.target.value)}
                        />
                    </Field>
                    <Field label="Installment frequency">
                        <select
                            className={inputClass}
                            value={form.frequency}
                            onChange={(event) => update("frequency", event.target.value)}
                        >
                            <option value="weekly">Weekly</option>
                            <option value="biweekly">Every two weeks</option>
                            <option value="monthly">Monthly</option>
                        </select>
                    </Field>
                </div>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <input
                        type="checkbox"
                        checked={form.use_health_card}
                        onChange={(event) => update("use_health_card", event.target.checked)}
                    />
                    Apply my Health Card balance
                </label>
                <button
                    type="submit"
                    disabled={loading}
                    className="focus-ring accent-gradient inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                >
                    <Calculator className="size-4" />
                    {loading ? "Calculating…" : "Calculate estimate"}
                </button>
            </form>

            {result && (
                <div className="mt-5 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                        {[
                            ["Plan subtotal", result.subtotal],
                            ["Health Card covered", result.insurance_covered],
                            ["Your responsibility", result.patient_responsibility],
                            ["Down payment", result.down_payment],
                        ].map(([label, value]) => (
                            <div key={label} className="rounded-xl bg-paper/80 p-3 text-xs">
                                <p className="text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                                    {label}
                                </p>
                                <p className="font-display mt-1 text-base font-extrabold text-ink">
                                    {formatMoney(value)}
                                </p>
                            </div>
                        ))}
                    </div>
                    <div className="rounded-xl border border-accent-bright/30 bg-accent-soft/40 p-4 text-xs text-slate-700">
                        <p className="font-extrabold text-accent">Suggested installments</p>
                        <p className="mt-1">
                            {result.installments?.count} payments of{" "}
                            <strong>{formatMoney(result.installments?.amount)}</strong>{" "}
                            {result.installments?.frequency}.
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                            Remaining Health Card limit after this plan:{" "}
                            {formatMoney(result.remaining_card_balance)}
                        </p>
                    </div>
                    <p className="text-[11px] leading-5 text-slate-500">
                        This is an estimate only. Final costs are confirmed at checkout and no
                        payment is taken in the patient portal.
                    </p>
                </div>
            )}
        </Modal>
    );
}
