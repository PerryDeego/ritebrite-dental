import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ClipboardList,
    FilePlus2,
    FileText,
    Plus,
    RefreshCw,
    Send,
    Stethoscope,
} from "lucide-react";
import api from "../../api/client";
import { useAuth } from "../../context/AuthContext";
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
    Panel,
    SearchInput,
    StatusPill,
    Table,
} from "../../components/ui/crud";
import { errorMessage, formatDate, formatMoney } from "../../utils/api";
import { notifyError, notifySuccess } from "../../utils/alerts";

const EMPTY_PLAN_FORM = {
    title: "",
    description: "",
    items: [{ service_code: "", description: "", quantity: 1, unit_cost: 0 }],
};

const EMPTY_INSTRUCTION_FORM = {
    appointment_id: "",
    title: "",
    body: "",
    send_now: true,
};

function formatWhen(value) {
    if (!value) return "—";
    return formatDate(String(value).replace(" ", "T"), true);
}

function pretty(value) {
    const text = String(value || "").replace(/_/g, " ");
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : "—";
}

function planTone(status) {
    switch (String(status).toLowerCase()) {
        case "approved":
            return "success";
        case "declined":
            return "danger";
        case "sent":
            return "soft";
        default:
            return "warning";
    }
}

export default function CarePlanPage() {
    const { hasRole } = useAuth();
    const canManage = hasRole("admin_hr", "front_desk");

    const [patients, setPatients] = useState([]);
    const [services, setServices] = useState([]);
    const [catalogError, setCatalogError] = useState("");
    const [patientQuery, setPatientQuery] = useState("");
    const [selectedReg, setSelectedReg] = useState("");
    const patientLoadGeneration = useRef(0);

    const [plans, setPlans] = useState([]);
    const [instructions, setInstructions] = useState([]);
    const [appointments, setAppointments] = useState([]);
    const [loadingPatient, setLoadingPatient] = useState(false);
    const [patientError, setPatientError] = useState("");

    const [planModalOpen, setPlanModalOpen] = useState(false);
    const [planForm, setPlanForm] = useState(EMPTY_PLAN_FORM);
    const [instructionModalOpen, setInstructionModalOpen] = useState(false);
    const [instructionForm, setInstructionForm] = useState(EMPTY_INSTRUCTION_FORM);
    const [saving, setSaving] = useState(false);
    const [sendingPlanId, setSendingPlanId] = useState(null);

    const loadCatalog = useCallback(async () => {
        setCatalogError("");

        try {
            const [patientResponse, serviceResponse] = await Promise.all([
                api.get("/patients", { params: { per_page: 100 } }),
                api.get("/catalog/services"),
            ]);

            setPatients(Array.isArray(patientResponse.data?.data) ? patientResponse.data.data : []);
            setServices(
                Array.isArray(serviceResponse.data)
                    ? serviceResponse.data
                    : Array.isArray(serviceResponse.data?.data)
                        ? serviceResponse.data.data
                        : []
            );
        } catch (error) {
            setCatalogError(errorMessage(error));
        }
    }, []);

    const loadPatientData = useCallback(async (regNumber) => {
        const generation = ++patientLoadGeneration.current;

        if (!regNumber) {
            setPlans([]);
            setInstructions([]);
            setAppointments([]);
            setPatientError("");
            setLoadingPatient(false);
            return;
        }

        setLoadingPatient(true);
        setPatientError("");

        const [plansResult, instructionsResult, appointmentsResult] = await Promise.allSettled([
            api.get(`/patients/${encodeURIComponent(regNumber)}/treatment-plans`),
            api.get(`/patients/${encodeURIComponent(regNumber)}/post-op-instructions`),
            api.get("/appointments"),
        ]);

        if (generation !== patientLoadGeneration.current) {
            return;
        }

        const failures = [];

        if (plansResult.status === "fulfilled") {
            const patient = plansResult.value.data;
            setPlans(Array.isArray(patient?.treatmentPlans) ? patient.treatmentPlans : []);
        } else {
            setPlans([]);
            failures.push(errorMessage(plansResult.reason, "Could not load treatment plans."));
        }

        if (instructionsResult.status === "fulfilled") {
            const rows = instructionsResult.value.data;
            setInstructions(Array.isArray(rows) ? rows : Array.isArray(rows?.data) ? rows.data : []);
        } else {
            setInstructions([]);
            failures.push(errorMessage(instructionsResult.reason, "Could not load instructions."));
        }

        if (appointmentsResult.status === "fulfilled") {
            const rows = appointmentsResult.value.data;
            const allAppointments = Array.isArray(rows) ? rows : Array.isArray(rows?.data) ? rows.data : [];
            setAppointments(allAppointments.filter((item) => item.patient_reg_number === regNumber));
        } else {
            setAppointments([]);
            failures.push(errorMessage(appointmentsResult.reason, "Could not load appointments."));
        }

        if (failures.length) {
            setPatientError(failures.join(" "));
        }

        setLoadingPatient(false);
    }, []);

    useEffect(() => {
        void loadCatalog();
    }, [loadCatalog]);

    useEffect(() => {
        if (!selectedReg && patients.length) {
            setSelectedReg(patients[0].reg_number);
        }
    }, [patients, selectedReg]);

    useEffect(() => {
        void loadPatientData(selectedReg);
    }, [selectedReg, loadPatientData]);

    const visiblePatients = useMemo(() => {
        const query = patientQuery.trim().toLowerCase();
        if (!query) return patients;

        return patients.filter((patient) => {
            if (patient.reg_number === selectedReg) return true;
            return [patient.full_name, patient.reg_number, patient.phone_number]
                .filter(Boolean)
                .some((value) => String(value).toLowerCase().includes(query));
        });
    }, [patients, patientQuery, selectedReg]);

    const selectedPatient = patients.find((patient) => patient.reg_number === selectedReg);

    const newPlanItem = () => ({
        service_code: "",
        description: "",
        quantity: 1,
        unit_cost: 0,
    });

    const updatePlanItem = (index, key, value) => {
        setPlanForm((current) => ({
            ...current,
            items: current.items.map((item, itemIndex) =>
                itemIndex === index ? { ...item, [key]: value } : item
            ),
        }));
    };

    const choosePlanService = (index, serviceCode) => {
        const service = services.find((item) => item.service_code === serviceCode);

        setPlanForm((current) => ({
            ...current,
            items: current.items.map((item, itemIndex) =>
                itemIndex === index
                    ? {
                          ...item,
                          service_code: serviceCode,
                          description: service?.service_name || "",
                          unit_cost: Number(service?.effective_jmd_cost ?? 0),
                      }
                    : item
            ),
        }));
    };

    const planPreviewTotal = planForm.items.reduce(
        (total, item) => total + (Number(item.quantity) || 0) * (Number(item.unit_cost) || 0),
        0
    );

    const openPlanModal = () => {
        setPlanForm({ ...EMPTY_PLAN_FORM, items: [newPlanItem()] });
        setPlanModalOpen(true);
    };

    const openInstructionModal = () => {
        setInstructionForm(EMPTY_INSTRUCTION_FORM);
        setInstructionModalOpen(true);
    };

    const handleCreatePlan = async (event) => {
        event.preventDefault();
        if (!selectedReg) return;

        setSaving(true);

        try {
            const { data } = await api.post(`/patients/${encodeURIComponent(selectedReg)}/treatment-plans`, {
                title: planForm.title.trim(),
                description: planForm.description.trim() || null,
                items: planForm.items.map((item) => ({
                    service_code: item.service_code,
                    description: item.description.trim() || null,
                    quantity: Number(item.quantity),
                    unit_cost: Number(item.unit_cost),
                })),
            });

            await notifySuccess(data.message || "Treatment plan created.");
            setPlanModalOpen(false);
            await loadPatientData(selectedReg);
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    const handleSendPlan = async (plan) => {
        setSendingPlanId(plan.id);

        try {
            const { data } = await api.patch(`/treatment-plans/${plan.id}/send`);
            await notifySuccess(data.message || "Treatment plan sent.");
            await loadPatientData(selectedReg);
        } catch (error) {
            await notifyError(errorMessage(error, "Only draft plans can be sent."));
        } finally {
            setSendingPlanId(null);
        }
    };

    const handleCreateInstruction = async (event) => {
        event.preventDefault();
        if (!selectedReg) return;

        setSaving(true);

        try {
            const { data } = await api.post(
                `/patients/${encodeURIComponent(selectedReg)}/post-op-instructions`,
                {
                    appointment_id: instructionForm.appointment_id
                        ? Number(instructionForm.appointment_id)
                        : null,
                    title: instructionForm.title.trim(),
                    body: instructionForm.body.trim(),
                    send_now: Boolean(instructionForm.send_now),
                }
            );

            await notifySuccess(data.message || "Post-operative instructions saved.");
            setInstructionModalOpen(false);
            await loadPatientData(selectedReg);
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-5">
            <PageHeader
                eyebrow="Patient care"
                title="Care plans & instructions"
                description="Build costed treatment plans, send them to the portal and issue post-operative guidance."
                actions={
                    <Button variant="secondary" onClick={() => void Promise.all([loadCatalog(), loadPatientData(selectedReg)])}>
                        <RefreshCw className="size-4" /> Refresh
                    </Button>
                }
            />

            <Panel
                title="Patient"
                description="Search the directory, then review that patient's care plan."
                actions={
                    <div className="flex flex-wrap gap-2">
                        {canManage && selectedReg && (
                            <>
                                <Button
                                    variant="secondary"
                                    onClick={openInstructionModal}
                                >
                                    <FileText className="size-4" /> Add instruction
                                </Button>
                                <Button onClick={openPlanModal}>
                                    <FilePlus2 className="size-4" /> New plan
                                </Button>
                            </>
                        )}
                    </div>
                }
            >
                {catalogError && <ErrorBanner message={catalogError} onRetry={() => void loadCatalog()} />}

                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Search patients">
                        <SearchInput
                            value={patientQuery}
                            onChange={setPatientQuery}
                            placeholder="Name, registration or phone…"
                        />
                    </Field>
                    <Field label="Selected patient">
                        <select
                            className={inputClass}
                            value={selectedReg}
                            onChange={(event) => setSelectedReg(event.target.value)}
                        >
                            <option value="">Choose patient…</option>
                            {visiblePatients.map((patient) => (
                                <option key={patient.reg_number} value={patient.reg_number}>
                                    {patient.full_name} · {patient.reg_number}
                                </option>
                            ))}
                        </select>
                    </Field>
                </div>

                {selectedPatient && (
                    <div className="mt-4 flex flex-wrap gap-3 rounded-xl bg-accent-soft/40 px-4 py-3 text-xs text-slate-600">
                        <span><strong className="text-ink">{selectedPatient.full_name}</strong></span>
                        <span>Reg: {selectedPatient.reg_number}</span>
                        <span>Phone: {selectedPatient.phone_number || "—"}</span>
                        <span>
                            Balance: {formatMoney(selectedPatient.outstanding_balance ?? 0)}
                        </span>
                        <span>Allergies: {selectedPatient.allergies || "None recorded"}</span>
                    </div>
                )}
            </Panel>

            {patientError && (
                <ErrorBanner message={patientError} onRetry={() => void loadPatientData(selectedReg)} />
            )}

            {loadingPatient ? (
                <Panel>
                    <LoadingState label="Loading care plan…" />
                </Panel>
            ) : !selectedReg ? (
                <Panel>
                    <EmptyState
                        title="Choose a patient"
                        description="Select a patient above to review their treatment plans and instructions."
                    />
                </Panel>
            ) : (
                <div className="space-y-5">
                    <Panel
                        title="Treatment plans"
                        description={`${plans.length} ${plans.length === 1 ? "plan" : "plans"} on file.`}
                        actions={
                            canManage && (
                                <Button variant="secondary" size="sm" onClick={openPlanModal}>
                                    <Plus className="size-4" /> New plan
                                </Button>
                            )
                        }
                    >
                        {plans.length ? (
                            <div className="space-y-4">
                                {plans.map((plan) => (
                                    <article
                                        key={plan.id}
                                        className="rounded-xl border border-slate-200 bg-paper/40 p-4"
                                    >
                                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-mono text-[11px] font-bold tracking-wide text-accent">
                                                        {plan.plan_number}
                                                    </span>
                                                    <StatusPill tone={planTone(plan.status)}>
                                                        {pretty(plan.status)}
                                                    </StatusPill>
                                                </div>
                                                <h3 className="font-display mt-1 text-base font-extrabold text-ink">
                                                    {plan.title}
                                                </h3>
                                                {plan.description && (
                                                    <p className="mt-1 text-sm text-slate-600">{plan.description}</p>
                                                )}
                                                <p className="mt-2 text-xs text-slate-500">
                                                    Sent: {plan.sent_at ? formatWhen(plan.sent_at) : "Not sent"}
                                                </p>
                                            </div>
                                            <div className="flex shrink-0 flex-col items-end gap-2">
                                                <span className="font-display text-lg font-extrabold text-ink">
                                                    {formatMoney(plan.total_amount)}
                                                </span>
                                                {canManage && plan.status === "draft" && (
                                                    <Button
                                                        size="sm"
                                                        disabled={sendingPlanId === plan.id}
                                                        onClick={() => void handleSendPlan(plan)}
                                                    >
                                                        <Send className="size-4" />
                                                        {sendingPlanId === plan.id ? "Sending…" : "Send plan"}
                                                    </Button>
                                                )}
                                            </div>
                                        </div>

                                        <div className="mt-4">
                                            {Array.isArray(plan.items) && plan.items.length ? (
                                                <Table
                                                    headers={["Service", "Description", "Qty", "Unit cost", "Line total"]}
                                                    dense
                                                >
                                                    {plan.items.map((item) => (
                                                        <tr key={item.id || `${item.service_code}-${item.description}`}>
                                                            <td className="px-4 py-2 font-semibold text-ink">
                                                                {item.service_code || "—"}
                                                            </td>
                                                            <td className="px-4 py-2">{item.description || "—"}</td>
                                                            <td className="px-4 py-2">{item.quantity}</td>
                                                            <td className="px-4 py-2">{formatMoney(item.unit_cost)}</td>
                                                            <td className="px-4 py-2 font-bold text-ink">
                                                                {formatMoney(item.line_total ?? Number(item.unit_cost) * Number(item.quantity))}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </Table>
                                            ) : (
                                                <p className="text-xs text-slate-500">No line items recorded.</p>
                                            )}
                                        </div>
                                    </article>
                                ))}
                            </div>
                        ) : (
                            <EmptyState
                                title="No treatment plans yet"
                                description="Create a costed plan from the service catalogue."
                                action={
                                    canManage ? (
                                        <Button onClick={openPlanModal}>
                                            <Plus className="size-4" /> New plan
                                        </Button>
                                    ) : undefined
                                }
                            />
                        )}
                    </Panel>

                    <Panel
                        title="Post-operative instructions"
                        description="Guidance issued to this patient, with portal delivery status."
                        actions={
                            canManage && (
                                <Button variant="secondary" size="sm" onClick={openInstructionModal}>
                                    <FileText className="size-4" /> Add instruction
                                </Button>
                            )
                        }
                    >
                        {instructions.length ? (
                            <Table
                                headers={["Title", "Issued by", "Appointment", "Sent", "Acknowledged", "Notes"]}
                                dense
                            >
                                {instructions.map((instruction) => (
                                    <tr key={instruction.id} className="hover:bg-accent-soft/25">
                                        <td className="px-4 py-3">
                                            <span className="font-semibold text-ink">{instruction.title}</span>
                                            <span
                                                className="mt-0.5 block max-w-72 truncate text-slate-500"
                                                title={instruction.body || ""}
                                            >
                                                {instruction.body || "—"}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">{instruction.issued_by || "—"}</td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            {instruction.appointment
                                                ? formatWhen(instruction.appointment.scheduled_at)
                                                : "General"}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            {instruction.sent_at ? (
                                                <StatusPill tone="success">{formatWhen(instruction.sent_at)}</StatusPill>
                                            ) : (
                                                <StatusPill tone="neutral">Draft</StatusPill>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            {instruction.acknowledged_at
                                                ? formatWhen(instruction.acknowledged_at)
                                                : "—"}
                                        </td>
                                        <td className="px-4 py-3 text-slate-500">
                                            <Stethoscope className="inline size-4 text-accent" />{" "}
                                            {instruction.appointment?.service?.service_name || "—"}
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                        ) : (
                            <EmptyState
                                title="No post-op instructions"
                                description="Issue recovery guidance for this patient."
                                action={
                                    canManage ? (
                                        <Button onClick={openInstructionModal}>
                                            <FileText className="size-4" /> Add instruction
                                        </Button>
                                    ) : undefined
                                }
                            />
                        )}
                    </Panel>
                </div>
            )}

            <Modal
                open={planModalOpen}
                onClose={() => setPlanModalOpen(false)}
                title="New treatment plan"
                description={`Cost a plan for ${selectedPatient?.full_name || "the selected patient"}.`}
                size="xl"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setPlanModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" form="treatment-plan-form" disabled={saving}>
                            {saving ? "Saving…" : "Create plan"}
                        </Button>
                    </>
                }
            >
                <form id="treatment-plan-form" onSubmit={handleCreatePlan} className="space-y-5">
                    <FormGrid>
                        <Field label="Plan title">
                            <input
                                required
                                className={inputClass}
                                placeholder="e.g. Full mouth rehabilitation"
                                value={planForm.title}
                                onChange={(event) =>
                                    setPlanForm((current) => ({ ...current, title: event.target.value }))
                                }
                            />
                        </Field>
                        <Field label="Description" hint="Optional context for the patient portal.">
                            <input
                                className={inputClass}
                                placeholder="Summary of the proposed treatment"
                                value={planForm.description}
                                onChange={(event) =>
                                    setPlanForm((current) => ({ ...current, description: event.target.value }))
                                }
                            />
                        </Field>
                    </FormGrid>

                    <div>
                        <div className="mb-2 flex items-center justify-between">
                            <h3 className="font-display text-sm font-extrabold text-ink">Line items</h3>
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => setPlanForm((current) => ({ ...current, items: [...current.items, newPlanItem()] }))}
                            >
                                <Plus className="size-4" /> Add item
                            </Button>
                        </div>

                        <div className="space-y-3">
                            {planForm.items.map((item, index) => (
                                <div
                                    key={index}
                                    className="grid gap-3 rounded-xl border border-slate-200 bg-paper/40 p-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_80px_120px_auto]"
                                >
                                    <Field label="Service">
                                        <select
                                            required
                                            className={inputClass}
                                            value={item.service_code}
                                            onChange={(event) => choosePlanService(index, event.target.value)}
                                        >
                                            <option value="">Choose service…</option>
                                            {services.map((service) => (
                                                <option key={service.service_code} value={service.service_code}>
                                                    {service.service_name}
                                                </option>
                                            ))}
                                        </select>
                                    </Field>
                                    <Field label="Description">
                                        <input
                                            className={inputClass}
                                            value={item.description}
                                            onChange={(event) => updatePlanItem(index, "description", event.target.value)}
                                        />
                                    </Field>
                                    <Field label="Qty">
                                        <input
                                            required
                                            min="1"
                                            max="50"
                                            type="number"
                                            className={inputClass}
                                            value={item.quantity}
                                            onChange={(event) => updatePlanItem(index, "quantity", event.target.value)}
                                        />
                                    </Field>
                                    <Field label="Unit cost">
                                        <input
                                            required
                                            min="0"
                                            step="0.01"
                                            type="number"
                                            className={inputClass}
                                            value={item.unit_cost}
                                            onChange={(event) => updatePlanItem(index, "unit_cost", event.target.value)}
                                        />
                                    </Field>
                                    <div className="flex items-end justify-end">
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            disabled={planForm.items.length === 1}
                                            aria-label={`Remove item ${index + 1}`}
                                            onClick={() =>
                                                setPlanForm((current) => ({
                                                    ...current,
                                                    items: current.items.filter((_, itemIndex) => itemIndex !== index),
                                                }))
                                            }
                                        >
                                            ×
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center justify-between rounded-xl bg-accent-soft/50 px-4 py-3">
                        <span className="text-xs font-bold text-slate-600">Estimated total</span>
                        <span className="font-display text-lg font-extrabold text-ink">
                            {formatMoney(planPreviewTotal)}
                        </span>
                    </div>
                </form>
            </Modal>

            <Modal
                open={instructionModalOpen}
                onClose={() => setInstructionModalOpen(false)}
                title="Post-operative instructions"
                description={`Issue guidance to ${selectedPatient?.full_name || "the selected patient"}.`}
                size="lg"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setInstructionModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" form="instruction-form" disabled={saving}>
                            {saving ? "Saving…" : "Save instruction"}
                        </Button>
                    </>
                }
            >
                <form id="instruction-form" onSubmit={handleCreateInstruction} className="space-y-4">
                    <Field label="Related appointment" hint="Optional — leave blank for general instructions.">
                        <select
                            className={inputClass}
                            value={instructionForm.appointment_id}
                            onChange={(event) =>
                                setInstructionForm((current) => ({
                                    ...current,
                                    appointment_id: event.target.value,
                                }))
                            }
                        >
                            <option value="">No specific appointment</option>
                            {appointments.map((appointment) => (
                                <option key={appointment.id} value={appointment.id}>
                                    {formatWhen(appointment.scheduled_at)} ·{" "}
                                    {appointment.service?.service_name || "Visit"}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Title">
                        <input
                            required
                            className={inputClass}
                            placeholder="e.g. After your extraction"
                            value={instructionForm.title}
                            onChange={(event) =>
                                setInstructionForm((current) => ({ ...current, title: event.target.value }))
                            }
                        />
                    </Field>
                    <Field label="Instructions">
                        <textarea
                            required
                            rows="6"
                            className={inputClass}
                            placeholder="Recovery guidance, medication notes and warning signs…"
                            value={instructionForm.body}
                            onChange={(event) =>
                                setInstructionForm((current) => ({ ...current, body: event.target.value }))
                            }
                        />
                    </Field>
                    <label className="flex items-center gap-2 text-sm text-slate-700">
                        <input
                            type="checkbox"
                            className="size-4 accent-accent"
                            checked={instructionForm.send_now}
                            onChange={(event) =>
                                setInstructionForm((current) => ({ ...current, send_now: event.target.checked }))
                            }
                        />
                        Send to the patient portal now
                    </label>
                </form>
            </Modal>

            <p className="flex items-center gap-2 text-xs text-slate-400">
                <ClipboardList className="size-4" />
                Treatment plans remain in draft until sent to the patient portal.
            </p>
        </div>
    );
}
