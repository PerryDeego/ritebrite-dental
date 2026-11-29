import { useState } from "react";
import { Link } from "react-router-dom";
import { Copy, Eye, KeyRound, Pencil, Plus, RefreshCw, Stethoscope, Trash2 } from "lucide-react";
import api from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { useResource } from "../../hooks/use-resource";
import PatientPortalManagement from "./PatientPortalManagement";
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
} from "../../components/ui/crud";
import { errorMessage, formatDate, formatMoney } from "../../utils/api";
import { confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

const emptyPatient = {
    first_name: "",
    last_name: "",
    email: "",
    phone_number: "",
    date_of_birth: "",
    gender: "",
    address: "",
    city: "",
    state: "",
    zip_code: "",
    allergies: "",
    card_balance: "",
    next_appt_date: "",
};

export default function PatientsPage() {
    const { hasRole } = useAuth();
    const patients = useResource("/patients", { filters: { search: "", page: 1, per_page: 20 } });
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(emptyPatient);
    const [detail, setDetail] = useState(null);
    const [saving, setSaving] = useState(false);
    const [passwordReset, setPasswordReset] = useState(null);
    const [resetResult, setResetResult] = useState(null);
    const [resetForm, setResetForm] = useState({ password: "", password_confirmation: "" });
    const [resetting, setResetting] = useState(false);

    const canDelete = hasRole("admin_hr");
    const canManagePortal = hasRole("admin_hr", "front_desk");
    const updateField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

    const openCreate = () => {
        setEditing({ mode: "create" });
        setForm(emptyPatient);
    };

    const openEdit = (patient) => {
        setEditing({ mode: "edit", reg_number: patient.reg_number });
        setForm({
            ...emptyPatient,
            ...patient,
            date_of_birth: patient.date_of_birth ? String(patient.date_of_birth).slice(0, 10) : "",
            next_appt_date: patient.next_appt_date ? String(patient.next_appt_date).slice(0, 10) : "",
        });
    };

    const handleSave = async (event) => {
        event.preventDefault();
        setSaving(true);

        try {
            const payload = {
                ...form,
                card_balance: form.card_balance === "" ? undefined : Number(form.card_balance),
                next_appt_date: form.next_appt_date || null,
            };
            const isCreate = editing.mode === "create";
            const response = await api({
                method: isCreate ? "post" : "put",
                url: isCreate ? "/patients" : `/patients/${editing.reg_number}`,
                data: payload,
            });

            await notifySuccess(response.data.message);
            setEditing(null);
            await patients.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (patient) => {
        if (!(await confirmDelete(`patient ${patient.full_name}`))) return;

        try {
            const { data } = await api.delete(`/patients/${patient.reg_number}`);
            await notifySuccess(data.message);
            await patients.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const openDetail = async (patient) => {
        try {
            const { data } = await api.get(`/patients/${patient.reg_number}`);
            setDetail(data);
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const reloadDetail = async () => {
        if (!detail) return;

        const { data } = await api.get(`/patients/${detail.reg_number}`);
        setDetail(data);
    };

    const openPasswordReset = (patient) => {
        setPasswordReset(patient);
        setResetResult(null);
        setResetForm({ password: "", password_confirmation: "" });
    };

    const updateResetField = (key, value) => {
        setResetForm((current) => ({ ...current, [key]: value }));
    };

    const handlePasswordReset = async (event) => {
        event.preventDefault();
        setResetting(true);

        try {
            const payload = resetForm.password ? resetForm : {};
            const { data } = await api.post(
                `/patients/${passwordReset.reg_number}/reset-password`,
                payload
            );

            setResetResult(data);
            await notifySuccess(data.message);
            await patients.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setResetting(false);
        }
    };

    const copyTemporaryPassword = async () => {
        try {
            await navigator.clipboard.writeText(resetResult.temporary_password);
            await notifySuccess("Password copied to clipboard.");
        } catch (error) {
            await notifyError("Could not copy the password. Select it and copy manually.");
        }
    };

    return (
        <div>
            <PageHeader
                eyebrow="Clinical records"
                title="Patients & records"
                description="Register patients, maintain contact details and review visit history."
                actions={
                    <>
                        <Button variant="secondary" onClick={() => patients.load()}>
                            <RefreshCw className="size-4" /> Refresh
                        </Button>
                        <Button onClick={openCreate}>
                            <Plus className="size-4" /> New patient
                        </Button>
                    </>
                }
            />

            <ErrorBanner message={patients.error} onRetry={() => patients.load()} />

            <Panel
                title="Patient directory"
                description="Search by name, registration number or phone."
                actions={
                    <SearchInput
                        className="w-56"
                        placeholder="Search patients…"
                        value={patients.filters.search}
                        onChange={(search) => patients.updateFilters({ search, page: 1 })}
                    />
                }
            >
                {patients.loading ? (
                    <LoadingState />
                ) : patients.records.length ? (
                    <>
                        <Table headers={["Reg. no.", "Patient", "Contact", "Balance", "Next visit", "Actions"]}>
                            {patients.records.map((patient) => (
                                <tr key={patient.reg_number} className="hover:bg-accent-soft/25">
                                    <td className="px-4 py-3 font-bold text-accent">{patient.reg_number}</td>
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-ink">{patient.full_name}</p>
                                        <p className="text-xs text-slate-500">{patient.email || "No email"}</p>
                                    </td>
                                    <td className="px-4 py-3">{patient.phone_number}</td>
                                    <td className="px-4 py-3">{formatMoney(patient.outstanding_balance)}</td>
                                    <td className="px-4 py-3">{formatDate(patient.next_appt_date)}</td>
                                    <td className="px-4 py-3">
                                        <div className="flex gap-1">
                                            <button type="button" onClick={() => openDetail(patient)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent" aria-label="View record">
                                                <Eye className="size-4" />
                                            </button>
                                            <button type="button" onClick={() => openEdit(patient)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent" aria-label="Edit patient">
                                                <Pencil className="size-4" />
                                            </button>
                                            {canDelete && (
                                                <button type="button" onClick={() => openPasswordReset(patient)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent" aria-label="Reset patient password">
                                                    <KeyRound className="size-4" />
                                                </button>
                                            )}
                                            {canDelete && (
                                                <button type="button" onClick={() => handleDelete(patient)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label="Delete patient">
                                                    <Trash2 className="size-4" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </Table>
                        <Pagination meta={patients.meta} onPage={(page) => patients.updateFilters({ page })} />
                    </>
                ) : (
                    <EmptyState
                        title="No patients found"
                        description="Adjust the search or register a new patient."
                        action={<Button onClick={openCreate}>Register patient</Button>}
                    />
                )}
            </Panel>

            <Modal
                open={Boolean(editing)}
                onClose={() => setEditing(null)}
                title={editing?.mode === "create" ? "Register patient" : "Edit patient record"}
                description="Required fields are marked by the form's validation."
                size="lg"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button type="submit" form="patient-form" disabled={saving}>
                            {saving ? "Saving…" : "Save patient"}
                        </Button>
                    </>
                }
            >
                <form id="patient-form" onSubmit={handleSave}>
                    <FormGrid>
                        <Field label="First name">
                            <input required className={inputClass} value={form.first_name} onChange={(event) => updateField("first_name", event.target.value)} />
                        </Field>
                        <Field label="Last name">
                            <input required className={inputClass} value={form.last_name} onChange={(event) => updateField("last_name", event.target.value)} />
                        </Field>
                        <Field label="Email">
                            <input type="email" className={inputClass} value={form.email ?? ""} onChange={(event) => updateField("email", event.target.value)} />
                        </Field>
                        <Field label="Phone number">
                            <input required className={inputClass} value={form.phone_number ?? ""} onChange={(event) => updateField("phone_number", event.target.value)} />
                        </Field>
                        <Field label="Date of birth">
                            <input type="date" required className={inputClass} value={form.date_of_birth ?? ""} onChange={(event) => updateField("date_of_birth", event.target.value)} />
                        </Field>
                        <Field label="Gender">
                            <select className={inputClass} value={form.gender ?? ""} onChange={(event) => updateField("gender", event.target.value)}>
                                <option value="">Select…</option>
                                <option value="Female">Female</option>
                                <option value="Male">Male</option>
                                <option value="Other">Other</option>
                            </select>
                        </Field>
                        <Field label="Address" className="sm:col-span-2">
                            <input required className={inputClass} value={form.address ?? ""} onChange={(event) => updateField("address", event.target.value)} />
                        </Field>
                        <Field label="City">
                            <input className={inputClass} value={form.city ?? ""} onChange={(event) => updateField("city", event.target.value)} />
                        </Field>
                        <Field label="State / Parish">
                            <input className={inputClass} value={form.state ?? ""} onChange={(event) => updateField("state", event.target.value)} />
                        </Field>
                        <Field label="Zip code">
                            <input className={inputClass} value={form.zip_code ?? ""} onChange={(event) => updateField("zip_code", event.target.value)} />
                        </Field>
                        <Field label="Health Card balance">
                            <input type="number" min="0" step="0.01" className={inputClass} value={form.card_balance ?? ""} onChange={(event) => updateField("card_balance", event.target.value)} />
                        </Field>
                        <Field label="Next appointment">
                            <input type="date" className={inputClass} value={form.next_appt_date ?? ""} onChange={(event) => updateField("next_appt_date", event.target.value)} />
                        </Field>
                        <Field label="Allergies" className="sm:col-span-2">
                            <textarea rows="3" className={inputClass} value={form.allergies ?? ""} onChange={(event) => updateField("allergies", event.target.value)} />
                        </Field>
                    </FormGrid>
                </form>
            </Modal>

            <Modal
                open={Boolean(detail)}
                onClose={() => setDetail(null)}
                title={detail ? `${detail.full_name} · ${detail.reg_number}` : "Patient record"}
                description="Full clinical record and financial history."
                size="xl"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setDetail(null)}>Close</Button>
                        {detail && (
                            <Link
                                to={`/patients/${detail.reg_number}/chart`}
                                className="focus-ring inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
                                onClick={() => setDetail(null)}
                            >
                                <Stethoscope className="h-4 w-4" />
                                Open clinical chart
                            </Link>
                        )}
                    </>
                }
            >
                {detail && (
                    <div className="space-y-6">
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {[
                                ["Phone", detail.phone_number],
                                ["Date of birth", formatDate(detail.date_of_birth)],
                                ["Card balance", formatMoney(detail.card_balance)],
                                ["Outstanding", formatMoney(detail.outstanding_balance)],
                            ].map(([label, value]) => (
                                <div key={label} className="rounded-xl bg-accent-soft/40 p-3">
                                    <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">{label}</p>
                                    <p className="mt-1 font-bold text-ink">{value || "—"}</p>
                                </div>
                            ))}
                        </div>

                        <div>
                            <h3 className="font-display mb-2 text-sm font-extrabold text-ink">Visit history</h3>
                            {detail.appointments?.length ? (
                                <Table headers={["Date", "Service", "Practitioner", "Status"]} dense>
                                    {detail.appointments.map((appointment) => (
                                        <tr key={appointment.id}>
                                            <td className="px-4 py-2">{formatDate(appointment.scheduled_at, true)}</td>
                                            <td className="px-4 py-2">{appointment.service?.service_name || "—"}</td>
                                            <td className="px-4 py-2">{appointment.doctor?.full_name || "—"}</td>
                                            <td className="px-4 py-2"><StatusPill tone="soft">{appointment.status}</StatusPill></td>
                                        </tr>
                                    ))}
                                </Table>
                            ) : (
                                <p className="text-sm text-slate-500">No visits recorded.</p>
                            )}
                        </div>

                        <div>
                            <h3 className="font-display mb-2 text-sm font-extrabold text-ink">Receipts</h3>
                            {detail.transactions?.length ? (
                                <Table headers={["Receipt", "Service", "Charged", "Paid"]} dense>
                                    {detail.transactions.map((transaction) => (
                                        <tr key={transaction.id}>
                                            <td className="px-4 py-2 font-semibold text-accent">{transaction.receipt_number}</td>
                                            <td className="px-4 py-2">{transaction.service?.service_name || "—"}</td>
                                            <td className="px-4 py-2">{formatMoney(transaction.amount_charged)}</td>
                                            <td className="px-4 py-2">{formatMoney(transaction.patient_paid)}</td>
                                        </tr>
                                    ))}
                                </Table>
                            ) : (
                                <p className="text-sm text-slate-500">No receipts issued.</p>
                            )}
                        </div>

                        {canManagePortal && (
                            <div className="border-t border-slate-200 pt-6">
                                <PatientPortalManagement patient={detail} onChanged={reloadDetail} />
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            <Modal
                open={Boolean(passwordReset)}
                onClose={() => setPasswordReset(null)}
                title={`Reset password · ${passwordReset?.full_name ?? ""}`}
                description="Leave the fields blank to generate a secure temporary password, or enter a new one yourself."
                footer={
                    resetResult ? (
                        <Button variant="secondary" onClick={() => setPasswordReset(null)}>Done</Button>
                    ) : (
                        <>
                            <Button variant="secondary" onClick={() => setPasswordReset(null)}>Cancel</Button>
                            <Button type="submit" form="patient-password-reset-form" disabled={resetting}>
                                {resetting ? "Resetting…" : "Reset password"}
                            </Button>
                        </>
                    )
                }
            >
                {resetResult ? (
                    <div className="space-y-4">
                        <div className="rounded-xl border border-accent-bright/40 bg-accent-soft/40 p-4">
                            <p className="text-xs font-bold text-accent">New patient password</p>
                            <p className="mt-2 break-all font-mono text-lg font-extrabold text-ink">
                                {resetResult.temporary_password}
                            </p>
                            <p className="mt-2 text-[11px] leading-5 text-slate-500">
                                Share this with {resetResult.patient?.full_name ?? "the patient"}. All
                                previous portal sessions have been signed out.
                            </p>
                        </div>
                        <Button variant="secondary" onClick={copyTemporaryPassword}>
                            <Copy className="size-4" /> Copy password
                        </Button>
                    </div>
                ) : (
                    <form id="patient-password-reset-form" onSubmit={handlePasswordReset}>
                        <FormGrid>
                            <Field label="New password (optional)" hint="Minimum 8 characters.">
                                <input
                                    type="password"
                                    minLength={8}
                                    autoComplete="new-password"
                                    className={inputClass}
                                    value={resetForm.password}
                                    onChange={(event) => updateResetField("password", event.target.value)}
                                />
                            </Field>
                            <Field label="Confirm new password (optional)">
                                <input
                                    type="password"
                                    minLength={8}
                                    autoComplete="new-password"
                                    className={inputClass}
                                    value={resetForm.password_confirmation}
                                    onChange={(event) => updateResetField("password_confirmation", event.target.value)}
                                />
                            </Field>
                        </FormGrid>
                    </form>
                )}
            </Modal>
        </div>
    );
}
