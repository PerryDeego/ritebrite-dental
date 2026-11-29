import { useEffect, useMemo, useState } from "react";
import { BellRing, CalendarClock, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import api from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { useResource } from "../../hooks/use-resource";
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
    StatusPill,
    Table,
} from "../../components/ui/crud";
import { errorMessage, formatDate, toDateTimeLocal, toIsoString } from "../../utils/api";
import { confirmAction, confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

const emptyAppointment = {
    patient_reg_number: "",
    service_code: "",
    staff_emp_number: "",
    scheduled_at: "",
    notes: "",
    status: "scheduled",
};

export default function AppointmentsPage() {
    const { hasPermission } = useAuth();
    const appointments = useResource("/appointments", { filters: { date: "", status: "" } });
    const [catalog, setCatalog] = useState({ patients: [], services: [], doctors: [] });
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(emptyAppointment);
    const [saving, setSaving] = useState(false);

    const canManage = hasPermission("appointments") || hasPermission("*");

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

    const eligibleDoctors = useMemo(() => {
        const service = catalog.services.find((item) => item.service_code === form.service_code);

        if (!service) return catalog.doctors;

        return catalog.doctors.filter((doctor) => {
            const value = doctor.specialisation?.value || doctor.specialisation;
            return value === service.specialist_type;
        });
    }, [catalog.doctors, catalog.services, form.service_code]);

    const updateField = (key, value) => {
        setForm((current) => ({ ...current, [key]: value }));
    };

    const openCreate = () => {
        setEditing({ mode: "create" });
        setForm(emptyAppointment);
    };

    const openEdit = (appointment) => {
        setEditing({
            mode: "edit",
            id: appointment.id,
            scheduled_at: appointment.scheduled_at,
        });
        setForm({
            ...emptyAppointment,
            patient_reg_number: appointment.patient_reg_number,
            service_code: appointment.service_code,
            staff_emp_number: appointment.staff_emp_number,
            scheduled_at: toDateTimeLocal(appointment.scheduled_at),
            notes: appointment.notes || "",
            status: appointment.status,
        });
    };

    const handleSave = async (event) => {
        event.preventDefault();

        if (!editing) {
            return;
        }

        setSaving(true);

        try {
            const scheduledAt = toIsoString(form.scheduled_at);
            const payload = {
                patient_reg_number: form.patient_reg_number,
                service_code: form.service_code,
                staff_emp_number: form.staff_emp_number,
                notes: form.notes || null,
            };

            const isUnchangedSchedule = editing.mode === "edit"
                && scheduledAt
                && editing.scheduled_at
                && new Date(scheduledAt).getTime() === new Date(editing.scheduled_at).getTime();

            if (!isUnchangedSchedule) {
                payload.scheduled_at = scheduledAt;
            }

            let response;
            if (editing.mode === "create") {
                response = await api.post("/appointments", payload);
            } else {
                response = await api.put(`/appointments/${editing.id}`, {
                    ...payload,
                    status: form.status,
                });
            }

            await notifySuccess(response.data.message);
            setEditing(null);
            await appointments.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    const handleCancel = async (appointment) => {
        if (!(await confirmAction({
            title: `Cancel appointment?`,
            text: `${appointment.patient?.full_name} · ${formatDate(appointment.scheduled_at, true)}`,
            confirmButtonText: "Cancel appointment",
            icon: "warning",
        }))) return;

        try {
            const { data } = await api.patch(`/appointments/${appointment.id}/cancel`);
            await notifySuccess(data.message);
            await appointments.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const handleDelete = async (appointment) => {
        if (!(await confirmDelete(`appointment for ${appointment.patient?.full_name}`))) return;

        try {
            const { data } = await api.delete(`/appointments/${appointment.id}`);
            await notifySuccess(data.message);
            await appointments.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const handleDispatch = async () => {
        try {
            const { data } = await api.post("/appointments/reminders/dispatch");
            await notifySuccess(data.message);
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    return (
        <div>
            <PageHeader
                eyebrow="Scheduling"
                title="Appointments & reminders"
                description="Book visits, prevent double-booking and keep specialists routed correctly."
                actions={
                    <>
                        <Button variant="secondary" onClick={() => appointments.load()}>
                            <RefreshCw className="size-4" /> Refresh
                        </Button>
                        <Button variant="secondary" onClick={handleDispatch}>
                            <BellRing className="size-4" /> Dispatch reminders
                        </Button>
                        {canManage && (
                            <Button onClick={openCreate}>
                                <Plus className="size-4" /> Book visit
                            </Button>
                        )}
                    </>
                }
            />

            <ErrorBanner message={appointments.error} onRetry={() => appointments.load()} />

            <Panel
                title="Schedule"
                description="Filter by date and appointment status."
                actions={
                    <div className="flex flex-wrap gap-2">
                        <input
                            type="date"
                            className={`${inputClass} w-40`}
                            value={appointments.filters.date}
                            onChange={(event) => appointments.updateFilters({ date: event.target.value })}
                        />
                        <select
                            className={`${inputClass} w-40`}
                            value={appointments.filters.status}
                            onChange={(event) => appointments.updateFilters({ status: event.target.value })}
                        >
                            <option value="">All statuses</option>
                            <option value="scheduled">Scheduled</option>
                            <option value="completed">Completed</option>
                            <option value="missed">Missed</option>
                            <option value="cancelled">Cancelled</option>
                        </select>
                    </div>
                }
            >
                {appointments.loading ? (
                    <LoadingState />
                ) : appointments.records.length ? (
                    <Table headers={["When", "Patient", "Service", "Practitioner", "Status", "Actions"]}>
                        {appointments.records.map((appointment) => (
                            <tr key={appointment.id} className="hover:bg-accent-soft/25">
                                <td className="px-4 py-3 font-semibold text-ink">
                                    {formatDate(appointment.scheduled_at, true)}
                                </td>
                                <td className="px-4 py-3">{appointment.patient?.full_name || "—"}</td>
                                <td className="px-4 py-3">{appointment.service?.service_name || "—"}</td>
                                <td className="px-4 py-3">{appointment.doctor?.full_name || "—"}</td>
                                <td className="px-4 py-3">
                                    <StatusPill tone={appointment.status === "cancelled" ? "danger" : appointment.status === "completed" ? "success" : "soft"}>
                                        {appointment.status}
                                    </StatusPill>
                                </td>
                                <td className="px-4 py-3">
                                    <div className="flex gap-1">
                                        <button type="button" onClick={() => openEdit(appointment)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent" aria-label="Edit appointment">
                                            <Pencil className="size-4" />
                                        </button>
                                        {appointment.status === "scheduled" && (
                                            <button type="button" onClick={() => handleCancel(appointment)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700" aria-label="Cancel appointment">
                                                <CalendarClock className="size-4" />
                                            </button>
                                        )}
                                        <button type="button" onClick={() => handleDelete(appointment)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label="Delete appointment">
                                            <Trash2 className="size-4" />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </Table>
                ) : (
                    <EmptyState
                        title="No appointments found"
                        description="Clear the filters or book a new visit."
                        action={<Button onClick={openCreate}>Book visit</Button>}
                    />
                )}
            </Panel>

            <Modal
                open={Boolean(editing)}
                onClose={() => setEditing(null)}
                title={editing?.mode === "create" ? "Book an appointment" : "Edit appointment"}
                description="Doctors are filtered to match the selected service's speciality."
                size="lg"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button type="submit" form="appointment-form" disabled={saving}>
                            {saving ? "Saving…" : "Save appointment"}
                        </Button>
                    </>
                }
            >
                <form id="appointment-form" onSubmit={handleSave}>
                    <FormGrid>
                        <Field label="Patient">
                            <select required className={inputClass} value={form.patient_reg_number} onChange={(event) => updateField("patient_reg_number", event.target.value)}>
                                <option value="">Choose patient…</option>
                                {catalog.patients.map((patient) => (
                                    <option key={patient.reg_number} value={patient.reg_number}>
                                        {patient.full_name} · {patient.reg_number}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Service">
                            <select required className={inputClass} value={form.service_code} onChange={(event) => updateField("service_code", event.target.value)}>
                                <option value="">Choose service…</option>
                                {catalog.services.map((service) => (
                                    <option key={service.service_code} value={service.service_code}>
                                        {service.service_name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Practitioner">
                            <select required className={inputClass} value={form.staff_emp_number} onChange={(event) => updateField("staff_emp_number", event.target.value)}>
                                <option value="">Choose practitioner…</option>
                                {eligibleDoctors.map((doctor) => (
                                    <option key={doctor.emp_number} value={doctor.emp_number}>
                                        {doctor.full_name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label="Date & time">
                            <input required type="datetime-local" className={inputClass} value={form.scheduled_at} onChange={(event) => updateField("scheduled_at", event.target.value)} />
                        </Field>
                        {editing?.mode === "edit" && (
                            <Field label="Status">
                                <select className={inputClass} value={form.status} onChange={(event) => updateField("status", event.target.value)}>
                                    <option value="scheduled">Scheduled</option>
                                    <option value="completed">Completed</option>
                                    <option value="missed">Missed</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>
                            </Field>
                        )}
                        <Field label="Notes" className="sm:col-span-2">
                            <textarea rows="3" className={inputClass} value={form.notes} onChange={(event) => updateField("notes", event.target.value)} />
                        </Field>
                    </FormGrid>
                </form>
            </Modal>
        </div>
    );
}
