import { useCallback, useEffect, useState } from "react";
import { Calculator, Plus, RefreshCw, Save, Send, Trash2, X } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useResource } from "../hooks/use-resource";
import {
    Button,
    EmptyState,
    ErrorBanner,
    Field,
    FormGrid,
    inputClass,
    LoadingState,
    PageHeader,
    Panel,
    StatusPill,
    Table,
} from "../components/ui/crud";
import { errorMessage, formatDate, formatMoney } from "../utils/api";
import { confirmDelete, notifyError, notifySuccess } from "../utils/alerts";

const today = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const humanize = (key) =>
    String(key)
        .replace(/_/g, " ")
        .replace(/\b\w/g, (character) => character.toUpperCase());

const levelTone = (level) => {
    if (level === "escalation") return "danger";
    if (level === "follow_up") return "warning";
    return "soft";
};

const emptyEstimateForm = {
    patient_reg_number: "",
    title: "",
    use_health_card: true,
    items: [{ service_code: "", quantity: 1 }],
};

export default function BillingIntelligencePage() {
    const { hasPermission } = useAuth();
    const canManageBilling = hasPermission("billing") || hasPermission("*");

    const [asOf, setAsOf] = useState(today);
    const [aging, setAging] = useState(null);
    const [agingLoading, setAgingLoading] = useState(true);
    const [agingError, setAgingError] = useState(null);

    const [catalog, setCatalog] = useState({ patients: [], services: [] });
    const [form, setForm] = useState(emptyEstimateForm);
    const [simulation, setSimulation] = useState(null);
    const [simulating, setSimulating] = useState(false);
    const [savingEstimate, setSavingEstimate] = useState(false);

    const estimates = useResource("/billing/estimates");

    const [level, setLevel] = useState("");
    const [reminders, setReminders] = useState([]);
    const [remindersLoading, setRemindersLoading] = useState(true);
    const [remindersError, setRemindersError] = useState(null);
    const [reminderChannel, setReminderChannel] = useState("sms");
    const [selectedReminders, setSelectedReminders] = useState([]);
    const [dispatching, setDispatching] = useState(false);

    const loadAging = useCallback(async () => {
        setAgingLoading(true);
        setAgingError(null);

        try {
            const { data } = await api.get("/billing/aging", {
                params: asOf ? { as_of: asOf } : {},
            });
            setAging(data);
        } catch (error) {
            setAgingError(errorMessage(error));
        } finally {
            setAgingLoading(false);
        }
    }, [asOf]);

    const loadReminders = useCallback(async () => {
        setRemindersLoading(true);
        setRemindersError(null);

        try {
            const { data } = await api.get("/billing/reminders", {
                params: level ? { level } : {},
            });
            setReminders(Array.isArray(data) ? data : []);
        } catch (error) {
            setRemindersError(errorMessage(error));
        } finally {
            setRemindersLoading(false);
        }
    }, [level]);

    useEffect(() => {
        void loadAging();
    }, [loadAging]);

    useEffect(() => {
        void loadReminders();
    }, [loadReminders]);

    useEffect(() => {
        Promise.all([
            api.get("/patients", { params: { per_page: 100 } }),
            api.get("/catalog/services"),
        ])
            .then(([patients, services]) => {
                setCatalog({
                    patients: patients.data.data || [],
                    services: services.data || [],
                });
            })
            .catch(() => setCatalog({ patients: [], services: [] }));
    }, []);

    const updateField = (key, value) => {
        setForm((current) => ({ ...current, [key]: value }));
    };

    const updateItem = (index, key, value) => {
        setForm((current) => ({
            ...current,
            items: current.items.map((item, itemIndex) =>
                itemIndex === index ? { ...item, [key]: value } : item
            ),
        }));
    };

    const addItem = () => {
        setForm((current) => ({
            ...current,
            items: [...current.items, { service_code: "", quantity: 1 }],
        }));
    };

    const removeItem = (index) => {
        setForm((current) => ({
            ...current,
            items: current.items.filter((_, itemIndex) => itemIndex !== index),
        }));
    };

    const handleSimulate = async () => {
        if (!form.patient_reg_number) {
            await notifyError("Choose a patient before simulating an estimate.");
            return;
        }

        const items = form.items
            .filter((item) => item.service_code && Number(item.quantity) >= 1)
            .map((item) => ({
                service_code: item.service_code,
                quantity: Number(item.quantity),
            }));

        if (!items.length) {
            await notifyError("Add at least one service line with a valid quantity.");
            return;
        }

        setSimulating(true);

        try {
            const { data } = await api.post("/billing/estimates/simulate", {
                patient_reg_number: form.patient_reg_number,
                items,
                use_health_card: form.use_health_card,
            });

            setSimulation({
                ...data,
                items,
                patient_reg_number: form.patient_reg_number,
                use_health_card: form.use_health_card,
            });
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setSimulating(false);
        }
    };

    const handleSaveEstimate = async () => {
        if (!simulation) return;

        const patient = catalog.patients.find(
            (candidate) => candidate.reg_number === simulation.patient_reg_number
        );
        const title = form.title.trim()
            || `Estimate for ${patient?.full_name || simulation.patient_reg_number}`;

        setSavingEstimate(true);

        try {
            const { data } = await api.post("/billing/estimates", {
                patient_reg_number: simulation.patient_reg_number,
                title,
                payload: {
                    items: simulation.items,
                    use_health_card: simulation.use_health_card,
                    lines: simulation.lines,
                    breakdown: simulation.breakdown,
                },
                subtotal: simulation.subtotal,
                insurance_estimate: Number(simulation.breakdown?.insurance_covered ?? 0),
                patient_responsibility: Number(simulation.breakdown?.patient_responsibility ?? 0),
            });

            await notifySuccess(data.message);
            await estimates.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setSavingEstimate(false);
        }
    };

    const handleDeleteEstimate = async (estimate) => {
        if (!(await confirmDelete(`estimate "${estimate.title}"`))) return;

        try {
            const { data } = await api.delete(`/billing/estimates/${estimate.id}`);
            await notifySuccess(data.message);
            await estimates.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const changeLevel = (nextLevel) => {
        setLevel(nextLevel);
        setSelectedReminders([]);
    };

    const visibleRegNumbers = reminders.map((reminder) => reminder.patient_reg_number);
    const allRemindersSelected = visibleRegNumbers.length > 0
        && visibleRegNumbers.every((regNumber) => selectedReminders.includes(regNumber));

    const toggleAllReminders = () => {
        setSelectedReminders((current) => allRemindersSelected
            ? current.filter((regNumber) => !visibleRegNumbers.includes(regNumber))
            : Array.from(new Set([...current, ...visibleRegNumbers])));
    };

    const toggleReminder = (regNumber) => {
        setSelectedReminders((current) => current.includes(regNumber)
            ? current.filter((selected) => selected !== regNumber)
            : [...current, regNumber]);
    };

    const handleDispatch = async () => {
        if (!selectedReminders.length) {
            await notifyError("Select at least one patient to dispatch reminders.");
            return;
        }

        setDispatching(true);

        try {
            const { data } = await api.post("/billing/reminders/dispatch", {
                patient_reg_numbers: selectedReminders,
                channel: reminderChannel,
            });
            await notifySuccess(data.message);
            setSelectedReminders([]);
            await loadReminders();
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setDispatching(false);
        }
    };

    const refreshAll = () => {
        void loadAging();
        void loadReminders();
        void estimates.load();
    };

    const breakdownEntries = Object.entries(simulation?.breakdown || {}).filter(
        ([, value]) => value !== null && value !== "" && Number.isFinite(Number(value))
    );

    return (
        <div>
            <PageHeader
                eyebrow="Revenue operations"
                title="Billing intelligence"
                description="Track receivable aging, model Health Card fee splits before checkout, and dispatch balance reminders in bulk."
                actions={
                    <Button variant="secondary" onClick={refreshAll}>
                        <RefreshCw className="size-4" /> Refresh
                    </Button>
                }
            />

            <Panel
                title="Accounts receivable aging"
                description="Balances grouped by age, using unpaid transaction balances as at the selected date."
                actions={
                    <input
                        type="date"
                        aria-label="Aging as of date"
                        className={`${inputClass} w-40`}
                        value={asOf}
                        onChange={(event) => setAsOf(event.target.value)}
                    />
                }
            >
                <ErrorBanner message={agingError} onRetry={() => void loadAging()} />

                {agingLoading ? (
                    <LoadingState label="Loading aging report…" />
                ) : !aging ? (
                    <EmptyState title="Aging report unavailable" description="Try loading the report again." />
                ) : (
                    <>
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                            {[
                                { label: "Total outstanding", value: aging.summary?.total_outstanding, highlight: true },
                                { label: "Current", value: aging.summary?.current },
                                { label: "30–59 days", value: aging.summary?.days_30 },
                                { label: "60–89 days", value: aging.summary?.days_60 },
                                { label: "90+ days", value: aging.summary?.days_90_plus },
                            ].map((card) => (
                                <div
                                    key={card.label}
                                    className={`rounded-2xl border p-4 ${
                                        card.highlight
                                            ? "accent-gradient border-transparent text-white shadow-xs"
                                            : "border-slate-200/80 bg-white/90"
                                    }`}
                                >
                                    <p className={`text-[11px] font-extrabold tracking-[0.12em] uppercase ${card.highlight ? "text-white/80" : "text-slate-500"}`}>
                                        {card.label}
                                    </p>
                                    <p className="font-display mt-2 text-xl font-extrabold">
                                        {formatMoney(card.value)}
                                    </p>
                                </div>
                            ))}
                        </div>

                        <p className="mt-4 text-xs font-semibold text-slate-500">
                            As at {aging.as_of} · {aging.patients?.length || 0} patient balances
                        </p>

                        <div className="mt-3">
                            {aging.patients?.length ? (
                                <Table headers={["Patient", "Reg. number", "Total", "Current", "30–59 days", "60–89 days", "90+ days", "Oldest"]} dense>
                                    {aging.patients.map((patient) => (
                                        <tr
                                            key={patient.patient_reg_number}
                                            className={`hover:bg-accent-soft/25 ${patient.oldest_days >= 90 ? "bg-rose-50/60" : ""}`}
                                        >
                                            <td className="px-4 py-3 font-semibold text-ink">{patient.patient_name}</td>
                                            <td className="px-4 py-3 text-slate-500">{patient.patient_reg_number}</td>
                                            <td className="px-4 py-3 font-extrabold text-ink">{formatMoney(patient.total_balance)}</td>
                                            <td className="px-4 py-3">{formatMoney(patient.buckets?.current)}</td>
                                            <td className="px-4 py-3">{formatMoney(patient.buckets?.days_30)}</td>
                                            <td className="px-4 py-3">{formatMoney(patient.buckets?.days_60)}</td>
                                            <td className="px-4 py-3">{formatMoney(patient.buckets?.days_90_plus)}</td>
                                            <td className="px-4 py-3">
                                                <StatusPill tone={patient.oldest_days >= 90 ? "danger" : patient.oldest_days >= 30 ? "warning" : "neutral"}>
                                                    {patient.oldest_days} days
                                                </StatusPill>
                                            </td>
                                        </tr>
                                    ))}
                                </Table>
                            ) : (
                                <EmptyState title="No outstanding balances" description="Nothing to collect for this as-at date." />
                            )}
                        </div>
                    </>
                )}
            </Panel>

            <div className="mt-6 grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
                <Panel
                    title="Estimate simulator"
                    description="Model a multi-service fee and its Health Card split without creating a transaction."
                >
                    <FormGrid>
                        <Field label="Patient">
                            <select
                                required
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
                        <Field label="Estimate title" hint="Optional — a patient-based title is used when blank.">
                            <input
                                className={inputClass}
                                value={form.title}
                                onChange={(event) => updateField("title", event.target.value)}
                                placeholder="e.g. Root canal quote"
                            />
                        </Field>
                    </FormGrid>

                    <div className="mt-5">
                        <p className="mb-2 text-xs font-bold text-slate-700">Service lines</p>
                        <div className="space-y-2">
                            {form.items.map((item, index) => (
                                <div
                                    key={index}
                                    className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_5rem_2.5rem]"
                                >
                                    <select
                                        required
                                        aria-label={`Service ${index + 1}`}
                                        className={inputClass}
                                        value={item.service_code}
                                        onChange={(event) => updateItem(index, "service_code", event.target.value)}
                                    >
                                        <option value="">Choose service…</option>
                                        {catalog.services.map((service) => (
                                            <option key={service.service_code} value={service.service_code}>
                                                {service.service_name} · {formatMoney(service.effective_jmd_cost ?? service.base_cost)}
                                            </option>
                                        ))}
                                    </select>
                                    <input
                                        type="number"
                                        min="1"
                                        step="1"
                                        aria-label={`Quantity for service ${index + 1}`}
                                        className={inputClass}
                                        value={item.quantity}
                                        onChange={(event) => updateItem(index, "quantity", event.target.value)}
                                    />
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Remove service ${index + 1}`}
                                        disabled={form.items.length === 1}
                                        onClick={() => removeItem(index)}
                                    >
                                        <X className="size-4" />
                                    </Button>
                                </div>
                            ))}
                        </div>
                        <Button variant="secondary" size="sm" className="mt-3" onClick={addItem}>
                            <Plus className="size-3.5" /> Add service line
                        </Button>
                    </div>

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
                        <Button variant="secondary" onClick={() => void handleSimulate()} disabled={simulating}>
                            <Calculator className="size-4" /> {simulating ? "Simulating…" : "Simulate estimate"}
                        </Button>
                        <Button
                            onClick={() => void handleSaveEstimate()}
                            disabled={!canManageBilling || !simulation || savingEstimate}
                        >
                            <Save className="size-4" /> {savingEstimate ? "Saving…" : "Save estimate"}
                        </Button>
                        {!canManageBilling && (
                            <span className="self-center text-xs text-slate-500">Billing permission required to save.</span>
                        )}
                    </div>

                    {simulation && (
                        <div className="accent-gradient-soft mt-5 rounded-xl border border-accent-bright/40 p-4 text-sm">
                            <p className="font-extrabold text-accent">Simulation result</p>
                            <p className="mt-0.5 text-xs text-slate-600">
                                {simulation.lines?.length || 0} service line(s) · Health Card {simulation.use_health_card ? "applied" : "not applied"}
                            </p>

                            <div className="mt-3">
                                <Table headers={["Service", "Qty", "Unit cost", "Line total"]} dense>
                                    {simulation.lines?.map((line, index) => (
                                        <tr key={`${line.service_code}-${index}`}>
                                            <td className="px-4 py-2 font-semibold text-ink">{line.service_name}</td>
                                            <td className="px-4 py-2">{line.quantity}</td>
                                            <td className="px-4 py-2">{formatMoney(line.unit_cost)}</td>
                                            <td className="px-4 py-2 font-bold">{formatMoney(line.line_total)}</td>
                                        </tr>
                                    ))}
                                </Table>
                            </div>

                            <div className="mt-4 grid gap-2 sm:grid-cols-2">
                                <div className="flex justify-between gap-3 border-b border-accent-bright/30 pb-2">
                                    <span className="text-slate-600">Subtotal</span>
                                    <strong className="text-ink">{formatMoney(simulation.subtotal)}</strong>
                                </div>
                                {breakdownEntries.map(([key, value]) => (
                                    <div key={key} className="flex justify-between gap-3 border-b border-accent-bright/30 pb-2">
                                        <span className="text-slate-600">{humanize(key)}</span>
                                        <strong className="text-ink">{formatMoney(value)}</strong>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </Panel>

                <Panel
                    title="Saved estimates"
                    description="Previously modelled quotes, available for follow-up conversations."
                >
                    <ErrorBanner message={estimates.error} onRetry={() => estimates.load()} />

                    {estimates.loading ? (
                        <LoadingState label="Loading estimates…" />
                    ) : estimates.records.length ? (
                        <Table headers={["Title", "Patient", "Subtotal", "Insurance", "Patient pays", "Created", ""]} dense>
                            {estimates.records.map((estimate) => (
                                <tr key={estimate.id} className="hover:bg-accent-soft/25">
                                    <td className="px-4 py-3 font-semibold text-ink">{estimate.title}</td>
                                    <td className="px-4 py-3">
                                        {estimate.patient?.full_name || estimate.patient_reg_number}
                                    </td>
                                    <td className="px-4 py-3 font-bold">{formatMoney(estimate.subtotal)}</td>
                                    <td className="px-4 py-3">{formatMoney(estimate.insurance_estimate)}</td>
                                    <td className="px-4 py-3">{formatMoney(estimate.patient_responsibility)}</td>
                                    <td className="px-4 py-3 text-slate-500">{formatDate(estimate.created_at, true)}</td>
                                    <td className="px-4 py-3 text-right">
                                        <button
                                            type="button"
                                            onClick={() => void handleDeleteEstimate(estimate)}
                                            disabled={!canManageBilling}
                                            aria-label={`Delete ${estimate.title}`}
                                            className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                                        >
                                            <Trash2 className="size-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </Table>
                    ) : (
                        <EmptyState title="No saved estimates" description="Simulate a fee and save it to build a quote library." />
                    )}
                </Panel>
            </div>

            <div className="mt-6">
                <Panel
                    title="Balance reminders"
                    description="Escalation list with suggested messages. Duplicate reminders sent within 24 hours are skipped by the server."
                    actions={
                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                aria-label="Filter reminders by level"
                                className={`${inputClass} w-auto min-w-36`}
                                value={level}
                                onChange={(event) => changeLevel(event.target.value)}
                            >
                                <option value="">All levels</option>
                                <option value="reminder">Reminder</option>
                                <option value="follow_up">Follow-up</option>
                                <option value="escalation">Escalation</option>
                            </select>
                            {canManageBilling && (
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={toggleAllReminders}
                                    disabled={!reminders.length}
                                >
                                    {allRemindersSelected ? "Clear selection" : "Select all visible"}
                                </Button>
                            )}
                        </div>
                    }
                >
                    <ErrorBanner message={remindersError} onRetry={() => void loadReminders()} />

                    {remindersLoading ? (
                        <LoadingState label="Loading reminders…" />
                    ) : reminders.length ? (
                        <>
                            <Table headers={["", "Patient", "Contact", "Balance", "Days since visit", "Level", "Suggested message"]} dense>
                                {reminders.map((reminder) => (
                                    <tr key={reminder.patient_reg_number} className="hover:bg-accent-soft/25">
                                        <td className="px-4 py-3">
                                            <input
                                                type="checkbox"
                                                aria-label={`Select ${reminder.patient_name}`}
                                                className="focus-ring size-4 rounded border-slate-300 accent-accent"
                                                disabled={!canManageBilling}
                                                checked={selectedReminders.includes(reminder.patient_reg_number)}
                                                onChange={() => toggleReminder(reminder.patient_reg_number)}
                                            />
                                        </td>
                                        <td className="px-4 py-3">
                                            <p className="font-semibold text-ink">{reminder.patient_name}</p>
                                            <p className="text-slate-500">{reminder.patient_reg_number}</p>
                                        </td>
                                        <td className="px-4 py-3">{reminder.contact_number || "—"}</td>
                                        <td className="px-4 py-3 font-bold">{formatMoney(reminder.outstanding_balance)}</td>
                                        <td className="px-4 py-3">{reminder.days_since_visit ?? "No visit"}</td>
                                        <td className="px-4 py-3">
                                            <StatusPill tone={levelTone(reminder.level)}>
                                                {(reminder.level || "reminder").replace("_", " ")}
                                            </StatusPill>
                                        </td>
                                        <td className="max-w-md px-4 py-3 text-slate-600">
                                            <p className="truncate" title={reminder.suggested_message || ""}>
                                                {reminder.suggested_message || "—"}
                                            </p>
                                        </td>
                                    </tr>
                                ))}
                            </Table>

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-paper/60 px-4 py-3">
                                <p className="text-xs font-semibold text-slate-600">
                                    {selectedReminders.length} patient(s) selected
                                </p>
                                <div className="flex flex-wrap items-center gap-2">
                                    <select
                                        aria-label="Reminder channel"
                                        className={`${inputClass} w-auto min-w-28`}
                                        value={reminderChannel}
                                        disabled={!canManageBilling}
                                        onChange={(event) => setReminderChannel(event.target.value)}
                                    >
                                        <option value="sms">SMS</option>
                                        <option value="email">Email</option>
                                    </select>
                                    <Button
                                        size="sm"
                                        onClick={() => void handleDispatch()}
                                        disabled={!canManageBilling || !selectedReminders.length || dispatching}
                                    >
                                        <Send className="size-3.5" /> {dispatching ? "Dispatching…" : "Dispatch reminders"}
                                    </Button>
                                </div>
                            </div>
                        </>
                    ) : (
                        <EmptyState title="No patients to remind" description="Try changing the level filter above." />
                    )}
                </Panel>
            </div>
        </div>
    );
}
