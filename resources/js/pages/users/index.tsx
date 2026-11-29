import { Head, router, useForm, usePage } from '@inertiajs/react';
import { KeyRound, Plus, ShieldCheck, UserPlus, Users } from 'lucide-react';
import Swal from 'sweetalert2';
import 'sweetalert2/dist/sweetalert2.min.css';
import { useMemo, useState, type FormEvent } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import AppLayout from '@/layouts/app-layout';
import { index } from '@/routes/users';
import type { BreadcrumbItem } from '@/types';

interface TenantUser {
    id: number;
    name: string;
    email: string;
    tenant_role_id: number | null;
    role_name: string | null;
    is_admin: boolean;
    is_active: boolean;
    deactivated_at: string | null;
}

interface TenantRole {
    id: number;
    name: string;
    is_system: boolean;
    permissions: string[];
    users_count: number;
}

interface PermissionOption {
    value: string;
    label: string;
    group: string;
}

interface Props {
    users: TenantUser[];
    roles: TenantRole[];
    permissions: PermissionOption[];
    canManageUsers: boolean;
    canManageRoles: boolean;
}

interface RoleForm {
    name: string;
    permissions: string[];
}

interface AccountForm {
    name: string;
    email: string;
    password: string;
    password_confirmation: string;
    tenant_role_id: string;
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Users & Roles', href: index.url() },
];

const toast = (title: string) => {
    void Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title,
        showConfirmButton: false,
        timer: 2600,
        timerProgressBar: true,
        customClass: {
            popup: 'border border-border bg-card text-card-foreground shadow-lg',
            title: 'text-sm font-medium',
        },
    });
};

function UserRoleSelect({
    user,
    roles,
}: {
    user: TenantUser;
    roles: TenantRole[];
}) {
    const [roleId, setRoleId] = useState(user.tenant_role_id?.toString() ?? '');
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState('');

    const assignRole = (nextRoleId: string) => {
        const previousRoleId = roleId;
        setRoleId(nextRoleId);
        setError('');
        setProcessing(true);

        router.patch(
            `/users/${user.id}/role`,
            { tenant_role_id: nextRoleId ? Number(nextRoleId) : null },
            {
                preserveScroll: true,
                onSuccess: () => toast('User role updated'),
                onError: (errors) => {
                    setRoleId(previousRoleId);
                    setError(errors.tenant_role_id ?? 'Unable to update this role.');
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <div className="min-w-44">
            <select
                value={roleId}
                onChange={(event) => assignRole(event.target.value)}
                disabled={processing}
                aria-label={`Role for ${user.name}`}
                className="h-9 w-full rounded-md border bg-background px-3 text-sm outline-none ring-offset-background focus:ring-2 focus:ring-ring disabled:opacity-50"
            >
                <option value="">No role</option>
                {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                        {role.name}
                    </option>
                ))}
            </select>
            {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
        </div>
    );
}

export default function UsersIndex({
    users,
    roles,
    permissions,
    canManageUsers,
    canManageRoles,
}: Props) {
    const { auth } = usePage<{ auth: { user: { id: number } } }>().props;
    const [isRoleDialogOpen, setIsRoleDialogOpen] = useState(false);
    const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false);
    const [editingRole, setEditingRole] = useState<TenantRole | null>(null);
    const roleForm = useForm<RoleForm>({ name: '', permissions: [] });
    const accountForm = useForm<AccountForm>({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
        tenant_role_id: '',
    });

    const permissionGroups = useMemo(
        () =>
            permissions.reduce<Record<string, PermissionOption[]>>((groups, permission) => {
                (groups[permission.group] ??= []).push(permission);
                return groups;
            }, {}),
        [permissions],
    );

    const openCreateRole = () => {
        setEditingRole(null);
        roleForm.setData({ name: '', permissions: [] });
        roleForm.clearErrors();
        setIsRoleDialogOpen(true);
    };

    const openEditRole = (role: TenantRole) => {
        setEditingRole(role);
        roleForm.setData({ name: role.name, permissions: role.permissions });
        roleForm.clearErrors();
        setIsRoleDialogOpen(true);
    };

    const closeRoleDialog = (open: boolean) => {
        if (!open && !roleForm.processing) {
            setIsRoleDialogOpen(false);
            setEditingRole(null);
        }
    };

    const handleSaveRole = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const options = {
            preserveScroll: true,
            onSuccess: () => {
                setIsRoleDialogOpen(false);
                setEditingRole(null);
                roleForm.reset();
                toast(editingRole ? 'Role updated' : 'Role created');
            },
        };

        if (editingRole) {
            roleForm.put(`/users/roles/${editingRole.id}`, options);
        } else {
            roleForm.post('/users/roles', options);
        }
    };

    const handleCreateAccount = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        accountForm.post('/users', {
            preserveScroll: true,
            onSuccess: () => {
                setIsAccountDialogOpen(false);
                accountForm.reset();
                toast('School account created');
            },
        });
    };

    const handleDeleteRole = async (role: TenantRole) => {
        const result = await Swal.fire({
            title: `Delete ${role.name}?`,
            text: 'This role can only be deleted after it has been unassigned from every user.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Delete role',
            cancelButtonText: 'Keep role',
            reverseButtons: true,
            buttonsStyling: false,
            customClass: {
                popup: 'rounded-2xl border border-border bg-background text-foreground shadow-2xl',
                title: 'text-xl font-semibold text-foreground',
                htmlContainer: 'text-sm text-muted-foreground',
                actions: 'gap-2',
                confirmButton:
                    'rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground transition hover:bg-destructive/90',
                cancelButton:
                    'rounded-md border bg-background px-4 py-2 text-sm font-medium transition hover:bg-muted',
            },
        });

        if (!result.isConfirmed) return;

        router.delete(`/users/roles/${role.id}`, {
            preserveScroll: true,
            onSuccess: () => toast('Role deleted'),
            onError: (errors) => {
                void Swal.fire({
                    title: 'Role was not deleted',
                    text: Object.values(errors).join(' ') || 'Please try again.',
                    icon: 'error',
                    confirmButtonText: 'Understood',
                    buttonsStyling: false,
                    customClass: {
                        popup: 'rounded-2xl border border-border bg-background text-foreground shadow-2xl',
                        confirmButton:
                            'rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground',
                    },
                });
            },
        });
    };

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Users & Roles" />

            <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 sm:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                        <p className="text-sm font-medium text-primary">Administration</p>
                        <h1 className="text-2xl font-semibold tracking-tight">Users &amp; roles</h1>
                        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                            Manage access for your school. Roles and permissions are private to this tenant.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {canManageUsers && (
                            <button
                                type="button"
                                onClick={() => setIsAccountDialogOpen(true)}
                                className="inline-flex h-9 items-center justify-center gap-2 rounded-md border bg-background px-4 text-sm font-medium shadow-sm transition hover:bg-muted"
                            >
                                <UserPlus className="size-4" />
                                Create account
                            </button>
                        )}
                        {canManageRoles && (
                            <button
                                type="button"
                                onClick={openCreateRole}
                                className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90"
                            >
                                <Plus className="size-4" />
                                Create role
                            </button>
                        )}
                    </div>
                </div>

                <section className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border bg-card p-5 shadow-sm">
                        <div className="flex items-center gap-3">
                            <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
                                <Users className="size-5" />
                            </div>
                            <div>
                                <p className="text-sm text-muted-foreground">School users</p>
                                <p className="text-2xl font-semibold">{users.length}</p>
                            </div>
                        </div>
                    </div>
                    <div className="rounded-xl border bg-card p-5 shadow-sm">
                        <div className="flex items-center gap-3">
                            <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
                                <ShieldCheck className="size-5" />
                            </div>
                            <div>
                                <p className="text-sm text-muted-foreground">Available roles</p>
                                <p className="text-2xl font-semibold">{roles.length}</p>
                            </div>
                        </div>
                    </div>
                    <div className="rounded-xl border bg-card p-5 shadow-sm">
                        <div className="flex items-center gap-3">
                            <div className="rounded-lg bg-primary/10 p-2.5 text-primary">
                                <KeyRound className="size-5" />
                            </div>
                            <div>
                                <p className="text-sm text-muted-foreground">Permission options</p>
                                <p className="text-2xl font-semibold">{permissions.length}</p>
                            </div>
                        </div>
                    </div>
                </section>

                {canManageUsers && (
                    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
                        <div className="border-b px-5 py-4">
                            <h2 className="font-semibold">People</h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                                Assign each account a role. Accounts are limited to your school.
                            </p>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[620px] text-left text-sm">
                                <thead className="border-b bg-muted/50 text-muted-foreground">
                                    <tr>
                                        <th className="px-5 py-3 font-medium">User</th>
                                        <th className="px-5 py-3 font-medium">Status</th>
                                        <th className="px-5 py-3 font-medium">Current role</th>
                                        <th className="px-5 py-3 font-medium">Assign role</th>
                                        <th className="px-5 py-3 font-medium text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {users.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="px-5 py-10 text-center text-muted-foreground"
                                            >
                                                No other users are registered with this school yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        users.map((user) => (
                                            <tr key={user.id} className="hover:bg-muted/30">
                                                <td className="px-5 py-3">
                                                    <p className="font-medium">{user.name}</p>
                                                    <p className="text-muted-foreground">{user.email}</p>
                                                </td>
                                                <td className="px-5 py-3">
                                                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${user.is_active ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-destructive/10 text-destructive'}`}>
                                                        {user.is_active ? 'Active' : 'Deactivated'}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3 text-muted-foreground">
                                                    {user.role_name ?? 'No role'}
                                                </td>
                                                <td className="px-5 py-3">
                                                    <UserRoleSelect user={user} roles={roles} />
                                                </td>
                                                <td className="px-5 py-3">
                                                    <div className="flex items-center justify-end gap-3">
                                                        <span className="text-xs text-muted-foreground">
                                                            {user.id === auth.user.id ? 'You' : user.is_active ? 'Enabled' : 'Disabled'}
                                                        </span>
                                                        <Switch
                                                            checked={user.is_active}
                                                            disabled={user.id === auth.user.id}
                                                            aria-label={`${user.is_active ? 'Deactivate' : 'Activate'} ${user.name}`}
                                                            onCheckedChange={(checked) => {
                                                                router.patch(`/users/${user.id}/active`, { is_active: checked }, {
                                                                    preserveScroll: true,
                                                                    onSuccess: () => toast(checked ? 'User account activated' : 'User account deactivated'),
                                                                    onError: (errors) => {
                                                                        void Swal.fire({
                                                                            title: 'Unable to update account',
                                                                            text: (errors.is_active as string) || 'Please try again.',
                                                                            icon: 'error',
                                                                            confirmButtonText: 'Understood',
                                                                            buttonsStyling: false,
                                                                            customClass: {
                                                                                popup: 'rounded-2xl border border-border bg-background text-foreground shadow-2xl',
                                                                                confirmButton: 'rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground',
                                                                            },
                                                                        });
                                                                    },
                                                                });
                                                            }}
                                                        />
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}

                <section className="space-y-3">
                    <div>
                        <h2 className="font-semibold">Role library</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Choose the exact areas each role can access and manage.
                        </p>
                    </div>
                    {roles.length === 0 ? (
                        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                            No roles have been configured for this school.
                        </div>
                    ) : (
                        <div className="grid gap-4 md:grid-cols-2">
                            {roles.map((role) => (
                                <article
                                    key={role.id}
                                    className="rounded-xl border bg-card p-5 shadow-sm"
                                >
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <h3 className="font-semibold">{role.name}</h3>
                                                {role.is_system && (
                                                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                                                        System
                                                    </span>
                                                )}
                                            </div>
                                            <p className="mt-1 text-sm text-muted-foreground">
                                                {role.users_count} assigned {role.users_count === 1 ? 'user' : 'users'}
                                                {' · '}
                                                {role.permissions.length} permissions
                                            </p>
                                        </div>
                                        {canManageRoles && !role.is_system && (
                                            <div className="flex shrink-0 gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => openEditRole(role)}
                                                    className="rounded-md border px-3 py-1.5 text-sm font-medium transition hover:bg-muted"
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => void handleDeleteRole(role)}
                                                    className="rounded-md border border-destructive/30 px-3 py-1.5 text-sm font-medium text-destructive transition hover:bg-destructive/10"
                                                >
                                                    Delete
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                    <div className="mt-4 flex flex-wrap gap-1.5">
                                        {role.permissions.length === 0 ? (
                                            <span className="text-xs text-muted-foreground">
                                                No permissions assigned
                                            </span>
                                        ) : (
                                            role.permissions.slice(0, 8).map((permission) => (
                                                <span
                                                    key={permission}
                                                    className="rounded-full border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground"
                                                >
                                                    {permission}
                                                </span>
                                            ))
                                        )}
                                        {role.permissions.length > 8 && (
                                            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                                                +{role.permissions.length - 8} more
                                            </span>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            </div>

            {canManageUsers && (
                <Dialog
                    open={isAccountDialogOpen}
                    onOpenChange={(open) => {
                        if (!open && !accountForm.processing) {
                            setIsAccountDialogOpen(false);
                            accountForm.reset();
                            accountForm.clearErrors();
                        } else if (open) {
                            setIsAccountDialogOpen(true);
                        }
                    }}
                >
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Create school account</DialogTitle>
                            <DialogDescription>
                                Set up a login for a student, teacher, or staff member. Assign a role to control access.
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleCreateAccount} className="space-y-4">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="grid gap-2">
                                    <label htmlFor="account_name" className="text-sm font-medium">Name</label>
                                    <input
                                        id="account_name"
                                        value={accountForm.data.name}
                                        onChange={(event) => accountForm.setData('name', event.target.value)}
                                        required
                                        maxLength={255}
                                        autoComplete="name"
                                        className="h-9 rounded-md border bg-background px-3 text-sm"
                                    />
                                    {accountForm.errors.name && <p className="text-xs text-destructive">{accountForm.errors.name}</p>}
                                </div>
                                <div className="grid gap-2">
                                    <label htmlFor="account_email" className="text-sm font-medium">Email</label>
                                    <input
                                        id="account_email"
                                        type="email"
                                        value={accountForm.data.email}
                                        onChange={(event) => accountForm.setData('email', event.target.value)}
                                        required
                                        maxLength={255}
                                        autoComplete="email"
                                        className="h-9 rounded-md border bg-background px-3 text-sm"
                                    />
                                    {accountForm.errors.email && <p className="text-xs text-destructive">{accountForm.errors.email}</p>}
                                </div>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="grid gap-2">
                                    <label htmlFor="account_password" className="text-sm font-medium">Initial password</label>
                                    <input
                                        id="account_password"
                                        type="password"
                                        value={accountForm.data.password}
                                        onChange={(event) => accountForm.setData('password', event.target.value)}
                                        required
                                        minLength={12}
                                        autoComplete="new-password"
                                        className="h-9 rounded-md border bg-background px-3 text-sm"
                                    />
                                    {accountForm.errors.password && <p className="text-xs text-destructive">{accountForm.errors.password}</p>}
                                </div>
                                <div className="grid gap-2">
                                    <label htmlFor="account_password_confirmation" className="text-sm font-medium">Confirm password</label>
                                    <input
                                        id="account_password_confirmation"
                                        type="password"
                                        value={accountForm.data.password_confirmation}
                                        onChange={(event) => accountForm.setData('password_confirmation', event.target.value)}
                                        required
                                        minLength={12}
                                        autoComplete="new-password"
                                        className="h-9 rounded-md border bg-background px-3 text-sm"
                                    />
                                </div>
                            </div>
                            <div className="grid gap-2">
                                <label htmlFor="account_role" className="text-sm font-medium">Role</label>
                                <select
                                    id="account_role"
                                    value={accountForm.data.tenant_role_id}
                                    onChange={(event) => accountForm.setData('tenant_role_id', event.target.value)}
                                    required
                                    className="h-9 rounded-md border bg-background px-3 text-sm"
                                >
                                    <option value="">Select a role</option>
                                    {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                                </select>
                                {accountForm.errors.tenant_role_id && <p className="text-xs text-destructive">{accountForm.errors.tenant_role_id}</p>}
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Share the initial password securely. The user can change it from account settings after signing in.
                            </p>
                            <DialogFooter>
                                <button
                                    type="button"
                                    onClick={() => setIsAccountDialogOpen(false)}
                                    disabled={accountForm.processing}
                                    className="h-9 rounded-md border px-4 text-sm font-medium hover:bg-muted disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={accountForm.processing || roles.length === 0}
                                    className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                                >
                                    {accountForm.processing ? 'Creating…' : 'Create account'}
                                </button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            )}

            {canManageRoles && (
                <Dialog open={isRoleDialogOpen} onOpenChange={closeRoleDialog}>
                    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                        <DialogHeader>
                            <DialogTitle>{editingRole ? 'Edit role' : 'Create a role'}</DialogTitle>
                            <DialogDescription>
                                Assign a clear name and choose the permissions this role needs.
                            </DialogDescription>
                        </DialogHeader>

                        <form onSubmit={handleSaveRole} className="space-y-5">
                            <div className="grid gap-2">
                                <label htmlFor="tenant-role-name" className="text-sm font-medium">
                                    Role name
                                </label>
                                <input
                                    id="tenant-role-name"
                                    value={roleForm.data.name}
                                    onChange={(event) => roleForm.setData('name', event.target.value)}
                                    maxLength={80}
                                    required
                                    autoFocus
                                    className="h-9 w-full rounded-md border bg-background px-3 text-sm outline-none ring-offset-background focus:ring-2 focus:ring-ring"
                                />
                                {roleForm.errors.name && (
                                    <p className="text-sm text-destructive">{roleForm.errors.name}</p>
                                )}
                            </div>

                            <fieldset className="space-y-4">
                                <legend className="mb-2 text-sm font-medium">Permissions</legend>
                                {Object.entries(permissionGroups).map(([group, groupPermissions]) => (
                                    <div key={group} className="rounded-lg border p-4">
                                        <h3 className="mb-3 text-sm font-semibold">{group}</h3>
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            {groupPermissions.map((permission) => (
                                                <label
                                                    key={permission.value}
                                                    className="flex cursor-pointer items-start gap-2.5 text-sm"
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={roleForm.data.permissions.includes(permission.value)}
                                                        onChange={(event) => {
                                                            const selected = roleForm.data.permissions;
                                                            roleForm.setData(
                                                                'permissions',
                                                                event.target.checked
                                                                    ? [...selected, permission.value]
                                                                    : selected.filter((value) => value !== permission.value),
                                                            );
                                                        }}
                                                        className="mt-0.5 size-4 rounded border-input accent-primary"
                                                    />
                                                    <span>{permission.label}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                                {roleForm.errors.permissions && (
                                    <p className="text-sm text-destructive">
                                        {roleForm.errors.permissions}
                                    </p>
                                )}
                            </fieldset>

                            <DialogFooter>
                                <button
                                    type="button"
                                    onClick={() => closeRoleDialog(false)}
                                    disabled={roleForm.processing}
                                    className="h-9 rounded-md border px-4 text-sm font-medium transition hover:bg-muted disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={roleForm.processing}
                                    className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
                                >
                                    {roleForm.processing
                                        ? 'Saving…'
                                        : editingRole
                                          ? 'Save changes'
                                          : 'Create role'}
                                </button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            )}
        </AppLayout>
    );
}
