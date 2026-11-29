import { useCallback, useEffect, useMemo, useState } from "react";
import {
    AlertTriangle,
    ClipboardCheck,
    Clock3,
    FileText,
    FlaskConical,
    Pencil,
    Plus,
    RefreshCw,
    Stethoscope,
    Trash2,
    UserRoundCheck,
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
import { errorMessage, formatDate } from "../../utils/api";
import { confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

const EMPTY_TEMPLATE = {
    name: "",
    specialisation: "",
    subjective: "",
    objective: "",
    assessment: "",
    plan: "",
    is_active: true,
};

const EMPTY_LAB_CASE = {
    patient_reg_number: "",
    appointment_id: "",
    lab_name: "",
    case_type: "",
    status: "pending",
    due_date: "",
    notes: "",
};

const LAB_STATUSES = ["pending", "in_lab", "ready", "completed"];

function formatDay(value) {
    if (!value) return "—";

    const parts = String(value).slice(0, 10).split("-").map(Number);
    if (parts.length === 3 && parts.every(Boolean)) {
        return new Intl.DateTimeFormat("en-JM", {
            year: "numeric",
            month: "short",
            day: "numeric",
        }).format(new Date(parts[0], parts[1] - 1, parts[2]));
    }

    return formatDate(value);
}

function formatWhen(value) {
    if (!value) return "—";
    return formatDate(String(value).replace(" ", "T"), true);
}

function pretty(value) {
    const text = String(value || "").replace(/_/g, " ");
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : "—";
}

function doctorName(doctor) {
    if (!doctor) return "—";
    return doctor.full_name || [doctor.first_name, doctor.last_name].filter(Boolean).join(" ") || "—";
}

function statusTone(status) {
    switch (String(status).toLowerCase()) {
        case "completed":
        case "approved":
        case "ready":
            return "success";
        case "cancelled":
        case "missed":
        case "declined":
            return "danger";
        case "in_lab":
        case "offered":
        case "pending":
        case "draft":
            return "warning";
        default:
            return "soft";
    }
}

function appointmentLabel(appointment) {
    if (!appointment) return "Unlinked visit";
    return `${formatWhen(appointment.scheduled_at)} · ${appointment.service?.service_name || "Visit"}`;
}

export default function ChairsidePage() {
    const { user, hasPermission, hasRole } = useAuth();
    const canManage = Boolean(hasPermission("patients") || user?.is_clinical);
    const canCheckIn = hasRole("admin_hr", "front_desk");

    const [timeline, setTimeline] = useState({ date: "", patients: [] });
    const [templates, setTemplates] = useState([]);
    const [drafts, setDrafts] = useState([]);
    const [patients, setPatients] = useState([]);
    const [appointments, setAppointments] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [labFilters, setLabFilters] = useState({ status: "", patient: "" });
    const [labCases, setLabCases] = useState([]);
    const [labLoading, setLabLoading] = useState(false);
    const [labError, setLabError] = useState("");

    const [templateModal, setTemplateModal] = useState(null);
    const [templateForm, setTemplateForm] = useState(EMPTY_TEMPLATE);
    const [labModal, setLabModal] = useState(null);
    const [labForm, setLabForm] = useState(EMPTY_LAB_CASE);
    const [saving, setSaving] = useState(false);
    const [promotingId, setPromotingId] = useState(null);

    const loadTimeline = useCallback(async () => {
        const { data } = await api.get("/chairside/today");
        setTimeline({
            date: data.date || "",
            patients: Array.isArray(data.patients) ? data.patients : [],
        });
    }, []);

    const loadTemplates = useCallback(async () => {
        const { data } = await api.get("/chairside/soap-templates");
        setTemplates(Array.isArray(data) ? data : []);
    }, []);

    const loadDrafts = useCallback(async () => {
        const { data } = await api.get("/assistant/scribe/drafts");
        setDrafts(Array.isArray(data?.drafts) ? data.drafts : Array.isArray(data) ? data : []);
    }, []);

    const loadCatalog = useCallback(async () => {
        const [patientsResult, appointmentsResult] = await Promise.allSettled([
            api.get("/patients", { params: { per_page: 100 } }),
            api.get("/appointments"),
        ]);

        if (patientsResult.status === "fulfilled") {
            const data = patientsResult.value.data;
            setPatients(Array.isArray(data?.data) ? data.data : []);
        }

        if (appointmentsResult.status === "fulfilled") {
            const data = appointmentsResult.value.data;
            setAppointments(Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []);
        }

        const failures = [patientsResult, appointmentsResult]
            .filter((result) => result.status === "rejected")
            .map((result) => errorMessage(result.reason));

        if (failures.length) {
            throw new Error(failures.join(" "));
        }
    }, []);

    const loadLabCases = useCallback(async () => {
        setLabLoading(true);
        setLabError("");

        try {
            const { data } = await api.get("/chairside/lab-cases", {
                params: {
                    status: labFilters.status || undefined,
                    patient: labFilters.patient || undefined,
                },
            });
            setLabCases(Array.isArray(data) ? data : []);
        } catch (requestError) {
            setLabError(errorMessage(requestError));
        } finally {
            setLabLoading(false);
        }
    }, [labFilters]);

    const loadAll = useCallback(async () => {
        setLoading(true);
        setError("");

        const results = await Promise.allSettled([
            loadTimeline(),
            loadTemplates(),
            loadDrafts(),
            loadCatalog(),
        ]);

        const failures = results
            .filter((result) => result.status === "rejected")
            .map((result) => errorMessage(result.reason));

        if (failures.length) {
            setError(failures.join(" "));
        }

        setLoading(false);
    }, [loadTimeline, loadTemplates, loadDrafts, loadCatalog]);

    const refreshDrafts = async () => {
        try {
            await loadDrafts();
        } catch (requestError) {
            await notifyError(errorMessage(requestError, "Could not refresh scribe drafts."));
        }
    };

    useEffect(() => {
        void loadAll();
    }, [loadAll]);

    useEffect(() => {
        void loadLabCases();
    }, [labFilters, loadLabCases]);

    const labAppointments = useMemo(() => {
        if (!labForm.patient_reg_number) return appointments.slice(0, 50);
        return appointments.filter(
            (appointment) => appointment.patient_reg_number === labForm.patient_reg_number
        );
    }, [appointments, labForm.patient_reg_number]);

    const handleCheckIn = async (appointment) => {
        try {
            const { data } = await api.patch(`/appointments/${appointment.id}/check-in`);
            await notifySuccess(data.message || "Patient checked in.");
            await loadTimeline();
        } catch (requestError) {
            await notifyError(errorMessage(requestError));
        }
    };

    const openTemplateCreate = () => {
        setTemplateModal({ mode: "create" });
        setTemplateForm(EMPTY_TEMPLATE);
    };

    const openTemplateEdit = (template) => {
        setTemplateModal({ mode: "edit", id: template.id });
        setTemplateForm({
            name: template.name || "",
            specialisation: template.specialisation || "",
            subjective: template.subjective || "",
            objective: template.objective || "",
            assessment: template.assessment || "",
            plan: template.plan || "",
            is_active: Boolean(template.is_active),
        });
    };

    const handleTemplateSave = async (event) => {
        event.preventDefault();
        if (!templateModal) return;

        setSaving(true);

        try {
            const payload = {
                name: templateForm.name.trim(),
                specialisation: templateForm.specialisation.trim() || null,
                subjective: templateForm.subjective.trim(),
                objective: templateForm.objective.trim(),
                assessment: templateForm.assessment.trim(),
                plan: templateForm.plan.trim(),
                is_active: Boolean(templateForm.is_active),
            };

            const { data } = templateModal.mode === "create"
                ? await api.post("/chairside/soap-templates", payload)
                : await api.put(`/chairside/soap-templates/${templateModal.id}`, payload);

            await notifySuccess(data.message || "SOAP template saved.");
            setTemplateModal(null);
            await loadTemplates();
        } catch (requestError) {
            await notifyError(errorMessage(requestError));
        } finally {
            setSaving(false);
        }
    };

    const handleTemplateDelete = async (template) => {
        if (!(await confirmDelete(`SOAP template "${template.name}"`))) return;

        try {
            const { data } = await api.delete(`/chairside/soap-templates/${template.id}`);
            await notifySuccess(data.message || "SOAP template deleted.");
            await loadTemplates();
        } catch (requestError) {
            await notifyError(errorMessage(requestError));
        }
    };

    const openLabCreate = () => {
        setLabModal({ mode: "create" });
        setLabForm(EMPTY_LAB_CASE);
    };

    const openLabEdit = (labCase) => {
        setLabModal({ mode: "edit", id: labCase.id });
        setLabForm({
            ...EMPTY_LAB_CASE,
            patient_reg_number: labCase.patient_reg_number,
            appointment_id: labCase.appointment_id ? String(labCase.appointment_id) : "",
            lab_name: labCase.lab_name || "",
            case_type: labCase.case_type || "",
            status: labCase.status || "pending",
            due_date: labCase.due_date ? String(labCase.due_date).slice(0, 10) : "",
            notes: labCase.notes || "",
        });
    };

    const handleLabSave = async (event) => {
        event.preventDefault();
        if (!labModal) return;

        setSaving(true);

        try {
            if (labModal.mode === "create") {
                const { data } = await api.post("/chairside/lab-cases", {
                    patient_reg_number: labForm.patient_reg_number,
                    appointment_id: labForm.appointment_id ? Number(labForm.appointment_id) : null,
                    lab_name: labForm.lab_name.trim(),
                    case_type: labForm.case_type.trim(),
                    status: labForm.status,
                    due_date: labForm.due_date || null,
                    notes: labForm.notes.trim() || null,
                });
                await notifySuccess(data.message || "Lab case created.");
            } else {
                const { data } = await api.patch(`/chairside/lab-cases/${labModal.id}`, {
                    lab_name: labForm.lab_name.trim(),
                    case_type: labForm.case_type.trim(),
                    status: labForm.status,
                    due_date: labForm.due_date || null,
                    notes: labForm.notes.trim() || null,
                });
                await notifySuccess(data.message || "Lab case updated.");
            }

            setLabModal(null);
            await Promise.all([loadLabCases(), loadTimeline()]);
        } catch (requestError) {
            await notifyError(errorMessage(requestError));
        } finally {
            setSaving(false);
        }
    };

    const handleLabDelete = async (labCase) => {
        if (!(await confirmDelete(`lab case ${labCase.case_number}`))) return;

        try {
            const { data } = await api.delete(`/chairside/lab-cases/${labCase.id}`);
            await notifySuccess(data.message || "Lab case deleted.");
            await Promise.all([loadLabCases(), loadTimeline()]);
        } catch (requestError) {
            await notifyError(errorMessage(requestError));
        }
    };

    const handlePromoteDraft = async (draft) => {
        setPromotingId(draft.id);

        try {
            const { data } = await api.post(`/chairside/scribe-drafts/${draft.id}/promote`);
            await notifySuccess(data.message || "Draft promoted to a clinical note.");
            await Promise.all([loadDrafts(), loadTimeline()]);
        } catch (requestError) {
            await notifyError(errorMessage(requestError));
        } finally {
            setPromotingId(null);
        }
    };

    const updateLabFilter = (key, value) => {
        setLabFilters((current) => ({ ...current, [key]: value }));
    };

    const isEditingTemplate = templateModal?.mode === "edit";
    const isEditingLab = labModal?.mode === "edit";

    return (
        <div className="space-y-5">
            <PageHeader
                eyebrow="Chairside"
                title="Today at the chair"
                description="Review the day's patients, lab work and AI-scribed notes in one working view."
                actions={
                    <>
                        <Button variant="secondary" onClick={() => void loadAll()}>
                            <RefreshCw className="size-4" /> Refresh
                        </Button>
                        {canManage && (
                            <Button onClick={openLabCreate}>
                                <Plus className="size-4" /> New lab case
                            </Button>
                        )}
                    </>
                }
            />

            {error && <ErrorBanner message={error} onRetry={() => void loadAll()} />}

            {loading ? (
                <Panel>
                    <LoadingState label="Loading chairside board…" />
                </Panel>
            ) : (
                <Panel
                    title={
                        <span className="inline-flex items-center gap-2">
                            <Stethoscope className="size-4 text-accent" />
                            Patient timeline · {formatDay(timeline.date)}
                        </span>
                    }
                    description="Safety alerts and active lab work appear on each patient card."
                >
                    {timeline.patients.length ? (
                        <div className="grid gap-4 lg:grid-cols-2">
                            {timeline.patients.map((entry, index) => {
                                const appointment = entry.appointment || {};
                                const alerts = Array.isArray(entry.alerts) ? entry.alerts : [];
                                const labCases = Array.isArray(entry.lab_cases) ? entry.lab_cases : [];
                                const checkedIn = Boolean(entry.checked_in);

                                return (
                                    <article
                                        key={appointment.id || index}
                                        className="rounded-xl border border-slate-200 bg-paper/40 p-4"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <Clock3 className="size-4 text-accent" />
                                                <span className="font-bold text-ink">
                                                    {formatWhen(appointment.scheduled_at)}
                                                </span>
                                            </div>
                                            <StatusPill tone={statusTone(appointment.status)}>
                                                {pretty(appointment.status)}
                                            </StatusPill>
                                        </div>

                                        <h3 className="font-display mt-3 text-base font-extrabold text-ink">
                                            {appointment.patient?.full_name || "Patient"}
                                        </h3>
                                        <p className="mt-0.5 text-xs text-slate-500">
                                            {appointment.patient_reg_number || "—"} ·{" "}
                                            {appointment.service?.service_name || "—"} ·{" "}
                                            {doctorName(appointment.doctor)}
                                        </p>

                                        {alerts.length > 0 && (
                                            <ul className="mt-3 space-y-1">
                                                {alerts.map((alert, alertIndex) => (
                                                    <li
                                                        key={`${alert}-${alertIndex}`}
                                                        className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"
                                                    >
                                                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                                                        {alert}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}

                                        {labCases.length > 0 && (
                                            <div className="mt-3">
                                                <p className="mb-1.5 text-[11px] font-extrabold tracking-wide text-slate-500 uppercase">
                                                    Active lab cases
                                                </p>
                                                <div className="flex flex-wrap gap-2">
                                                    {labCases.map((labCase) => (
                                                        <StatusPill
                                                            key={labCase.id}
                                                            tone={statusTone(labCase.status)}
                                                        >
                                                            <FlaskConical className="mr-1 inline size-3" />
                                                            {labCase.case_number} · {labCase.case_type}
                                                        </StatusPill>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                                            {checkedIn ? (
                                                <StatusPill tone="success">Checked in</StatusPill>
                                            ) : canCheckIn && appointment.id ? (
                                                <Button
                                                    size="sm"
                                                    disabled={appointment.status === "cancelled"}
                                                    onClick={() => void handleCheckIn(appointment)}
                                                >
                                                    <UserRoundCheck className="size-4" /> Check in
                                                </Button>
                                            ) : (
                                                <span className="text-xs text-slate-500">Awaiting arrival</span>
                                            )}
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    ) : (
                        <EmptyState
                            title="No patients scheduled today"
                            description="The chairside timeline will fill as appointments are booked."
                        />
                    )}
                </Panel>
            )}

            <Panel
                title={
                    <span className="inline-flex items-center gap-2">
                        <ClipboardCheck className="size-4 text-accent" />
                        SOAP templates
                    </span>
                }
                description="Reusable note structures for the clinical team."
                actions={
                    canManage && (
                        <Button size="sm" onClick={openTemplateCreate}>
                            <Plus className="size-4" /> New template
                        </Button>
                    )
                }
            >
                {templates.length ? (
                    <Table headers={["Name", "Specialisation", "Sections", "Status", "Created by", "Actions"]} dense>
                        {templates.map((template) => (
                            <tr key={template.id} className="hover:bg-accent-soft/25">
                                <td className="px-4 py-3 font-semibold text-ink">{template.name}</td>
                                <td className="px-4 py-3">{template.specialisation || "General"}</td>
                                <td className="px-4 py-3 text-xs text-slate-500">
                                    S · O · A · P
                                </td>
                                <td className="px-4 py-3">
                                    <StatusPill tone={template.is_active ? "success" : "neutral"}>
                                        {template.is_active ? "Active" : "Inactive"}
                                    </StatusPill>
                                </td>
                                <td className="px-4 py-3">{template.created_by || "—"}</td>
                                <td className="px-4 py-3">
                                    {canManage ? (
                                        <div className="flex gap-1">
                                            <button
                                                type="button"
                                                onClick={() => openTemplateEdit(template)}
                                                className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent"
                                                aria-label={`Edit ${template.name}`}
                                            >
                                                <Pencil className="size-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => void handleTemplateDelete(template)}
                                                className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                                                aria-label={`Delete ${template.name}`}
                                            >
                                                <Trash2 className="size-4" />
                                            </button>
                                        </div>
                                    ) : (
                                        <span className="text-slate-400">—</span>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </Table>
                ) : (
                    <EmptyState
                        title="No SOAP templates"
                        description="Create a template to speed up clinical documentation."
                        action={
                            canManage ? (
                                <Button onClick={openTemplateCreate}>
                                    <Plus className="size-4" /> New template
                                </Button>
                            ) : undefined
                        }
                    />
                )}
            </Panel>

            <Panel
                title={
                    <span className="inline-flex items-center gap-2">
                        <FlaskConical className="size-4 text-accent" />
                        Lab cases
                    </span>
                }
                description="Track cases from collection through to delivery."
                actions={
                    <div className="flex flex-wrap gap-2">
                        <SearchInput
                            value={labFilters.patient}
                            onChange={(value) => updateLabFilter("patient", value)}
                            placeholder="Patient or case number…"
                            className="w-52"
                        />
                        <select
                            aria-label="Lab case status"
                            className={`${inputClass} w-36`}
                            value={labFilters.status}
                            onChange={(event) => updateLabFilter("status", event.target.value)}
                        >
                            <option value="">All statuses</option>
                            {LAB_STATUSES.map((status) => (
                                <option key={status} value={status}>
                                    {pretty(status)}
                                </option>
                            ))}
                        </select>
                        <Button variant="secondary" onClick={() => void loadLabCases()}>
                            <RefreshCw className="size-4" /> Refresh
                        </Button>
                        {canManage && (
                            <Button onClick={openLabCreate}>
                                <Plus className="size-4" /> New case
                            </Button>
                        )}
                    </div>
                }
            >
                {labError && <ErrorBanner message={labError} onRetry={() => void loadLabCases()} />}

                {labLoading ? (
                    <LoadingState label="Loading lab cases…" />
                ) : labCases.length ? (
                    <Table
                        headers={["Case", "Patient", "Appointment", "Lab", "Type", "Status", "Due", "Actions"]}
                        dense
                    >
                        {labCases.map((labCase) => (
                            <tr key={labCase.id} className="hover:bg-accent-soft/25">
                                <td className="px-4 py-3 font-mono text-xs font-bold text-accent">
                                    {labCase.case_number}
                                </td>
                                <td className="px-4 py-3">
                                    {labCase.patient?.full_name || labCase.patient_reg_number}
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-500">
                                    {appointmentLabel(labCase.appointment)}
                                </td>
                                <td className="px-4 py-3">{labCase.lab_name}</td>
                                <td className="px-4 py-3">{labCase.case_type}</td>
                                <td className="px-4 py-3">
                                    <StatusPill tone={statusTone(labCase.status)}>
                                        {pretty(labCase.status)}
                                    </StatusPill>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">{formatDay(labCase.due_date)}</td>
                                <td className="px-4 py-3">
                                    {canManage ? (
                                        <div className="flex gap-1">
                                            <button
                                                type="button"
                                                onClick={() => openLabEdit(labCase)}
                                                className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent"
                                                aria-label={`Edit ${labCase.case_number}`}
                                            >
                                                <Pencil className="size-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => void handleLabDelete(labCase)}
                                                className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                                                aria-label={`Delete ${labCase.case_number}`}
                                            >
                                                <Trash2 className="size-4" />
                                            </button>
                                        </div>
                                    ) : (
                                        <span className="text-slate-400">—</span>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </Table>
                ) : (
                    <EmptyState
                        title="No lab cases found"
                        description="Adjust the filters or register a new case."
                        action={
                            canManage ? (
                                <Button onClick={openLabCreate}>
                                    <Plus className="size-4" /> New case
                                </Button>
                            ) : undefined
                        }
                    />
                )}
            </Panel>

            <Panel
                title={
                    <span className="inline-flex items-center gap-2">
                        <FileText className="size-4 text-accent" />
                        Scribe drafts
                    </span>
                }
                description="Review dictated drafts before promoting them into clinical notes."
                actions={
                    <Button variant="secondary" size="sm" onClick={() => void refreshDrafts()}>
                        <RefreshCw className="size-4" /> Refresh
                    </Button>
                }
            >
                {drafts.length ? (
                    <Table headers={["Patient", "Practitioner", "Appointment", "Status", "Draft summary", "Actions"]} dense>
                        {drafts.map((draft) => {
                            const promoted = String(draft.status).toLowerCase() === "reviewed";

                            return (
                                <tr key={draft.id} className="hover:bg-accent-soft/25">
                                    <td className="px-4 py-3">
                                        <span className="font-semibold text-ink">
                                            {draft.patient?.full_name || draft.patient_reg_number}
                                        </span>
                                        <span className="block text-[11px] text-slate-500">
                                            {draft.patient_reg_number}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">{doctorName(draft.doctor)}</td>
                                    <td className="px-4 py-3 text-xs text-slate-500">
                                        {draft.appointment ? appointmentLabel(draft.appointment) : "Unlinked visit"}
                                    </td>
                                    <td className="px-4 py-3">
                                        <StatusPill tone={promoted ? "success" : "warning"}>
                                            {pretty(draft.status)}
                                        </StatusPill>
                                    </td>
                                    <td className="max-w-72 px-4 py-3">
                                        <span className="block truncate text-slate-500" title={draft.subjective || ""}>
                                            {[draft.subjective, draft.objective, draft.assessment, draft.plan]
                                                .filter(Boolean)
                                                .join(" · ") || "No content"}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        {canManage ? (
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                disabled={promoted || promotingId === draft.id}
                                                onClick={() => void handlePromoteDraft(draft)}
                                            >
                                                {promoted
                                                    ? "Promoted"
                                                    : promotingId === draft.id
                                                        ? "Promoting…"
                                                        : "Promote"}
                                            </Button>
                                        ) : (
                                            <span className="text-slate-400">—</span>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </Table>
                ) : (
                    <EmptyState
                        title="No scribe drafts"
                        description="Dictated drafts from the AI scribe will appear here for review."
                    />
                )}
            </Panel>

            <Modal
                open={Boolean(templateModal)}
                onClose={() => setTemplateModal(null)}
                title={isEditingTemplate ? "Edit SOAP template" : "New SOAP template"}
                description="Define the standard narrative for each SOAP section."
                size="lg"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setTemplateModal(null)}>
                            Cancel
                        </Button>
                        <Button type="submit" form="soap-template-form" disabled={saving}>
                            {saving ? "Saving…" : "Save template"}
                        </Button>
                    </>
                }
            >
                <form id="soap-template-form" onSubmit={handleTemplateSave} className="space-y-4">
                    <FormGrid>
                        <Field label="Template name">
                            <input
                                required
                                className={inputClass}
                                value={templateForm.name}
                                onChange={(event) =>
                                    setTemplateForm((current) => ({ ...current, name: event.target.value }))
                                }
                            />
                        </Field>
                        <Field label="Specialisation" hint="Optional — leave blank for general use.">
                            <input
                                className={inputClass}
                                placeholder="e.g. Orthodontist"
                                value={templateForm.specialisation}
                                onChange={(event) =>
                                    setTemplateForm((current) => ({
                                        ...current,
                                        specialisation: event.target.value,
                                    }))
                                }
                            />
                        </Field>
                    </FormGrid>

                    {[
                        ["subjective", "Subjective"],
                        ["objective", "Objective"],
                        ["assessment", "Assessment"],
                        ["plan", "Plan"],
                    ].map(([key, label]) => (
                        <Field key={key} label={label}>
                            <textarea
                                required
                                rows="3"
                                className={inputClass}
                                value={templateForm[key]}
                                onChange={(event) =>
                                    setTemplateForm((current) => ({ ...current, [key]: event.target.value }))
                                }
                            />
                        </Field>
                    ))}

                    <label className="flex items-center gap-2 text-sm text-slate-700">
                        <input
                            type="checkbox"
                            className="size-4 accent-accent"
                            checked={templateForm.is_active}
                            onChange={(event) =>
                                setTemplateForm((current) => ({ ...current, is_active: event.target.checked }))
                            }
                        />
                        Active for clinical staff
                    </label>
                </form>
            </Modal>

            <Modal
                open={Boolean(labModal)}
                onClose={() => setLabModal(null)}
                title={isEditingLab ? "Edit lab case" : "Register lab case"}
                description="Link the case to a patient and, optionally, a visit."
                size="lg"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setLabModal(null)}>
                            Cancel
                        </Button>
                        <Button type="submit" form="lab-case-form" disabled={saving}>
                            {saving ? "Saving…" : "Save case"}
                        </Button>
                    </>
                }
            >
                <form id="lab-case-form" onSubmit={handleLabSave} className="space-y-4">
                    <FormGrid>
                        <Field label="Patient">
                            <select
                                required
                                disabled={isEditingLab}
                                className={inputClass}
                                value={labForm.patient_reg_number}
                                onChange={(event) =>
                                    setLabForm((current) => ({
                                        ...current,
                                        patient_reg_number: event.target.value,
                                        appointment_id: "",
                                    }))
                                }
                            >
                                <option value="">Choose patient…</option>
                                {patients.map((patient) => (
                                    <option key={patient.reg_number} value={patient.reg_number}>
                                        {patient.full_name} · {patient.reg_number}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Appointment" hint="Optional.">
                            {isEditingLab ? (
                                <input
                                    className={inputClass}
                                    readOnly
                                    value={
                                        labForm.appointment_id
                                            ? appointmentLabel(
                                                  appointments.find(
                                                      (appointment) =>
                                                          String(appointment.id) === labForm.appointment_id
                                                  )
                                              )
                                            : "Unlinked visit"
                                    }
                                />
                            ) : (
                                <select
                                    className={inputClass}
                                    value={labForm.appointment_id}
                                    onChange={(event) =>
                                        setLabForm((current) => ({
                                            ...current,
                                            appointment_id: event.target.value,
                                        }))
                                    }
                                >
                                    <option value="">No specific appointment</option>
                                    {labAppointments.map((appointment) => (
                                        <option key={appointment.id} value={appointment.id}>
                                            {appointmentLabel(appointment)}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </Field>
                        <Field label="Lab name">
                            <input
                                required
                                className={inputClass}
                                placeholder="e.g. Central Dental Lab"
                                value={labForm.lab_name}
                                onChange={(event) =>
                                    setLabForm((current) => ({ ...current, lab_name: event.target.value }))
                                }
                            />
                        </Field>
                        <Field label="Case type">
                            <input
                                required
                                className={inputClass}
                                placeholder="e.g. Crown, Bridge, Denture"
                                value={labForm.case_type}
                                onChange={(event) =>
                                    setLabForm((current) => ({ ...current, case_type: event.target.value }))
                                }
                            />
                        </Field>
                        <Field label="Status">
                            <select
                                className={inputClass}
                                value={labForm.status}
                                onChange={(event) =>
                                    setLabForm((current) => ({ ...current, status: event.target.value }))
                                }
                            >
                                {LAB_STATUSES.map((status) => (
                                    <option key={status} value={status}>
                                        {pretty(status)}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Due date">
                            <input
                                type="date"
                                className={inputClass}
                                value={labForm.due_date}
                                onChange={(event) =>
                                    setLabForm((current) => ({ ...current, due_date: event.target.value }))
                                }
                            />
                        </Field>
                    </FormGrid>
                    <Field label="Notes">
                        <textarea
                            rows="3"
                            className={inputClass}
                            value={labForm.notes}
                            onChange={(event) =>
                                setLabForm((current) => ({ ...current, notes: event.target.value }))
                            }
                        />
                    </Field>
                </form>
            </Modal>
        </div>
    );
}
