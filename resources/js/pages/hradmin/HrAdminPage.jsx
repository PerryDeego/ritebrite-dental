import { useCallback, useEffect, useState } from "react";
import { LockOpen, Pencil, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import api from "../../api/client";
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
import { errorMessage } from "../../utils/api";
import { confirmAction, confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

const SPECIALISATIONS = ["Dentist", "Dental Surgeon", "Orthodontist", "Administration"];
const ROLES = ["admin_hr", "front_desk", "dentist", "dental_assistant", "dental_surgeon", "orthodontist"];

const emptyStaff = {
    first_name: "",
    last_name: "",
    contact_number: "",
    specialisation: "Dentist",
    username: "",
    password: "",
    role: "front_desk",
    is_active: true,
};

export default function HrAdminPage() {
    const staff = useResource("/hr/staff", { immediate: false });
    const loadStaff = staff.load;
    const staffCount = staff.records.length;
    const [tab, setTab] = useState("config");
    const [config, setConfig] = useState(null);
    const [configError, setConfigError] = useState(null);
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(emptyStaff);
    const [saving, setSaving] = useState(false);

    const loadConfig = useCallback(async () => {
        try {
            const { data } = await api.get("/hr/config");
            setConfig(data.config);
            if (!staffCount) await loadStaff();
        } catch (error) {
            setConfigError(errorMessage(error));
        }
    }, [loadStaff, staffCount]);

    useEffect(() => {
        void loadConfig();
        void loadStaff();
    }, [loadConfig, loadStaff]);

    const updateField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

    const handleConfigSave = async (event) => {
        event.preventDefault();
        try {
            const { data } = await api.put("/hr/config", {
                insurance_pct: Number(config.insurance_pct),
                patient_copay_pct: Number(config.patient_copay_pct),
                card_max_limit: Number(config.card_max_limit),
                usd_to_jmd_rate: Number(config.usd_to_jmd_rate),
                reminder_lead_hrs: Number(config.reminder_lead_hrs),
                recall_inactive_days: Number(config.recall_inactive_days),
            });
            setConfig(data.config);
            await notifySuccess(data.message);
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const openCreate = () => {
        setEditing({ mode: "create" });
        setForm(emptyStaff);
    };

    const openEdit = (member) => {
        setEditing({ mode: "edit", emp_number: member.emp_number });
        setForm({
            ...emptyStaff,
            first_name: member.first_name,
            last_name: member.last_name,
            contact_number: member.contact_number,
            specialisation: member.specialisation?.value || member.specialisation,
            role: member.user?.role || "front_desk",
            is_active: member.is_active,
        });
    };

    const handleSaveStaff = async (event) => {
        event.preventDefault();
        setSaving(true);

        try {
            const payload = { ...form };
            if (editing.mode === "edit") delete payload.username;
            if (editing.mode === "edit" && !payload.password) delete payload.password;

            const response = editing.mode === "create"
                ? await api.post("/hr/staff", payload)
                : await api.put(`/hr/staff/${editing.emp_number}`, payload);

            await notifySuccess(response.data.message);
            setEditing(null);
            await staff.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (member) => {
        if (!(await confirmDelete(`staff member ${member.full_name}`))) return;

        try {
            const { data } = await api.delete(`/hr/staff/${member.emp_number}`);
            await notifySuccess(data.message);
            await staff.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const handleUnlock = async (member) => {
        if (!member.user) return;

        try {
            const { data } = await api.post(`/hr/users/${member.user.id}/unlock`);
            await notifySuccess(data.message);
            await staff.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const handleServiceSave = async (service) => {
        try {
            const { data } = await api.put(`/hr/services/${service.service_code}`, {
                base_cost: Number(service.base_cost),
                currency: service.currency,
                is_active: Boolean(service.is_active),
            });
            await notifySuccess(data.message);
            await loadConfig();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const tabs = [
        ["config", "Configuration"],
        ["staff", "Staff accounts"],
        ["services", "Service catalogue"],
    ];

    return (
        <div>
            <PageHeader
                eyebrow="Administration"
                title="HR & system configuration"
                description="Manage clinic rules, staff onboarding and the service price book."
                actions={
                    <Button variant="secondary" onClick={() => { void loadConfig(); void staff.load(); }}>
                        <RefreshCw className="size-4" /> Refresh
                    </Button>
                }
            />

            <div className="mb-5 flex flex-wrap gap-2">
                {tabs.map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => setTab(key)}
                        className={`focus-ring rounded-lg px-4 py-2 text-sm font-bold transition ${tab === key ? "accent-gradient text-white" : "border border-slate-300 bg-white text-slate-600 hover:bg-accent-soft/60"}`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <ErrorBanner message={configError || staff.error} onRetry={() => { void loadConfig(); void staff.load(); }} />

            {tab === "config" && (
                <Panel title="Clinic rules" description="These values drive reminders, recalls and Health Card billing.">
                    {config ? (
                        <form onSubmit={handleConfigSave}>
                            <FormGrid>
                                {[
                                    ["insurance_pct", "Insurance coverage (%)"],
                                    ["patient_copay_pct", "Patient co-pay (%)"],
                                    ["card_max_limit", "Health Card max limit"],
                                    ["usd_to_jmd_rate", "USD → JMD rate"],
                                    ["reminder_lead_hrs", "Reminder lead hours"],
                                    ["recall_inactive_days", "Recall after inactive days"],
                                ].map(([key, label]) => (
                                    <Field key={key} label={label}>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            required
                                            className={inputClass}
                                            value={config[key] ?? ""}
                                            onChange={(event) => setConfig((current) => ({ ...current, [key]: event.target.value }))}
                                        />
                                    </Field>
                                ))}
                            </FormGrid>
                            <div className="mt-5">
                                <Button type="submit">
                                    <Save className="size-4" /> Save configuration
                                </Button>
                            </div>
                        </form>
                    ) : (
                        <LoadingState label="Loading configuration…" />
                    )}
                </Panel>
            )}

            {tab === "staff" && (
                <Panel
                    title="Staff accounts"
                    description="Onboard, edit, lock and remove team members."
                    actions={<Button onClick={openCreate}><Plus className="size-4" /> Onboard staff</Button>}
                >
                    {staff.loading ? (
                        <LoadingState />
                    ) : staff.records.length ? (
                        <Table headers={["Staff", "Speciality", "Role", "Status", "Actions"]}>
                            {staff.records.map((member) => (
                                <tr key={member.emp_number} className="hover:bg-accent-soft/25">
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-ink">{member.full_name}</p>
                                        <p className="text-xs text-slate-500">{member.emp_number} · {member.contact_number}</p>
                                    </td>
                                    <td className="px-4 py-3">{member.specialisation?.value || member.specialisation}</td>
                                    <td className="px-4 py-3">{member.user?.role || "—"}</td>
                                    <td className="px-4 py-3">
                                        <StatusPill tone={member.is_active ? "success" : "danger"}>
                                            {member.is_active ? "Active" : "Inactive"}
                                        </StatusPill>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex gap-1">
                                            <button type="button" onClick={() => openEdit(member)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent" aria-label="Edit staff">
                                                <Pencil className="size-4" />
                                            </button>
                                            {member.user?.is_locked && (
                                                <button type="button" onClick={() => handleUnlock(member)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700" aria-label="Unlock account">
                                                    <LockOpen className="size-4" />
                                                </button>
                                            )}
                                            <button type="button" onClick={() => handleDelete(member)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label="Delete staff">
                                                <Trash2 className="size-4" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </Table>
                    ) : (
                        <EmptyState title="No staff records" description="Onboard your first team member." action={<Button onClick={openCreate}>Onboard staff</Button>} />
                    )}
                </Panel>
            )}

            {tab === "services" && (
                <Panel title="Service catalogue" description="Edit base price, currency and availability.">
                    {config?.services?.length ? (
                        <Table headers={["Code", "Service", "Base cost", "Currency", "Active", ""]}>
                            {config.services.map((service, index) => (
                                <ServiceRow
                                    key={service.service_code}
                                    service={service}
                                    index={index}
                                    onChange={(updated) => setConfig((current) => ({
                                        ...current,
                                        services: current.services.map((item) => item.service_code === updated.service_code ? updated : item),
                                    }))}
                                    onSave={handleServiceSave}
                                />
                            ))}
                        </Table>
                    ) : (
                        <EmptyState title="No services found" description="Seed the service catalogue to get started." />
                    )}
                </Panel>
            )}

            <Modal
                open={Boolean(editing)}
                onClose={() => setEditing(null)}
                title={editing?.mode === "create" ? "Onboard staff member" : "Edit staff member"}
                size="lg"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button type="submit" form="staff-form" disabled={saving}>{saving ? "Saving…" : "Save staff"}</Button>
                    </>
                }
            >
                <form id="staff-form" onSubmit={handleSaveStaff}>
                    <FormGrid>
                        <Field label="First name">
                            <input required className={inputClass} value={form.first_name} onChange={(event) => updateField("first_name", event.target.value)} />
                        </Field>
                        <Field label="Last name">
                            <input required className={inputClass} value={form.last_name} onChange={(event) => updateField("last_name", event.target.value)} />
                        </Field>
                        <Field label="Contact number">
                            <input required className={inputClass} value={form.contact_number} onChange={(event) => updateField("contact_number", event.target.value)} />
                        </Field>
                        <Field label="Specialisation">
                            <select className={inputClass} value={form.specialisation} onChange={(event) => updateField("specialisation", event.target.value)}>
                                {SPECIALISATIONS.map((value) => <option key={value} value={value}>{value}</option>)}
                            </select>
                        </Field>
                        <Field label="Role">
                            <select className={inputClass} value={form.role} onChange={(event) => updateField("role", event.target.value)}>
                                {ROLES.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
                            </select>
                        </Field>
                        <Field label={editing?.mode === "create" ? "Password" : "New password (optional)"}>
                            <input type="password" minLength="8" required={editing?.mode === "create"} className={inputClass} value={form.password} onChange={(event) => updateField("password", event.target.value)} />
                        </Field>
                        {editing?.mode === "create" && (
                            <Field label="Username">
                                <input required className={inputClass} value={form.username} onChange={(event) => updateField("username", event.target.value)} />
                            </Field>
                        )}
                        <Field label="Active">
                            <select className={inputClass} value={form.is_active ? "yes" : "no"} onChange={(event) => updateField("is_active", event.target.value === "yes")}>
                                <option value="yes">Active</option>
                                <option value="no">Inactive</option>
                            </select>
                        </Field>
                    </FormGrid>
                </form>
            </Modal>
        </div>
    );
}

function ServiceRow({ service, index, onChange, onSave }) {
    return (
        <tr className="hover:bg-accent-soft/25">
            <td className="px-4 py-2 font-bold text-accent">{service.service_code}</td>
            <td className="px-4 py-2">{service.service_name}</td>
            <td className="px-4 py-2">
                <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={`${inputClass} w-28 py-1.5`}
                    value={service.base_cost}
                    onChange={(event) => onChange({ ...service, base_cost: event.target.value })}
                />
            </td>
            <td className="px-4 py-2">
                <select className={`${inputClass} w-24 py-1.5`} value={service.currency} onChange={(event) => onChange({ ...service, currency: event.target.value })}>
                    <option value="JMD">JMD</option>
                    <option value="USD">USD</option>
                </select>
            </td>
            <td className="px-4 py-2">
                <input
                    type="checkbox"
                    className="size-4 accent-accent"
                    checked={Boolean(service.is_active)}
                    onChange={(event) => onChange({ ...service, is_active: event.target.checked })}
                    aria-label={`Service ${index + 1} active`}
                />
            </td>
            <td className="px-4 py-2 text-right">
                <Button size="sm" variant="secondary" onClick={() => onSave(service)}>Save</Button>
            </td>
        </tr>
    );
}
