import { useEffect, useState } from "react";
import { FileText, Receipt, RefreshCw } from "lucide-react";
import api from "../api/client";
import { useResource } from "../hooks/use-resource";
import {
    Button,
    EmptyState,
    ErrorBanner,
    Field,
    FormGrid,
    inputClass,
    LoadingState,
    Modal,
    PageHeader,
    Pagination,
    Panel,
    SearchInput,
    StatusPill,
    Table,
} from "../components/ui/crud";
import { errorMessage, formatDate, formatMoney } from "../utils/api";
import { notifyError, notifySuccess } from "../utils/alerts";

const emptyCheckout = {
    patient_reg_number: "",
    staff_emp_number: "",
    service_code: "",
    use_health_card: true,
    patient_paid: "",
    payment_method: "cash",
    next_appt_date: "",
};

export default function BillingPage() {
    const transactions = useResource("/transactions", { filters: { per_page: 20 } });
    const [catalog, setCatalog] = useState({ patients: [], services: [], doctors: [] });
    const [form, setForm] = useState(emptyCheckout);
    const [preview, setPreview] = useState(null);
    const [receipt, setReceipt] = useState(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        Promise.all([
            api.get("/patients", { params: { per_page: 100 } }),
            api.get("/catalog/services"),
            api.get("/catalog/doctors"),
        ])
            .then(([patients, services, doctors]) => {
                setCatalog({
                    patients: patients.data.data || [],
                    services: services.data,
                    doctors: doctors.data,
                });
            })
            .catch(() => setCatalog({ patients: [], services: [], doctors: [] }));
    }, []);

    const updateField = (key, value) => {
        setForm((current) => ({ ...current, [key]: value }));
    };

    const handlePreview = async () => {
        setBusy(true);
        try {
            const { data } = await api.post("/transactions/preview", {
                patient_reg_number: form.patient_reg_number,
                service_code: form.service_code,
                use_health_card: form.use_health_card,
            });
            setPreview(data);
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const handleCheckout = async () => {
        setBusy(true);
        try {
            const payload = {
                ...form,
                patient_paid: form.patient_paid === "" ? undefined : Number(form.patient_paid),
                next_appt_date: form.next_appt_date || undefined,
            };
            const { data } = await api.post("/transactions/checkout", payload);
            setReceipt(data.receipt);
            setPreview(null);
            setForm(emptyCheckout);
            await transactions.load();
            await notifySuccess(data.message);
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const openReceipt = async (transaction) => {
        try {
            const { data } = await api.get(`/transactions/${transaction.receipt_number}/receipt`);
            setReceipt(data);
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    return (
        <div>
            <PageHeader
                eyebrow="Point of sale"
                title="Billing & receipts"
                description="Preview the 80/20 Health Card split, then check out and issue a receipt."
                actions={
                    <Button variant="secondary" onClick={() => transactions.load()}>
                        <RefreshCw className="size-4" /> Refresh
                    </Button>
                }
            />

            <ErrorBanner message={transactions.error} onRetry={() => transactions.load()} />

            <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
                <Panel title="New consultation" description="Select a patient and service to preview the split.">
                    <FormGrid>
                        <Field label="Patient">
                            <select
                                className={inputClass}
                                value={form.patient_reg_number}
                                onChange={(event) => updateField("patient_reg_number", event.target.value)}
                            >
                                <option value="">Choose patient…</option>
                                {catalog.patients.map((patient) => (
                                    <option key={patient.reg_number} value={patient.reg_number}>
                                        {patient.full_name} · {patient.reg_number}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Service">
                            <select
                                className={inputClass}
                                value={form.service_code}
                                onChange={(event) => updateField("service_code", event.target.value)}
                            >
                                <option value="">Choose service…</option>
                                {catalog.services.map((service) => (
                                    <option key={service.service_code} value={service.service_code}>
                                        {service.service_name} · {formatMoney(service.effective_jmd_cost ?? service.base_cost)}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Practitioner">
                            <select
                                className={inputClass}
                                value={form.staff_emp_number}
                                onChange={(event) => updateField("staff_emp_number", event.target.value)}
                            >
                                <option value="">Choose practitioner…</option>
                                {catalog.doctors.map((doctor) => (
                                    <option key={doctor.emp_number} value={doctor.emp_number}>
                                        {doctor.full_name} · {doctor.specialisation}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Payment method">
                            <select
                                className={inputClass}
                                value={form.payment_method}
                                onChange={(event) => updateField("payment_method", event.target.value)}
                            >
                                <option value="cash">Cash</option>
                                <option value="card">Card</option>
                                <option value="transfer">Transfer</option>
                            </select>
                        </Field>
                        <Field label="Patient cash payment">
                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                className={inputClass}
                                value={form.patient_paid}
                                onChange={(event) => updateField("patient_paid", event.target.value)}
                                placeholder="Optional"
                            />
                        </Field>
                        <Field label="Next appointment">
                            <input
                                type="date"
                                className={inputClass}
                                value={form.next_appt_date}
                                onChange={(event) => updateField("next_appt_date", event.target.value)}
                            />
                        </Field>
                    </FormGrid>

                    <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
                        <input
                            type="checkbox"
                            className="focus-ring size-4 rounded border-slate-300 accent-accent"
                            checked={form.use_health_card}
                            onChange={(event) => updateField("use_health_card", event.target.checked)}
                        />
                        Apply Health Card coverage
                    </label>

                    <div className="mt-5 flex flex-wrap gap-2">
                        <Button variant="secondary" onClick={handlePreview} disabled={busy || !form.patient_reg_number || !form.service_code}>
                            Preview split
                        </Button>
                        <Button onClick={handleCheckout} disabled={busy || !preview || !form.staff_emp_number}>
                            Checkout & issue receipt
                        </Button>
                    </div>

                    {preview && (
                        <div className="accent-gradient-soft mt-5 rounded-xl border border-accent-bright/40 p-4 text-sm">
                            <p className="font-extrabold text-accent">{preview.service.service_name}</p>
                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                <span>Fee: <strong>{formatMoney(preview.service.effective_jmd_cost)}</strong></span>
                                <span>Insurance: <strong>{formatMoney(preview.breakdown.insurance_covered)}</strong></span>
                                <span>Patient pays: <strong>{formatMoney(preview.breakdown.patient_responsibility)}</strong></span>
                                <span>New card balance: <strong>{formatMoney(preview.breakdown.new_card_balance)}</strong></span>
                            </div>
                        </div>
                    )}
                </Panel>

                <Panel
                    title="Recent transactions"
                    actions={
                        <SearchInput
                            className="w-48"
                            placeholder="Filter receipts…"
                            value={transactions.filters.search ?? ""}
                            onChange={(search) => transactions.updateFilters({ search })}
                        />
                    }
                >
                    {transactions.loading ? (
                        <LoadingState />
                    ) : transactions.records.length ? (
                        <>
                            <Table headers={["Receipt", "Patient", "Amount", "Method", ""]} dense>
                                {transactions.records.map((transaction) => (
                                    <tr key={transaction.receipt_number} className="hover:bg-accent-soft/25">
                                        <td className="px-4 py-3 font-semibold text-ink">{transaction.receipt_number}</td>
                                        <td className="px-4 py-3">{transaction.patient?.full_name || "—"}</td>
                                        <td className="px-4 py-3">{formatMoney(transaction.amount_charged)}</td>
                                        <td className="px-4 py-3">
                                            <StatusPill tone="neutral">{transaction.payment_method || "—"}</StatusPill>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <button
                                                type="button"
                                                onClick={() => openReceipt(transaction)}
                                                className="focus-ring inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-accent hover:bg-accent-soft/60"
                                            >
                                                <FileText className="size-3.5" /> View
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                            <Pagination meta={transactions.meta} onPage={(page) => transactions.updateFilters({ page })} />
                        </>
                    ) : (
                        <EmptyState title="No receipts yet" description="Checkouts will appear here." />
                    )}
                </Panel>
            </div>

            <Modal
                open={Boolean(receipt)}
                onClose={() => setReceipt(null)}
                title={`Receipt ${receipt?.receipt_number || ""}`}
                description={receipt ? `${receipt.issued_at} · ${receipt.clinic_name}` : ""}
                footer={
                    <Button variant="secondary" onClick={() => window.print()}>
                        <Receipt className="size-4" /> Print receipt
                    </Button>
                }
            >
                {receipt && (
                    <div className="space-y-3 text-sm">
                        {[
                            ["Patient", `${receipt.patient_name} (${receipt.patient_reg_number})`],
                            ["Practitioner", receipt.doctor_name],
                            ["Service", receipt.type_of_appointment],
                            ["Fee charged", formatMoney(receipt.amount_charged)],
                            ["Insurance covered", formatMoney(receipt.insurance_covered)],
                            ["Patient paid", formatMoney(receipt.amount_paid)],
                            ["Balance", formatMoney(receipt.balance)],
                            ["Remaining card limit", formatMoney(receipt.remaining_card_limit)],
                            ["Next appointment", formatDate(receipt.next_appointment_date)],
                        ].map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-4 border-b border-slate-100 pb-2">
                                <span className="text-slate-500">{label}</span>
                                <strong className="text-right text-ink">{value}</strong>
                            </div>
                        ))}
                    </div>
                )}
            </Modal>
        </div>
    );
}
