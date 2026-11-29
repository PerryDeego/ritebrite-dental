import { useCallback, useEffect, useMemo, useState } from "react";
import {
    AlertTriangle,
    CalendarClock,
    CalendarDays,
    CheckCircle2,
    Clock3,
    Pencil,
    Plus,
    RefreshCw,
    ShieldAlert,
    Trash2,
    UserRoundCheck,
    XCircle,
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
import { errorMessage, formatDate, toDateTimeLocal, toIsoString } from "../../utils/api";
import { confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

const EMPTY_WAITLIST = {
    patient_reg_number: "",
    service_code: "",
    preferred_staff_emp_number: "",
    requested_for: "",
    priority: "normal",
    status: "pending",
    notes: "",
};

const EMPTY_CONFLICT = {
    staff_emp_number: "",
    scheduled_at: "",
    ignore_appointment_id: "",
};

function localDateString(date = new Date()) {
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function defaultRequestTime() {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    date.setHours(9, 0, 0, 0);

    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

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

function canCheckInAppointment(appointment) {
    if (!appointment?.scheduled_at || appointment.checked_in_at) return false;
    if (!["scheduled"].includes(String(appointment.status).toLowerCase())) return false;

    const scheduled = new Date(String(appointment.scheduled_at).replace(" ", "T"));

    return localDateString(scheduled) === localDateString();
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
            return "success";
        case "cancelled":
        case "missed":
            return "danger";
        case "confirmed":
            return "soft";
        default:
            return "warning";
    }
}

export default function SchedulingOperationsPage() {
    const { user, hasPermission, hasRole } = useAuth();
    const canManage = Boolean(hasPermission("appointments") || user?.is_clinical);
    const canCheckIn = hasRole("admin_hr", "front_desk");

    const [anchorDate, setAnchorDate] = useState(() => localDateString());
    const [view, setView] = useState("week");
    const [doctorFilter, setDoctorFilter] = useState("");

    const [catalog, setCatalog] = useState({ services: [], doctors: [], patients: [] });
    const [catalogError, setCatalogError] = useState("");

    const [calendar, setCalendar] = useState({ range: {}, appointments: [], by_date: {}, risk_flags: {} });
    const [calendarLoading, setCalendarLoading] = useState(false);
    const [calendarError, setCalendarError] = useState("");

    const [waitlist, setWaitlist] = useState([]);
    const [waitlistFilters, setWaitlistFilters] = useState({ status: "", patient: "" });
    const [waitlistLoading, setWaitlistLoading] = useState(false);
    const [waitlistError, setWaitlistError] = useState("");

    const [conflictForm, setConflictForm] = useState(EMPTY_CONFLICT);
    const [conflictResult, setConflictResult] = useState(null);
    const [conflictError, setConflictError] = useState("");
    const [checking, setChecking] = useState(false);

    const [editingWaitlist, setEditingWaitlist] = useState(null);
    const [waitlistForm, setWaitlistForm] = useState(EMPTY_WAITLIST);
    const [savingWaitlist, setSavingWaitlist] = useState(false);

    const range = useMemo(() => {
        const start = new Date(`${anchorDate}T00:00:00`);
        if (Number.isNaN(start.getTime())) {
            return { date_from: anchorDate, date_to: anchorDate };
        }

        const end = new Date(start);
        if (view === "week") {
            end.setDate(end.getDate() + 6);
        }

        return { date_from: localDateString(start), date_to: localDateString(end) };
    }, [anchorDate, view]);

    const loadCatalog = useCallback(async () => {
        setCatalogError("");

        try {
            const [services, doctors, patients] = await Promise.all([
                api.get("/catalog/services"),
                api.get("/catalog/doctors"),
                api.get("/patients", { params: { per_page: 100 } }),
            ]);

            const doctorRows = Array.isArray(doctors.data) ? doctors.data : [];
            setCatalog({
                services: Array.isArray(services.data) ? services.data : [],
                doctors: doctorRows,
                patients: Array.isArray(patients.data?.data) ? patients.data.data : [],
            });

            setConflictForm((current) => ({
                ...current,
                staff_emp_number: current.staff_emp_number || doctorRows[0]?.emp_number || "",
            }));
        } catch (error) {
            setCatalogError(errorMessage(error));
        }
    }, []);

    const loadCalendar = useCallback(async () => {
        setCalendarLoading(true);
        setCalendarError("");

        try {
            const { data } = await api.get("/scheduling/calendar", {
                params: {
                    date_from: range.date_from,
                    date_to: range.date_to,
                    doctor: doctorFilter || undefined,
                },
            });

            setCalendar({
                range: data.range || range,
                appointments: Array.isArray(data.appointments) ? data.appointments : [],
                by_date: data.by_date || {},
                risk_flags: data.risk_flags || {},
            });
        } catch (error) {
            setCalendarError(errorMessage(error));
        } finally {
            setCalendarLoading(false);
        }
    }, [range, doctorFilter]);

    const loadWaitlist = useCallback(async () => {
        setWaitlistLoading(true);
        setWaitlistError("");

        try {
            const { data } = await api.get("/scheduling/waitlist", {
                params: {
                    status: waitlistFilters.status || undefined,
                    patient: waitlistFilters.patient || undefined,
                },
            });
            setWaitlist(Array.isArray(data) ? data : []);
        } catch (error) {
            setWaitlistError(errorMessage(error));
        } finally {
            setWaitlistLoading(false);
        }
    }, [waitlistFilters]);

    useEffect(() => {
        void loadCatalog();
    }, [loadCatalog]);

    useEffect(() => {
        void loadCalendar();
    }, [loadCalendar]);

    useEffect(() => {
        void loadWaitlist();
    }, [loadWaitlist]);

    const groupedAppointments = useMemo(() => {
        const groups = {};

        calendar.appointments.forEach((appointment) => {
            const key = String(appointment.scheduled_at || "").slice(0, 10) || "unknown";
            if (!groups[key]) {
                groups[key] = [];
            }
            groups[key].push(appointment);
        });

        Object.keys(calendar.by_date || {}).forEach((key) => {
            if (!groups[key]) {
                groups[key] = [];
            }
        });

        return Object.entries(groups).sort(([first], [second]) => first.localeCompare(second));
    }, [calendar]);

    const updateWaitlistFilter = (key, value) => {
        setWaitlistFilters((current) => ({ ...current, [key]: value }));
    };

    const handleCheckIn = async (appointment) => {
        try {
            const { data } = await api.patch(`/appointments/${appointment.id}/check-in`);
            await notifySuccess(data.message);

            const checkedInAt = data.appointment?.checked_in_at || new Date().toISOString();
            setCalendar((current) => ({
                ...current,
                appointments: current.appointments.map((item) =>
                    item.id === appointment.id ? { ...item, checked_in_at: checkedInAt } : item
                ),
            }));
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const handleCheckConflict = async (event) => {
        event.preventDefault();
        setChecking(true);
        setConflictError("");
        setConflictResult(null);

        try {
            const { data } = await api.post("/scheduling/check-conflict", {
                staff_emp_number: conflictForm.staff_emp_number,
                scheduled_at: toIsoString(conflictForm.scheduled_at),
                ignore_appointment_id: conflictForm.ignore_appointment_id
                    ? Number(conflictForm.ignore_appointment_id)
                    : null,
            });
            setConflictResult(data);
        } catch (error) {
            setConflictError(errorMessage(error));
        } finally {
            setChecking(false);
        }
    };

    const openWaitlistCreate = () => {
        setEditingWaitlist({ mode: "create" });
        setWaitlistForm({
            ...EMPTY_WAITLIST,
            requested_for: defaultRequestTime(),
            preferred_staff_emp_number: doctorFilter || "",
        });
    };

    const openWaitlistEdit = (entry) => {
        setEditingWaitlist({ mode: "edit", id: entry.id });
        setWaitlistForm({
            ...EMPTY_WAITLIST,
            patient_reg_number: entry.patient_reg_number,
            service_code: entry.service_code,
            preferred_staff_emp_number: entry.preferred_staff_emp_number || "",
            requested_for: toDateTimeLocal(String(entry.requested_for || "").replace(" ", "T")),
            priority: entry.priority || "normal",
            status: entry.status || "pending",
            notes: entry.notes || "",
        });
    };

    const handleWaitlistSave = async (event) => {
        event.preventDefault();
        if (!editingWaitlist) return;

        setSavingWaitlist(true);

        try {
            if (editingWaitlist.mode === "create") {
                await api.post("/scheduling/waitlist", {
                    patient_reg_number: waitlistForm.patient_reg_number,
                    service_code: waitlistForm.service_code,
                    preferred_staff_emp_number: waitlistForm.preferred_staff_emp_number || null,
                    requested_for: toIsoString(waitlistForm.requested_for),
                    priority: waitlistForm.priority,
                    notes: waitlistForm.notes || null,
                });
            } else {
                await api.patch(`/scheduling/waitlist/${editingWaitlist.id}`, {
                    status: waitlistForm.status,
                    priority: waitlistForm.priority,
                    requested_for: toIsoString(waitlistForm.requested_for),
                    notes: waitlistForm.notes || null,
                });
            }

            await notifySuccess(
                editingWaitlist.mode === "create"
                    ? "Patient added to the waitlist."
                    : "Waitlist entry updated."
            );
            setEditingWaitlist(null);
            await Promise.all([loadWaitlist(), loadCalendar()]);
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setSavingWaitlist(false);
        }
    };

    const handleDeleteWaitlist = async (entry) => {
        if (!(await confirmDelete(`waitlist entry for ${entry.patient?.full_name || entry.patient_reg_number}`))) {
            return;
        }

        try {
            const { data } = await api.delete(`/scheduling/waitlist/${entry.id}`);
            await notifySuccess(data.message);
            await loadWaitlist();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const handleOfferWaitlist = async (entry) => {
        try {
            const { data } = await api.post(`/scheduling/waitlist/${entry.id}/offer`);
            await notifySuccess(data.message);
            await Promise.all([loadWaitlist(), loadCalendar()]);
        } catch (error) {
            await notifyError(errorMessage(error, "No suitable slot is available for this entry."));
        }
    };

    const isEditableWaitlistEntry = editingWaitlist?.mode === "edit";
    const waitlistHeaders = canManage
        ? ["Patient", "Service", "Practitioner", "Requested", "Priority", "Status", "Notes", "Actions"]
        : ["Patient", "Service", "Practitioner", "Requested", "Priority", "Status", "Notes"];

    const selectedWaitlistService = catalog.services.find(
        (service) => service.service_code === waitlistForm.service_code
    );
    const eligibleWaitlistDoctors = selectedWaitlistService?.specialist_type
        ? catalog.doctors.filter((doctor) => doctor.specialisation === selectedWaitlistService.specialist_type)
        : catalog.doctors;

    return (
        <div className="space-y-5">
            <PageHeader
                eyebrow="Scheduling"
                title="Scheduling operations"
                description="Review the clinical calendar, screen proposed slots for conflicts and manage the waitlist."
                actions={
                    <>
                        <Button variant="secondary" onClick={() => void Promise.all([loadCalendar(), loadWaitlist()])}>
                            <RefreshCw className="size-4" /> Refresh
                        </Button>
                        {canManage && (
                            <Button onClick={openWaitlistCreate}>
                                <Plus className="size-4" /> Waitlist patient
                            </Button>
                        )}
                    </>
                }
            />

            {catalogError && <ErrorBanner message={catalogError} onRetry={() => void loadCatalog()} />}

            <div className="grid gap-5 lg:grid-cols-3">
                <Panel
                    title="Clinical calendar"
                    description={`${formatDay(calendar.range?.date_from)} – ${formatDay(calendar.range?.date_to)}`}
                    className="lg:col-span-2"
                    actions={
                        <div className="flex flex-wrap gap-2">
                            <input
                                type="date"
                                aria-label="Calendar date"
                                className={`${inputClass} w-40`}
                                value={anchorDate}
                                onChange={(event) => setAnchorDate(event.target.value)}
                            />
                            <select
                                aria-label="Calendar range"
                                className={`${inputClass} w-28`}
                                value={view}
                                onChange={(event) => setView(event.target.value)}
                            >
                                <option value="day">Day</option>
                                <option value="week">Week</option>
                            </select>
                            {user?.is_clinical ? (
                                <span className="rounded-lg border border-accent-bright/30 bg-accent-soft/40 px-3 py-2 text-xs font-bold text-accent">
                                    Your schedule
                                </span>
                            ) : (
                                <select
                                    aria-label="Filter by practitioner"
                                    className={`${inputClass} w-44`}
                                    value={doctorFilter}
                                    onChange={(event) => setDoctorFilter(event.target.value)}
                                >
                                    <option value="">All practitioners</option>
                                    {catalog.doctors.map((doctor) => (
                                        <option key={doctor.emp_number} value={doctor.emp_number}>
                                            {doctorName(doctor)}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </div>
                    }
                >
                    {calendarError && <ErrorBanner message={calendarError} onRetry={() => void loadCalendar()} />}

                    {calendarLoading ? (
                        <LoadingState label="Loading calendar…" />
                    ) : groupedAppointments.length ? (
                        <div className="space-y-4">
                            {groupedAppointments.map(([date, appointments]) => (
                                <div key={date} className="overflow-hidden rounded-xl border border-slate-200">
                                    <div className="flex flex-wrap items-center gap-2 bg-accent-soft/50 px-4 py-2.5">
                                        <CalendarDays className="size-4 text-accent" />
                                        <span className="font-display font-extrabold text-ink">{formatDay(date)}</span>
                                        <StatusPill tone="soft">
                                            {appointments.length} {appointments.length === 1 ? "visit" : "visits"}
                                        </StatusPill>
                                    </div>
                                    <ul className="divide-y divide-slate-200">
                                        {appointments.length ? (
                                            appointments.map((appointment) => {
                                                const flags = calendar.risk_flags?.[appointment.id] || {};
                                                const checkedIn = Boolean(appointment.checked_in_at);

                                                return (
                                                    <li
                                                        key={appointment.id}
                                                        className="flex flex-col gap-3 px-4 py-3 hover:bg-accent-soft/25 sm:flex-row sm:items-center sm:justify-between"
                                                    >
                                                        <div className="min-w-0">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <Clock3 className="size-4 text-accent" />
                                                                <span className="font-bold text-ink">
                                                                    {formatWhen(appointment.scheduled_at)}
                                                                </span>
                                                                <StatusPill tone={statusTone(appointment.status)}>
                                                                    {pretty(appointment.status)}
                                                                </StatusPill>
                                                                {flags.no_show_risk && (
                                                                    <StatusPill tone="danger">
                                                                        <ShieldAlert className="mr-1 inline size-3" />
                                                                        No-show risk
                                                                    </StatusPill>
                                                                )}
                                                                {flags.outstanding_balance && (
                                                                    <StatusPill tone="danger">Balance due</StatusPill>
                                                                )}
                                                                {flags.missed_visits > 0 && (
                                                                    <StatusPill tone="warning">
                                                                        {flags.missed_visits} missed
                                                                    </StatusPill>
                                                                )}
                                                            </div>
                                                            <p className="mt-1 truncate text-xs text-slate-500">
                                                                {appointment.patient?.full_name || "—"} ·{" "}
                                                                {appointment.service?.service_name || "—"} ·{" "}
                                                                {doctorName(appointment.doctor)}
                                                            </p>
                                                        </div>
                                                        {canCheckIn && (
                                                            <Button
                                                                size="sm"
                                                                variant={checkedIn ? "secondary" : "primary"}
                                                                disabled={!canCheckInAppointment(appointment)}
                                                                onClick={() => void handleCheckIn(appointment)}
                                                            >
                                                                <UserRoundCheck className="size-4" />
                                                                {checkedIn ? "Checked in" : "Check in"}
                                                            </Button>
                                                        )}
                                                    </li>
                                                );
                                            })
                                        ) : (
                                            <li className="px-4 py-4 text-sm text-slate-500">No visits on this day.</li>
                                        )}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <EmptyState
                            title="No appointments in range"
                            description="Adjust the date or practitioner filter to see scheduled visits."
                        />
                    )}
                </Panel>

                <Panel
                    title="Conflict checker"
                    description="Check a practitioner's proposed slot before booking."
                >
                    <form onSubmit={handleCheckConflict} className="space-y-4">
                        <FormGrid className="sm:grid-cols-1">
                            <Field label="Practitioner">
                                <select
                                    required
                                    className={inputClass}
                                    value={conflictForm.staff_emp_number}
                                    onChange={(event) =>
                                        setConflictForm((current) => ({
                                            ...current,
                                            staff_emp_number: event.target.value,
                                        }))
                                    }
                                >
                                    <option value="">Choose practitioner…</option>
                                    {catalog.doctors.map((doctor) => (
                                        <option key={doctor.emp_number} value={doctor.emp_number}>
                                            {doctorName(doctor)}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field label="Proposed date & time">
                                <input
                                    required
                                    type="datetime-local"
                                    className={inputClass}
                                    value={conflictForm.scheduled_at}
                                    onChange={(event) =>
                                        setConflictForm((current) => ({
                                            ...current,
                                            scheduled_at: event.target.value,
                                        }))
                                    }
                                />
                            </Field>
                            <Field label="Ignore appointment ID" hint="Optional, for rescheduling an existing visit.">
                                <input
                                    type="number"
                                    min="1"
                                    className={inputClass}
                                    placeholder="e.g. 1042"
                                    value={conflictForm.ignore_appointment_id}
                                    onChange={(event) =>
                                        setConflictForm((current) => ({
                                            ...current,
                                            ignore_appointment_id: event.target.value,
                                        }))
                                    }
                                />
                            </Field>
                        </FormGrid>
                        <div className="flex justify-end">
                            <Button type="submit" disabled={checking || !conflictForm.scheduled_at}>
                                <CalendarClock className="size-4" />
                                {checking ? "Checking…" : "Check slot"}
                            </Button>
                        </div>
                    </form>

                    {conflictError && <ErrorBanner message={conflictError} />}

                    {conflictResult && (
                        <div
                            className={`mt-4 rounded-xl border px-4 py-3 ${
                                conflictResult.available
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                    : "border-red-200 bg-red-50 text-red-800"
                            }`}
                        >
                            <div className="flex items-center gap-2 text-sm font-extrabold">
                                {conflictResult.available ? (
                                    <CheckCircle2 className="size-4" />
                                ) : (
                                    <XCircle className="size-4" />
                                )}
                                {conflictResult.available ? "Slot is available" : "Slot is unavailable"}
                            </div>
                            <p className="mt-1 text-xs">
                                {conflictResult.reason || "No overlapping appointments were found."}
                            </p>
                            {Array.isArray(conflictResult.conflicts) && conflictResult.conflicts.length > 0 && (
                                <ul className="mt-2 space-y-1 text-xs">
                                    {conflictResult.conflicts.map((conflict) => (
                                        <li key={conflict.id}>
                                            {formatWhen(conflict.scheduled_at)} ·{" "}
                                            {conflict.patient?.full_name || conflict.patient_reg_number} ·{" "}
                                            {conflict.service?.service_name || "—"}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}
                </Panel>
            </div>

            <Panel
                title="Appointment waitlist"
                description="Prioritised requests waiting for an opening."
                actions={
                    <div className="flex flex-wrap gap-2">
                        <SearchInput
                            value={waitlistFilters.patient}
                            onChange={(value) => updateWaitlistFilter("patient", value)}
                            placeholder="Search patient…"
                            className="w-52"
                        />
                        <select
                            aria-label="Waitlist status"
                            className={`${inputClass} w-40`}
                            value={waitlistFilters.status}
                            onChange={(event) => updateWaitlistFilter("status", event.target.value)}
                        >
                            <option value="">All statuses</option>
                            <option value="pending">Pending</option>
                            <option value="offered">Offered</option>
                            <option value="fulfilled">Fulfilled</option>
                            <option value="cancelled">Cancelled</option>
                        </select>
                        <Button variant="secondary" onClick={() => void loadWaitlist()}>
                            <RefreshCw className="size-4" /> Refresh
                        </Button>
                    </div>
                }
            >
                {waitlistError && <ErrorBanner message={waitlistError} onRetry={() => void loadWaitlist()} />}

                {waitlistLoading ? (
                    <LoadingState label="Loading waitlist…" />
                ) : waitlist.length ? (
                    <Table headers={waitlistHeaders} dense>
                        {waitlist.map((entry) => {
                            const canOffer = canManage && !["fulfilled", "cancelled"].includes(entry.status);

                            return (
                                <tr key={entry.id} className="hover:bg-accent-soft/25">
                                    <td className="px-4 py-3">
                                        <span className="font-semibold text-ink">
                                            {entry.patient?.full_name || entry.patient_reg_number}
                                        </span>
                                        <span className="block text-[11px] text-slate-500">
                                            {entry.patient_reg_number}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">{entry.service?.service_name || entry.service_code}</td>
                                    <td className="px-4 py-3">{doctorName(entry.doctor)}</td>
                                    <td className="px-4 py-3 whitespace-nowrap">{formatWhen(entry.requested_for)}</td>
                                    <td className="px-4 py-3">
                                        <StatusPill
                                            tone={
                                                entry.priority === "high"
                                                    ? "danger"
                                                    : entry.priority === "low"
                                                        ? "neutral"
                                                        : "soft"
                                            }
                                        >
                                            {pretty(entry.priority)}
                                        </StatusPill>
                                    </td>
                                    <td className="px-4 py-3">
                                        <StatusPill
                                            tone={
                                                entry.status === "fulfilled"
                                                    ? "success"
                                                    : entry.status === "cancelled"
                                                        ? "danger"
                                                        : entry.status === "offered"
                                                            ? "warning"
                                                            : "soft"
                                            }
                                        >
                                            {pretty(entry.status)}
                                        </StatusPill>
                                    </td>
                                    <td className="max-w-48 px-4 py-3">
                                        <span className="block truncate text-slate-500" title={entry.notes || ""}>
                                            {entry.notes || "—"}
                                        </span>
                                    </td>
                                    {canManage && (
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-1">
                                                {canOffer && (
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleOfferWaitlist(entry)}
                                                        className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
                                                        aria-label={`Offer slot to ${entry.patient?.full_name || entry.patient_reg_number}`}
                                                        title="Offer next suitable slot"
                                                    >
                                                        <CheckCircle2 className="size-4" />
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => openWaitlistEdit(entry)}
                                                    className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent"
                                                    aria-label="Edit waitlist entry"
                                                >
                                                    <Pencil className="size-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => void handleDeleteWaitlist(entry)}
                                                    className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                                                    aria-label="Delete waitlist entry"
                                                >
                                                    <Trash2 className="size-4" />
                                                </button>
                                            </div>
                                        </td>
                                    )}
                                </tr>
                            );
                        })}
                    </Table>
                ) : (
                    <EmptyState
                        title="No waitlist entries"
                        description="Clear the filters or add a patient to the waitlist."
                        action={
                            canManage ? (
                                <Button onClick={openWaitlistCreate}>
                                    <Plus className="size-4" /> Waitlist patient
                                </Button>
                            ) : undefined
                        }
                    />
                )}
            </Panel>

            <Modal
                open={Boolean(editingWaitlist)}
                onClose={() => setEditingWaitlist(null)}
                title={isEditableWaitlistEntry ? "Edit waitlist entry" : "Add patient to waitlist"}
                description="Requests are matched to the first suitable slot for the selected service."
                size="lg"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setEditingWaitlist(null)}>
                            Cancel
                        </Button>
                        <Button type="submit" form="waitlist-form" disabled={savingWaitlist}>
                            {savingWaitlist ? "Saving…" : "Save entry"}
                        </Button>
                    </>
                }
            >
                <form id="waitlist-form" onSubmit={handleWaitlistSave}>
                    <FormGrid>
                        <Field label="Patient">
                            <select
                                required
                                disabled={isEditableWaitlistEntry}
                                className={inputClass}
                                value={waitlistForm.patient_reg_number}
                                onChange={(event) =>
                                    setWaitlistForm((current) => ({
                                        ...current,
                                        patient_reg_number: event.target.value,
                                    }))
                                }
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
                                required
                                disabled={isEditableWaitlistEntry}
                                className={inputClass}
                                value={waitlistForm.service_code}
                                onChange={(event) =>
                                    setWaitlistForm((current) => ({
                                        ...current,
                                        service_code: event.target.value,
                                        preferred_staff_emp_number: "",
                                    }))
                                }
                            >
                                <option value="">Choose service…</option>
                                {catalog.services.map((service) => (
                                    <option key={service.service_code} value={service.service_code}>
                                        {service.service_name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Preferred practitioner" hint="Leave blank to match any qualified practitioner.">
                            <select
                                disabled={isEditableWaitlistEntry}
                                className={inputClass}
                                value={waitlistForm.preferred_staff_emp_number}
                                onChange={(event) =>
                                    setWaitlistForm((current) => ({
                                        ...current,
                                        preferred_staff_emp_number: event.target.value,
                                    }))
                                }
                            >
                                <option value="">Any qualified practitioner</option>
                                {eligibleWaitlistDoctors.map((doctor) => (
                                    <option key={doctor.emp_number} value={doctor.emp_number}>
                                        {doctorName(doctor)}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Requested from">
                            <input
                                required
                                type="datetime-local"
                                className={inputClass}
                                value={waitlistForm.requested_for}
                                onChange={(event) =>
                                    setWaitlistForm((current) => ({
                                        ...current,
                                        requested_for: event.target.value,
                                    }))
                                }
                            />
                        </Field>
                        <Field label="Priority">
                            <select
                                className={inputClass}
                                value={waitlistForm.priority}
                                onChange={(event) =>
                                    setWaitlistForm((current) => ({ ...current, priority: event.target.value }))
                                }
                            >
                                <option value="low">Low</option>
                                <option value="normal">Normal</option>
                                <option value="high">High</option>
                            </select>
                        </Field>
                        {isEditableWaitlistEntry && (
                            <Field label="Status">
                                <select
                                    className={inputClass}
                                    value={waitlistForm.status}
                                    onChange={(event) =>
                                        setWaitlistForm((current) => ({ ...current, status: event.target.value }))
                                    }
                                >
                                    <option value="pending">Pending</option>
                                    <option value="offered">Offered</option>
                                    <option value="fulfilled">Fulfilled</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>
                            </Field>
                        )}
                        <Field label="Notes" className="sm:col-span-2">
                            <textarea
                                rows="3"
                                className={inputClass}
                                value={waitlistForm.notes}
                                onChange={(event) =>
                                    setWaitlistForm((current) => ({ ...current, notes: event.target.value }))
                                }
                            />
                        </Field>
                    </FormGrid>

                    {!isEditableWaitlistEntry && (
                        <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                            <AlertTriangle className="size-4 text-amber-600" />
                            Requests must be dated in the future and are checked against clinic hours.
                        </p>
                    )}
                </form>
            </Modal>
        </div>
    );
}
