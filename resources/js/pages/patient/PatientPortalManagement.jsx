import { useState } from "react";
import {
    CalendarClock,
    FileText,
    PenLine,
    Plus,
    Trash2,
    Wallet,
} from "lucide-react";
import api from "../../api/client";
import {
    Button,
    EmptyState,
    Field,
    FormGrid,
    inputClass,
    StatusPill,
    Table,
} from "../../components/ui/crud";
import { errorMessage, formatDate, formatMoney } from "../../utils/api";
import { confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

const TABS = [
    { id: "documents", label: "Documents", icon: FileText },
    { id: "signatures", label: "Signatures", icon: PenLine },
    { id: "installments", label: "Installments", icon: Wallet },
];

const emptyDocumentForm = { title: "", description: "" };

const emptySignatureForm = {
    type: "consent",
    title: "",
    content: "",
    appointment_id: "",
};

const dateInputValue = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
};

const futureDateInput = (days) => {
    const date = new Date();
    date.setDate(date.getDate() + days);

    return dateInputValue(date);
};

const emptyInstallmentRow = () => ({
    due_date: futureDateInput(30),
    amount: "",
});

const emptyPlanForm = () => ({
    title: "",
    total_amount: "",
    down_payment: "0",
    frequency: "monthly",
    start_date: dateInputValue(new Date()),
    notes: "",
    installments: [emptyInstallmentRow()],
});

const formatBytes = (bytes) => {
    if (!bytes) return "—";

    return `${(Number(bytes) / 1024).toFixed(0)} KB`;
};

const statusTone = (status) => {
    if (status === "signed" || status === "paid") return "success";
    if (status === "pending") return "warning";
    if (status === "overdue") return "danger";

    return "neutral";
};

export default function PatientPortalManagement({ patient, onChanged }) {
    const [activeTab, setActiveTab] = useState("documents");
    const [documentForm, setDocumentForm] = useState(emptyDocumentForm);
    const [documentFile, setDocumentFile] = useState(null);
    const [signatureForm, setSignatureForm] = useState(emptySignatureForm);
    const [planForm, setPlanForm] = useState(emptyPlanForm);
    const [busy, setBusy] = useState(false);

    const documents = patient.documents ?? [];
    const signatureRequests = patient.signedDocuments ?? [];
    const installmentPlans = patient.installmentPlans ?? [];
    const appointments = patient.appointments ?? [];

    const allocatedAmount = planForm.installments.reduce(
        (total, row) => total + (Number(row.amount) || 0),
        0
    );
    const downPayment = Number(planForm.down_payment) || 0;
    const planTotal = Number(planForm.total_amount) || 0;
    const unallocatedAmount = Math.round((planTotal - downPayment - allocatedAmount) * 100) / 100;

    const applyChangeResult = async (data) => {
        await notifySuccess(data.message);
        await onChanged();
    };

    const shareDocument = async (event) => {
        event.preventDefault();
        setBusy(true);

        const payload = new FormData();
        payload.append("title", documentForm.title);
        payload.append("description", documentForm.description);
        payload.append("file", documentFile);

        try {
            const { data } = await api.post(
                `/patients/${patient.reg_number}/documents`,
                payload,
                { headers: { "Content-Type": "multipart/form-data" } }
            );
            setDocumentForm(emptyDocumentForm);
            setDocumentFile(null);
            event.target.reset();
            await applyChangeResult(data);
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const removeDocument = async (document) => {
        if (!(await confirmDelete(`shared document ${document.title}`))) return;

        setBusy(true);

        try {
            const { data } = await api.delete(
                `/patients/${patient.reg_number}/documents/${document.id}`
            );
            await applyChangeResult(data);
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const requestSignature = async (event) => {
        event.preventDefault();
        setBusy(true);

        const payload = {
            ...signatureForm,
            appointment_id: signatureForm.appointment_id || null,
        };

        try {
            const { data } = await api.post(
                `/patients/${patient.reg_number}/signatures`,
                payload
            );
            setSignatureForm(emptySignatureForm);
            await applyChangeResult(data);
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const updatePlanField = (key, value) => {
        setPlanForm((current) => ({ ...current, [key]: value }));
    };

    const updateInstallmentRow = (index, key, value) => {
        setPlanForm((current) => ({
            ...current,
            installments: current.installments.map((row, rowIndex) =>
                rowIndex === index ? { ...row, [key]: value } : row
            ),
        }));
    };

    const addInstallmentRow = () => {
        setPlanForm((current) => ({
            ...current,
            installments: [...current.installments, emptyInstallmentRow()],
        }));
    };

    const removeInstallmentRow = (index) => {
        setPlanForm((current) => ({
            ...current,
            installments: current.installments.filter((_, rowIndex) => rowIndex !== index),
        }));
    };

    const distributeBalance = () => {
        if (unallocatedAmount <= 0 || !planForm.installments.length) return;

        const perInstallment =
            Math.round((unallocatedAmount / planForm.installments.length) * 100) / 100;
        let remaining = unallocatedAmount;

        setPlanForm((current) => ({
            ...current,
            installments: current.installments.map((row, index) => {
                const amount = index === current.installments.length - 1
                    ? Math.round(remaining * 100) / 100
                    : perInstallment;
                remaining = Math.round((remaining - perInstallment) * 100) / 100;

                return { ...row, amount: String(amount) };
            }),
        }));
    };

    const createInstallmentPlan = async (event) => {
        event.preventDefault();
        setBusy(true);

        try {
            const { data } = await api.post(
                `/patients/${patient.reg_number}/installment-plans`,
                planForm
            );
            setPlanForm(emptyPlanForm());
            await applyChangeResult(data);
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const markInstallmentPaid = async (installment) => {
        setBusy(true);

        try {
            const { data } = await api.patch(
                `/patients/${patient.reg_number}/installments/${installment.id}`
            );
            await applyChangeResult(data);
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const appointmentLabel = (appointmentId) => {
        const appointment = appointments.find((item) => item.id === Number(appointmentId));

        return appointment
            ? `${formatDate(appointment.scheduled_at, true)} · ${appointment.service?.service_name ?? "Appointment"}`
            : "No linked appointment";
    };

    return (
        <div className="space-y-5">
            <div>
                <h3 className="font-display text-sm font-extrabold text-ink">
                    Patient portal sharing
                </h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                    Share paperwork, request digital signatures and manage payment plans. Changes appear in the patient portal immediately.
                </p>
            </div>

            <nav className="flex flex-wrap gap-2" aria-label="Patient portal management sections">
                {TABS.map(({ id, label, icon: Icon }) => (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={activeTab === id}
                        onClick={() => setActiveTab(id)}
                        className={`focus-ring inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-extrabold transition ${
                            activeTab === id
                                ? "border-accent-bright/60 bg-accent-soft/60 text-accent"
                                : "border-slate-200 text-slate-500 hover:text-ink"
                        }`}
                    >
                        <Icon className="size-4" />
                        {label}
                    </button>
                ))}
            </nav>

            {activeTab === "documents" && (
                <div className="space-y-5">
                    <form
                        id="portal-document-form"
                        onSubmit={shareDocument}
                        className="rounded-xl border border-slate-200 bg-paper/50 p-4"
                    >
                        <p className="mb-3 text-xs font-extrabold tracking-wide text-ink uppercase">
                            Share a document
                        </p>
                        <FormGrid>
                            <Field label="Title">
                                <input
                                    required
                                    maxLength={120}
                                    className={inputClass}
                                    value={documentForm.title}
                                    onChange={(event) => setDocumentForm((current) => ({ ...current, title: event.target.value }))}
                                />
                            </Field>
                            <Field label="File" hint="PDF, Word or image up to 10 MB.">
                                <input
                                    required
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                                    className={inputClass}
                                    onChange={(event) => setDocumentFile(event.target.files?.[0] ?? null)}
                                />
                            </Field>
                            <Field label="Description (optional)" className="sm:col-span-2">
                                <textarea
                                    rows={2}
                                    maxLength={1000}
                                    className={inputClass}
                                    value={documentForm.description}
                                    onChange={(event) => setDocumentForm((current) => ({ ...current, description: event.target.value }))}
                                />
                            </Field>
                        </FormGrid>
                        <div className="mt-4 flex justify-end">
                            <Button type="submit" size="sm" disabled={busy || !documentFile}>
                                <Plus className="size-4" /> Share with patient
                            </Button>
                        </div>
                    </form>

                    {documents.length ? (
                        <Table headers={["Document", "Shared", "Actions"]} dense>
                            {documents.map((document) => (
                                <tr key={document.id}>
                                    <td className="px-4 py-2">
                                        <p className="font-semibold text-ink">{document.title}</p>
                                        <p className="text-[11px] text-slate-500">
                                            {document.original_name} · {formatBytes(document.size_bytes)}
                                        </p>
                                    </td>
                                    <td className="px-4 py-2">
                                        {formatDate(document.created_at, true)}
                                        <p className="text-[11px] text-slate-500">by {document.uploaded_by}</p>
                                    </td>
                                    <td className="px-4 py-2">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            disabled={busy}
                                            onClick={() => removeDocument(document)}
                                        >
                                            <Trash2 className="size-4" /> Remove
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </Table>
                    ) : (
                        <EmptyState
                            title="No documents shared"
                            description="Upload a treatment plan, radiograph or instruction sheet for this patient."
                        />
                    )}
                </div>
            )}

            {activeTab === "signatures" && (
                <div className="space-y-5">
                    <form
                        id="portal-signature-form"
                        onSubmit={requestSignature}
                        className="rounded-xl border border-slate-200 bg-paper/50 p-4"
                    >
                        <p className="mb-3 text-xs font-extrabold tracking-wide text-ink uppercase">
                            Request a digital signature
                        </p>
                        <FormGrid>
                            <Field label="Document type">
                                <select
                                    className={inputClass}
                                    value={signatureForm.type}
                                    onChange={(event) => setSignatureForm((current) => ({ ...current, type: event.target.value }))}
                                >
                                    <option value="consent">Consent</option>
                                    <option value="treatment_plan">Treatment plan</option>
                                </select>
                            </Field>
                            <Field label="Title">
                                <input
                                    required
                                    maxLength={150}
                                    className={inputClass}
                                    value={signatureForm.title}
                                    onChange={(event) => setSignatureForm((current) => ({ ...current, title: event.target.value }))}
                                />
                            </Field>
                            <Field label="Related appointment (optional)" className="sm:col-span-2">
                                <select
                                    className={inputClass}
                                    value={signatureForm.appointment_id}
                                    onChange={(event) => setSignatureForm((current) => ({ ...current, appointment_id: event.target.value }))}
                                >
                                    <option value="">No linked appointment</option>
                                    {appointments.map((appointment) => (
                                        <option key={appointment.id} value={appointment.id}>
                                            {appointmentLabel(appointment.id)}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field label="Document content" className="sm:col-span-2">
                                <textarea
                                    required
                                    rows={5}
                                    maxLength={12000}
                                    className={inputClass}
                                    placeholder="Enter the consent or treatment plan text the patient must review."
                                    value={signatureForm.content}
                                    onChange={(event) => setSignatureForm((current) => ({ ...current, content: event.target.value }))}
                                />
                            </Field>
                        </FormGrid>
                        <div className="mt-4 flex justify-end">
                            <Button type="submit" size="sm" disabled={busy}>
                                <PenLine className="size-4" /> Send signature request
                            </Button>
                        </div>
                    </form>

                    {signatureRequests.length ? (
                        <Table headers={["Document", "Status", "Signed"]} dense>
                            {signatureRequests.map((document) => (
                                <tr key={document.id}>
                                    <td className="px-4 py-2">
                                        <p className="font-semibold text-ink">{document.title}</p>
                                        <p className="text-[11px] text-slate-500">
                                            {document.type === "treatment_plan" ? "Treatment plan" : "Consent"} · {appointmentLabel(document.appointment_id)}
                                        </p>
                                    </td>
                                    <td className="px-4 py-2">
                                        <StatusPill tone={statusTone(document.status)}>{document.status}</StatusPill>
                                    </td>
                                    <td className="px-4 py-2">
                                        {document.signed_name ? (
                                            <>
                                                <p className="font-semibold text-ink">{document.signed_name}</p>
                                                <p className="text-[11px] text-slate-500">{formatDate(document.signed_at, true)}</p>
                                            </>
                                        ) : (
                                            <span className="text-slate-400">Awaiting patient</span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </Table>
                    ) : (
                        <EmptyState
                            title="No signature requests"
                            description="Send a consent or treatment plan for the patient to sign from their portal."
                        />
                    )}
                </div>
            )}

            {activeTab === "installments" && (
                <div className="space-y-5">
                    <form
                        id="portal-installment-form"
                        onSubmit={createInstallmentPlan}
                        className="rounded-xl border border-slate-200 bg-paper/50 p-4"
                    >
                        <p className="mb-3 text-xs font-extrabold tracking-wide text-ink uppercase">
                            Create an installment plan
                        </p>
                        <FormGrid>
                            <Field label="Plan title">
                                <input
                                    required
                                    maxLength={120}
                                    className={inputClass}
                                    value={planForm.title}
                                    onChange={(event) => updatePlanField("title", event.target.value)}
                                />
                            </Field>
                            <Field label="Frequency">
                                <select
                                    className={inputClass}
                                    value={planForm.frequency}
                                    onChange={(event) => updatePlanField("frequency", event.target.value)}
                                >
                                    <option value="weekly">Weekly</option>
                                    <option value="biweekly">Bi-weekly</option>
                                    <option value="monthly">Monthly</option>
                                </select>
                            </Field>
                            <Field label="Total amount">
                                <input
                                    required
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    className={inputClass}
                                    value={planForm.total_amount}
                                    onChange={(event) => updatePlanField("total_amount", event.target.value)}
                                />
                            </Field>
                            <Field label="Down payment">
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className={inputClass}
                                    value={planForm.down_payment}
                                    onChange={(event) => updatePlanField("down_payment", event.target.value)}
                                />
                            </Field>
                            <Field label="Start date">
                                <input
                                    required
                                    type="date"
                                    className={inputClass}
                                    value={planForm.start_date}
                                    onChange={(event) => updatePlanField("start_date", event.target.value)}
                                />
                            </Field>
                            <Field label="Notes (optional)">
                                <input
                                    maxLength={1000}
                                    className={inputClass}
                                    value={planForm.notes}
                                    onChange={(event) => updatePlanField("notes", event.target.value)}
                                />
                            </Field>
                        </FormGrid>

                        <div className="mt-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-extrabold tracking-wide text-ink uppercase">
                                    Installments
                                </p>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className={`text-[11px] font-bold ${unallocatedAmount === 0 ? "text-emerald-600" : "text-amber-600"}`}>
                                        {formatMoney(unallocatedAmount)} unallocated
                                    </span>
                                    <Button type="button" size="sm" variant="secondary" onClick={distributeBalance} disabled={unallocatedAmount <= 0}>
                                        Distribute balance
                                    </Button>
                                    <Button type="button" size="sm" variant="secondary" onClick={addInstallmentRow}>
                                        <Plus className="size-4" /> Add installment
                                    </Button>
                                </div>
                            </div>
                            {planForm.installments.map((row, index) => (
                                <div key={index} className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[1fr,1fr,auto]">
                                    <Field label={`Due date ${index + 1}`}>
                                        <input
                                            required
                                            type="date"
                                            className={inputClass}
                                            value={row.due_date}
                                            onChange={(event) => updateInstallmentRow(index, "due_date", event.target.value)}
                                        />
                                    </Field>
                                    <Field label={`Amount ${index + 1}`}>
                                        <input
                                            required
                                            type="number"
                                            min="0.01"
                                            step="0.01"
                                            className={inputClass}
                                            value={row.amount}
                                            onChange={(event) => updateInstallmentRow(index, "amount", event.target.value)}
                                        />
                                    </Field>
                                    <div className="flex items-end justify-end">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            disabled={planForm.installments.length === 1}
                                            onClick={() => removeInstallmentRow(index)}
                                            aria-label={`Remove installment ${index + 1}`}
                                        >
                                            <Trash2 className="size-4" />
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="mt-4 flex justify-end">
                            <Button type="submit" size="sm" disabled={busy || planTotal <= 0 || unallocatedAmount !== 0}>
                                <Plus className="size-4" /> Create plan
                            </Button>
                        </div>
                    </form>

                    {installmentPlans.length ? (
                        <div className="space-y-4">
                            {installmentPlans.map((plan) => (
                                <div key={plan.id} className="rounded-xl border border-slate-200 bg-white p-4">
                                    <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <p className="font-display font-extrabold text-ink">{plan.title}</p>
                                            <p className="text-[11px] text-slate-500">
                                                {plan.plan_number} · {plan.frequency} · starts {formatDate(plan.start_date)}
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap gap-2 text-xs font-bold">
                                            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700">
                                                Paid {formatMoney(plan.paid_amount)}
                                            </span>
                                            <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-700">
                                                Balance {formatMoney(plan.balance_remaining)}
                                            </span>
                                        </div>
                                    </div>
                                    <Table headers={["Due date", "Amount", "Status", "Actions"]} dense>
                                        {(plan.items ?? []).map((installment) => (
                                            <tr key={installment.id}>
                                                <td className="px-4 py-2">{formatDate(installment.due_date)}</td>
                                                <td className="px-4 py-2">{formatMoney(installment.amount)}</td>
                                                <td className="px-4 py-2">
                                                    <StatusPill tone={statusTone(installment.status)}>{installment.status}</StatusPill>
                                                </td>
                                                <td className="px-4 py-2">
                                                    {installment.status === "paid" ? (
                                                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                                            <CalendarClock className="size-3.5" />
                                                            Paid {formatDate(installment.paid_at)}
                                                        </span>
                                                    ) : (
                                                        <Button
                                                            size="sm"
                                                            variant="secondary"
                                                            disabled={busy}
                                                            onClick={() => markInstallmentPaid(installment)}
                                                        >
                                                            Mark paid
                                                        </Button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </Table>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <EmptyState
                            title="No installment plans"
                            description="Create a payment plan and the patient will see its balance in their portal."
                        />
                    )}
                </div>
            )}
        </div>
    );
}
