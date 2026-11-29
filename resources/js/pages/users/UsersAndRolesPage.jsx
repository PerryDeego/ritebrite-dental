import { useState } from "react";
import { LockOpen, Pencil, Plus, RefreshCw, ShieldCheck, Trash2, Users } from "lucide-react";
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
import { errorMessage, formatDate } from "../../utils/api";
import { confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

const PERMISSIONS = ["patients", "appointments", "billing", "notifications", "reports"];
const SPECIALISATIONS = ["Dentist", "Dental Surgeon", "Orthodontist", "Administration"];

const emptyUser = {
    first_name: "",
    last_name: "",
    username: "",
    email: "",
    password: "",
    role: "front_desk",
    contact_number: "",
    specialisation: "Administration",
    is_locked: false,
};

const emptyRole = {
    name: "",
    slug: "",
    is_clinical: false,
    permissions: [],
};

export default function UsersAndRolesPage() {
    const users = useResource("/hr/users");
    const roles = useResource("/hr/roles");
    const [tab, setTab] = useState("users");
    const [userModal, setUserModal] = useState(null);
    const [roleModal, setRoleModal] = useState(null);
    const [userForm, setUserForm] = useState(emptyUser);
    const [roleForm, setRoleForm] = useState(emptyRole);
    const [saving, setSaving] = useState(false);

    const reload = () => {
        void users.load();
        void roles.load();
    };

    const openUserCreate = () => {
        setUserModal({ mode: "create" });
        setUserForm(emptyUser);
    };

    const openUserEdit = (user) => {
        const [firstName = "", ...lastNameParts] = String(user.name || "").split(" ");
        setUserModal({ mode: "edit", id: user.id });
        setUserForm({
            ...emptyUser,
            first_name: firstName,
            last_name: lastNameParts.join(" "),
            username: user.username,
            email: user.email,
            role: user.role,
            contact_number: user.staffMember?.contact_number || "",
            specialisation: user.staffMember?.specialisation || "Administration",
            is_locked: Boolean(user.is_locked),
        });
    };

    const handleUserSave = async (event) => {
        event.preventDefault();
        setSaving(true);

        try {
            const payload = { ...userForm };
            if (userModal.mode === "edit") delete payload.username;
            if (userModal.mode === "edit" && !payload.password) delete payload.password;

            const response = userModal.mode === "create"
                ? await api.post("/hr/users", payload)
                : await api.put(`/hr/users/${userModal.id}`, payload);

            await notifySuccess(response.data.message);
            setUserModal(null);
            reload();
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    const handleUserDelete = async (user) => {
        if (!(await confirmDelete(`user ${user.username}`))) return;

        try {
            const { data } = await api.delete(`/hr/users/${user.id}`);
            await notifySuccess(data.message);
            reload();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const handleUnlock = async (user) => {
        try {
            const { data } = await api.post(`/hr/users/${user.id}/unlock`);
            await notifySuccess(data.message);
            reload();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const openRoleCreate = () => {
        setRoleModal({ mode: "create" });
        setRoleForm(emptyRole);
    };

    const openRoleEdit = (role) => {
        setRoleModal({ mode: "edit", id: role.id });
        setRoleForm({
            ...emptyRole,
            name: role.name,
            slug: role.slug,
            is_clinical: Boolean(role.is_clinical),
            permissions: role.permissions || [],
        });
    };

    const togglePermission = (permission) => {
        setRoleForm((current) => ({
            ...current,
            permissions: current.permissions.includes(permission)
                ? current.permissions.filter((item) => item !== permission)
                : [...current.permissions, permission],
        }));
    };

    const handleRoleSave = async (event) => {
        event.preventDefault();
        setSaving(true);

        try {
            const payload = {
                name: roleForm.name,
                is_clinical: roleForm.is_clinical,
                permissions: roleForm.permissions,
                ...(roleModal.mode === "create" ? { slug: roleForm.slug } : {}),
            };

            const response = roleModal.mode === "create"
                ? await api.post("/hr/roles", payload)
                : await api.put(`/hr/roles/${roleModal.id}`, payload);

            await notifySuccess(response.data.message);
            setRoleModal(null);
            reload();
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    const handleRoleDelete = async (role) => {
        if (!(await confirmDelete(`role ${role.name}`))) return;

        try {
            const { data } = await api.delete(`/hr/roles/${role.id}`);
            await notifySuccess(data.message);
            reload();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    return (
        <div>
            <PageHeader
                eyebrow="Access control"
                title="Users & custom roles"
                description="Create staff accounts and tailor permissions with custom roles."
                actions={
                    <Button variant="secondary" onClick={reload}>
                        <RefreshCw className="size-4" /> Refresh
                    </Button>
                }
            />

            <ErrorBanner message={users.error || roles.error} onRetry={reload} />

            <div className="mb-5 flex gap-2">
                <button type="button" onClick={() => setTab("users")} className={`focus-ring inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold ${tab === "users" ? "accent-gradient text-white" : "border border-slate-300 bg-white text-slate-600 hover:bg-accent-soft/60"}`}>
                    <Users className="size-4" /> Accounts
                </button>
                <button type="button" onClick={() => setTab("roles")} className={`focus-ring inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold ${tab === "roles" ? "accent-gradient text-white" : "border border-slate-300 bg-white text-slate-600 hover:bg-accent-soft/60"}`}>
                    <ShieldCheck className="size-4" /> Roles
                </button>
            </div>

            {tab === "users" && (
                <Panel
                    title="Staff accounts"
                    description="Control who can sign in and what they can access."
                    actions={<Button onClick={openUserCreate}><Plus className="size-4" /> New user</Button>}
                >
                    {users.loading ? (
                        <LoadingState />
                    ) : users.records.length ? (
                        <Table headers={["User", "Role", "Speciality", "Status", "Created", "Actions"]}>
                            {users.records.map((user) => (
                                <tr key={user.id} className="hover:bg-accent-soft/25">
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-ink">{user.name}</p>
                                        <p className="text-xs text-slate-500">{user.username} · {user.email}</p>
                                    </td>
                                    <td className="px-4 py-3">{user.roleModel?.name || user.role}</td>
                                    <td className="px-4 py-3">{user.staffMember?.specialisation || "—"}</td>
                                    <td className="px-4 py-3">
                                        <StatusPill tone={user.is_locked ? "danger" : "success"}>
                                            {user.is_locked ? "Locked" : "Active"}
                                        </StatusPill>
                                    </td>
                                    <td className="px-4 py-3">{formatDate(user.created_at)}</td>
                                    <td className="px-4 py-3">
                                        <div className="flex gap-1">
                                            <button type="button" onClick={() => openUserEdit(user)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent" aria-label="Edit user">
                                                <Pencil className="size-4" />
                                            </button>
                                            {user.is_locked && (
                                                <button type="button" onClick={() => handleUnlock(user)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700" aria-label="Unlock user">
                                                    <LockOpen className="size-4" />
                                                </button>
                                            )}
                                            <button type="button" onClick={() => handleUserDelete(user)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label="Delete user">
                                                <Trash2 className="size-4" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </Table>
                    ) : (
                        <EmptyState title="No users found" description="Create an account to get started." action={<Button onClick={openUserCreate}>New user</Button>} />
                    )}
                </Panel>
            )}

            {tab === "roles" && (
                <Panel
                    title="Roles & permissions"
                    description="System roles cannot be deleted; custom roles are fully editable."
                    actions={<Button onClick={openRoleCreate}><Plus className="size-4" /> New role</Button>}
                >
                    {roles.loading ? (
                        <LoadingState />
                    ) : roles.records.length ? (
                        <Table headers={["Role", "Slug", "Clinical", "Users", "Permissions", "Actions"]}>
                            {roles.records.map((role) => (
                                <tr key={role.id} className="hover:bg-accent-soft/25">
                                    <td className="px-4 py-3 font-semibold text-ink">
                                        {role.name}
                                        {role.is_system && <StatusPill tone="soft">system</StatusPill>}
                                    </td>
                                    <td className="px-4 py-3 font-mono text-xs text-accent">{role.slug}</td>
                                    <td className="px-4 py-3">{role.is_clinical ? "Yes" : "No"}</td>
                                    <td className="px-4 py-3">{role.users_count}</td>
                                    <td className="px-4 py-3 text-xs text-slate-500">{(role.permissions || []).join(", ") || "—"}</td>
                                    <td className="px-4 py-3">
                                        <div className="flex gap-1">
                                            <button type="button" onClick={() => openRoleEdit(role)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent" aria-label="Edit role">
                                                <Pencil className="size-4" />
                                            </button>
                                            {!role.is_system && (
                                                <button type="button" onClick={() => handleRoleDelete(role)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label="Delete role">
                                                    <Trash2 className="size-4" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </Table>
                    ) : (
                        <EmptyState title="No roles found" description="Create a custom role to get started." action={<Button onClick={openRoleCreate}>New role</Button>} />
                    )}
                </Panel>
            )}

            <Modal
                open={Boolean(userModal)}
                onClose={() => setUserModal(null)}
                title={userModal?.mode === "create" ? "Create user" : "Edit user"}
                size="lg"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setUserModal(null)}>Cancel</Button>
                        <Button type="submit" form="user-form" disabled={saving}>{saving ? "Saving…" : "Save user"}</Button>
                    </>
                }
            >
                <form id="user-form" onSubmit={handleUserSave}>
                    <FormGrid>
                        <Field label="First name"><input required className={inputClass} value={userForm.first_name} onChange={(event) => setUserForm({ ...userForm, first_name: event.target.value })} /></Field>
                        <Field label="Last name"><input required className={inputClass} value={userForm.last_name} onChange={(event) => setUserForm({ ...userForm, last_name: event.target.value })} /></Field>
                        <Field label="Username"><input required disabled={userModal?.mode === "edit"} className={inputClass} value={userForm.username} onChange={(event) => setUserForm({ ...userForm, username: event.target.value })} /></Field>
                        <Field label="Email"><input type="email" required className={inputClass} value={userForm.email} onChange={(event) => setUserForm({ ...userForm, email: event.target.value })} /></Field>
                        <Field label="Role">
                            <select className={inputClass} value={userForm.role} onChange={(event) => setUserForm({ ...userForm, role: event.target.value })}>
                                {roles.records.map((role) => <option key={role.id} value={role.slug}>{role.name}</option>)}
                            </select>
                        </Field>
                        <Field label="Specialisation">
                            <select className={inputClass} value={userForm.specialisation} onChange={(event) => setUserForm({ ...userForm, specialisation: event.target.value })}>
                                {SPECIALISATIONS.map((value) => <option key={value} value={value}>{value}</option>)}
                            </select>
                        </Field>
                        <Field label="Contact number"><input className={inputClass} value={userForm.contact_number} onChange={(event) => setUserForm({ ...userForm, contact_number: event.target.value })} /></Field>
                        <Field label={userModal?.mode === "create" ? "Password" : "New password (optional)"}>
                            <input type="password" minLength="8" required={userModal?.mode === "create"} className={inputClass} value={userForm.password} onChange={(event) => setUserForm({ ...userForm, password: event.target.value })} />
                        </Field>
                        <Field label="Account state">
                            <select className={inputClass} value={userForm.is_locked ? "locked" : "active"} onChange={(event) => setUserForm({ ...userForm, is_locked: event.target.value === "locked" })}>
                                <option value="active">Active</option>
                                <option value="locked">Locked</option>
                            </select>
                        </Field>
                    </FormGrid>
                </form>
            </Modal>

            <Modal
                open={Boolean(roleModal)}
                onClose={() => setRoleModal(null)}
                title={roleModal?.mode === "create" ? "Create role" : "Edit role"}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setRoleModal(null)}>Cancel</Button>
                        <Button type="submit" form="role-form" disabled={saving}>{saving ? "Saving…" : "Save role"}</Button>
                    </>
                }
            >
                <form id="role-form" onSubmit={handleRoleSave}>
                    <FormGrid>
                        <Field label="Role name"><input required className={inputClass} value={roleForm.name} onChange={(event) => setRoleForm({ ...roleForm, name: event.target.value })} /></Field>
                        <Field label="Slug" hint="Auto-generated from the name when left blank.">
                            <input disabled={roleModal?.mode === "edit"} className={inputClass} value={roleForm.slug} onChange={(event) => setRoleForm({ ...roleForm, slug: event.target.value })} />
                        </Field>
                    </FormGrid>
                    <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
                        <input type="checkbox" className="size-4 accent-accent" checked={roleForm.is_clinical} onChange={(event) => setRoleForm({ ...roleForm, is_clinical: event.target.checked })} />
                        Clinical role (scoped to assigned patients)
                    </label>
                    <div className="mt-5">
                        <p className="mb-2 text-xs font-bold text-slate-700">Permissions</p>
                        <div className="flex flex-wrap gap-3">
                            {PERMISSIONS.map((permission) => (
                                <label key={permission} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm capitalize text-slate-700">
                                    <input type="checkbox" className="size-4 accent-accent" checked={roleForm.permissions.includes(permission)} onChange={() => togglePermission(permission)} />
                                    {permission}
                                </label>
                            ))}
                        </div>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
