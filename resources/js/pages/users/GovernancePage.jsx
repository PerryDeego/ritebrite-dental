import { useCallback, useEffect, useState } from "react";
import {
    Check,
    ChevronLeft,
    ChevronRight,
    Monitor,
    RefreshCw,
    ScrollText,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    X,
} from "lucide-react";
import api from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { useResource } from "../../hooks/use-resource";
import {
    Button,
    EmptyState,
    ErrorBanner,
    Field,
    LoadingState,
    PageHeader,
    Panel,
    SearchInput,
    StatusPill,
    Table,
    inputClass,
} from "../../components/ui/crud";
import { errorMessage, formatDate } from "../../utils/api";
import { confirmAction, confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

const EMPTY_AUDIT_FILTERS = { action: "", entity: "", date_from: "", date_to: "", page: 1, per_page: 20 };

function humanize(value) {
    return String(value)
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (character) => character.toUpperCase());
}

function displayValue(value) {
    if (value === null || value === undefined || value === "") return "—";
    if (Array.isArray(value)) return value.length ? value.join(", ") : "—";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
}

function formatMetadata(metadata) {
    if (!metadata) return "—";
    if (typeof metadata === "object") return JSON.stringify(metadata);

    try {
        const parsed = JSON.parse(metadata);
        return typeof parsed === "string" ? parsed : JSON.stringify(parsed);
    } catch {
        return String(metadata);
    }
}

function auditParams(filters) {
    return {
        action: filters.action.trim() || undefined,
        entity: filters.entity.trim() || undefined,
        date_from: filters.date_from || undefined,
        date_to: filters.date_to || undefined,
        page: Number(filters.page) || 1,
        per_page: Number(filters.per_page) || 20,
    };
}

function actionTone(action) {
    const normalised = String(action || "").toUpperCase();
    if (normalised.includes("DELETE") || normalised.includes("REVOKE") || normalised.includes("LOCK")) return "danger";
    if (normalised.includes("CREATE") || normalised.includes("STORE") || normalised.includes("CHECKOUT")) return "success";
    return "soft";
}

function AdminOnlyPanel() {
    return (
        <Panel
            title="Restricted area"
            description="These controls are limited to the Admin/HR role."
        >
            <EmptyState
                title="Admin/HR access required"
                description="Audit logs and the role matrix are not available to this account. Your own active sessions remain available in the Sessions tab."
            />
        </Panel>
    );
}

export default function GovernancePage() {
    const { hasRole } = useAuth();
    const isAdmin = hasRole("admin_hr");

    const sessions = useResource("/governance/sessions");
    const audits = useResource("/hr/audit-logs", { filters: EMPTY_AUDIT_FILTERS, immediate: false });

    const [tab, setTab] = useState("sessions");
    const [auditFilters, setAuditFilters] = useState(EMPTY_AUDIT_FILTERS);
    const [matrix, setMatrix] = useState({ permissions: [], roles: [] });
    const [matrixLoading, setMatrixLoading] = useState(false);
    const [matrixError, setMatrixError] = useState(null);
    const [revokingId, setRevokingId] = useState(null);

    useEffect(() => {
        if (isAdmin && tab === "audit") {
            void audits.load(auditParams(auditFilters));
        }
    }, [isAdmin, tab, auditFilters, audits.load]);

    const loadMatrix = useCallback(async () => {
        if (!isAdmin) return;

        setMatrixLoading(true);
        setMatrixError(null);

        try {
            const { data } = await api.get("/hr/role-matrix");
            setMatrix({ permissions: data.permissions || [], roles: data.roles || [] });
        } catch (requestError) {
            setMatrixError(errorMessage(requestError));
        } finally {
            setMatrixLoading(false);
        }
    }, [isAdmin]);

    useEffect(() => {
        if (isAdmin && tab === "matrix") void loadMatrix();
    }, [isAdmin, tab, loadMatrix]);

    const reload = () => {
        void sessions.load();

        if (isAdmin && tab === "audit") void audits.load(auditParams(auditFilters));
        if (isAdmin && tab === "matrix") void loadMatrix();
    };

    const updateAuditFilter = (key, value) => {
        setAuditFilters((current) => ({
            ...current,
            [key]: value,
            page: key === "page" ? value : 1,
        }));
    };

    const handleRevoke = async (session) => {
        const confirmed = session.is_current
            ? await confirmAction({
                title: "Revoke your current session?",
                text: "This token is used for your current sign-in. Revoking it will sign you out immediately.",
                confirmButtonText: "Revoke & sign out",
                icon: "warning",
            })
            : await confirmDelete(`session ${session.name || session.username || session.id}`);

        if (!confirmed) return;

        setRevokingId(session.id);

        try {
            const { data } = await api.delete(`/governance/sessions/${session.id}`);
            await notifySuccess(data.message);

            if (session.is_current) {
                localStorage.removeItem("ritebrite_token");
                localStorage.removeItem("ritebrite_user");
                window.location.replace("/login");
                return;
            }

            await sessions.load();
        } catch (requestError) {
            await notifyError(errorMessage(requestError));
        } finally {
            setRevokingId(null);
        }
    };

    const meta = audits.meta;
    const canGoBack = Boolean(meta && Number(meta.current_page) > 1);
    const canGoForward = Boolean(meta && Number(meta.current_page) < Number(meta.last_page));

    return (
        <div>
            <PageHeader
                eyebrow="Security"
                title="Access governance"
                description="Review active staff sessions, audit activity and the effective role permission matrix."
                actions={
                    <Button variant="secondary" onClick={reload}>
                        <RefreshCw className="size-4" /> Refresh
                    </Button>
                }
            />

            <ErrorBanner message={sessions.error} onRetry={sessions.load} />

            <div className="mb-5 flex flex-wrap gap-2">
                <button
                    type="button"
                    onClick={() => setTab("sessions")}
                    className={`focus-ring inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold ${tab === "sessions" ? "accent-gradient text-white" : "border border-slate-300 bg-white text-slate-600 hover:bg-accent-soft/60"}`}
                >
                    <Monitor className="size-4" /> Sessions
                </button>
                {isAdmin && (
                    <button
                        type="button"
                        onClick={() => setTab("audit")}
                        className={`focus-ring inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold ${tab === "audit" ? "accent-gradient text-white" : "border border-slate-300 bg-white text-slate-600 hover:bg-accent-soft/60"}`}
                    >
                        <ScrollText className="size-4" /> Audit log
                    </button>
                )}
                {isAdmin && (
                    <button
                        type="button"
                        onClick={() => setTab("matrix")}
                        className={`focus-ring inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold ${tab === "matrix" ? "accent-gradient text-white" : "border border-slate-300 bg-white text-slate-600 hover:bg-accent-soft/60"}`}
                    >
                        <ShieldCheck className="size-4" /> Role matrix
                    </button>
                )}
                {!isAdmin && (
                    <span className="inline-flex items-center gap-2 rounded-lg border border-accent-bright/40 bg-accent-soft/50 px-3 py-2 text-xs font-bold text-accent">
                        <ShieldAlert className="size-4" /> Audit log and role matrix require Admin/HR access
                    </span>
                )}
            </div>

            {tab === "sessions" && (
                <Panel
                    title="Active staff sessions"
                    description="Bearer tokens that can currently access the staff API."
                >
                    {sessions.loading ? (
                        <LoadingState />
                    ) : sessions.records.length ? (
                        <Table
                            headers={["Staff user", "Token", "Abilities", "Last used", "Created", "Expires", "State", "Actions"]}
                            dense
                        >
                            {sessions.records.map((session) => (
                                <tr key={session.id} className="hover:bg-accent-soft/25">
                                    <td className="px-4 py-2">
                                        <p className="font-semibold text-ink">{session.user || "—"}</p>
                                        <p className="text-xs text-slate-500">{session.username || "—"}</p>
                                    </td>
                                    <td className="px-4 py-2 font-mono text-xs text-accent">{session.name || "—"}</td>
                                    <td className="px-4 py-2 text-xs text-slate-600">
                                        {displayValue(session.abilities)}
                                    </td>
                                    <td className="px-4 py-2">{formatDate(session.last_used_at, true)}</td>
                                    <td className="px-4 py-2">{formatDate(session.created_at, true)}</td>
                                    <td className="px-4 py-2">{formatDate(session.expires_at, true)}</td>
                                    <td className="px-4 py-2">
                                        <StatusPill tone={session.is_current ? "soft" : "neutral"}>
                                            {session.is_current ? "Current session" : "Active"}
                                        </StatusPill>
                                    </td>
                                    <td className="px-4 py-2 text-right">
                                        <button
                                            type="button"
                                            disabled={revokingId === session.id}
                                            onClick={() => void handleRevoke(session)}
                                            title={session.is_current ? "Revoking this session signs you out" : "Revoke this session"}
                                            className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                                            aria-label={session.is_current ? "Revoke current session" : `Revoke session ${session.name || session.id}`}
                                        >
                                            <Trash2 className="size-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </Table>
                    ) : (
                        <EmptyState
                            title="No active sessions"
                            description="Bearer tokens issued to staff accounts will appear here."
                        />
                    )}
                </Panel>
            )}

            {tab === "audit" && (
                !isAdmin ? (
                    <AdminOnlyPanel />
                ) : (
                    <Panel
                        title="Audit log"
                        description="Security and record-change events from across the practice."
                        actions={
                            <Button variant="secondary" size="sm" onClick={() => setAuditFilters(EMPTY_AUDIT_FILTERS)}>
                                Clear filters
                            </Button>
                        }
                    >
                        <ErrorBanner message={audits.error} onRetry={() => void audits.load(auditParams(auditFilters))} />

                        <div className="mb-4 grid gap-4 md:grid-cols-4">
                            <div>
                                <p className="mb-1.5 text-xs font-bold text-slate-700">Action</p>
                                <SearchInput
                                    placeholder="Search actions…"
                                    value={auditFilters.action}
                                    onChange={(action) => updateAuditFilter("action", action)}
                                />
                            </div>
                            <Field label="Entity">
                                <input
                                    className={inputClass}
                                    placeholder="e.g. appointments"
                                    value={auditFilters.entity}
                                    onChange={(event) => updateAuditFilter("entity", event.target.value)}
                                />
                            </Field>
                            <Field label="From">
                                <input
                                    type="date"
                                    className={inputClass}
                                    value={auditFilters.date_from}
                                    onChange={(event) => updateAuditFilter("date_from", event.target.value)}
                                />
                            </Field>
                            <Field label="To">
                                <input
                                    type="date"
                                    className={inputClass}
                                    value={auditFilters.date_to}
                                    onChange={(event) => updateAuditFilter("date_to", event.target.value)}
                                />
                            </Field>
                        </div>

                        <div className="mb-4 flex flex-wrap items-center gap-3">
                            <Field label="Rows per page" className="w-32">
                                <select
                                    className={inputClass}
                                    value={auditFilters.per_page}
                                    onChange={(event) => updateAuditFilter("per_page", Number(event.target.value))}
                                >
                                    {[10, 20, 50].map((size) => (
                                        <option key={size} value={size}>{size}</option>
                                    ))}
                                </select>
                            </Field>
                            <p className="text-xs font-semibold text-slate-500">
                                {meta ? `${meta.total ?? audits.records.length} event(s)` : `${audits.records.length} event(s)`}
                            </p>
                        </div>

                        {audits.loading ? (
                            <LoadingState />
                        ) : audits.records.length ? (
                            <>
                                <Table headers={["When", "User", "Action", "Target", "IP address", "Metadata"]} dense>
                                    {audits.records.map((log) => (
                                        <tr key={log.id} className="hover:bg-accent-soft/25">
                                            <td className="px-4 py-2 whitespace-nowrap">{formatDate(log.created_at, true)}</td>
                                            <td className="px-4 py-2">
                                                <p className="font-semibold text-ink">{log.user?.name || "System"}</p>
                                                {log.user?.username && <p className="text-xs text-slate-500">{log.user.username}</p>}
                                            </td>
                                            <td className="px-4 py-2">
                                                <StatusPill tone={actionTone(log.action)}>{humanize(log.action || "unknown")}</StatusPill>
                                            </td>
                                            <td className="px-4 py-2 text-xs text-slate-600">
                                                {log.target_entity ? `${humanize(log.target_entity)} #${log.target_id || "—"}` : "—"}
                                            </td>
                                            <td className="px-4 py-2 font-mono text-xs text-slate-600">{log.ip_address || "—"}</td>
                                            <td className="px-4 py-2">
                                                <code className="block max-w-xs truncate text-xs text-slate-600" title={formatMetadata(log.metadata)}>
                                                    {formatMetadata(log.metadata)}
                                                </code>
                                            </td>
                                        </tr>
                                    ))}
                                </Table>

                                {meta && Number(meta.last_page) > 1 && (
                                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                                        <span>
                                            Page {meta.current_page} of {meta.last_page} · {meta.total} records
                                        </span>
                                        <div className="flex gap-2">
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                disabled={!canGoBack}
                                                onClick={() => updateAuditFilter("page", Number(meta.current_page) - 1)}
                                            >
                                                <ChevronLeft className="size-3.5" /> Previous
                                            </Button>
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                disabled={!canGoForward}
                                                onClick={() => updateAuditFilter("page", Number(meta.current_page) + 1)}
                                            >
                                                Next <ChevronRight className="size-3.5" />
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </>
                        ) : (
                            <EmptyState
                                title="No audit events found"
                                description="Adjust the filters or check back after staff activity is recorded."
                            />
                        )}
                    </Panel>
                )
            )}

            {tab === "matrix" && (
                !isAdmin ? (
                    <AdminOnlyPanel />
                ) : (
                    <Panel
                        title="Role permission matrix"
                        description="Effective permissions by role, including wildcard access."
                        actions={
                            <Button variant="secondary" size="sm" onClick={() => void loadMatrix()}>
                                <RefreshCw className="size-3.5" /> Reload matrix
                            </Button>
                        }
                    >
                        <ErrorBanner message={matrixError} onRetry={loadMatrix} />

                        {matrixLoading ? (
                            <LoadingState />
                        ) : matrix.roles.length ? (
                            <Table
                                headers={[
                                    "Role",
                                    "Users",
                                    "Clinical",
                                    "System",
                                    ...matrix.permissions.map(humanize),
                                ]}
                                dense
                            >
                                {matrix.roles.map((role) => (
                                    <tr key={role.id} className="hover:bg-accent-soft/25">
                                        <td className="px-4 py-2">
                                            <p className="font-semibold text-ink">{role.name}</p>
                                            <p className="font-mono text-xs text-accent">{role.slug}</p>
                                        </td>
                                        <td className="px-4 py-2">{role.users_count ?? 0}</td>
                                        <td className="px-4 py-2">
                                            <StatusPill tone={role.is_clinical ? "soft" : "neutral"}>
                                                {role.is_clinical ? "Yes" : "No"}
                                            </StatusPill>
                                        </td>
                                        <td className="px-4 py-2">
                                            <StatusPill tone={role.is_system ? "warning" : "neutral"}>
                                                {role.is_system ? "System" : "Custom"}
                                            </StatusPill>
                                        </td>
                                        {matrix.permissions.map((permission) => {
                                            const enabled = role.matrix && Object.prototype.hasOwnProperty.call(role.matrix, permission)
                                                ? Boolean(role.matrix[permission])
                                                : (role.permissions || []).includes("*") || (role.permissions || []).includes(permission);

                                            return (
                                                <td key={permission} className="px-4 py-2 text-center">
                                                    {enabled ? (
                                                        <span title="Allowed" className="inline-flex items-center gap-1 text-xs font-bold text-accent">
                                                            <Check className="size-4" /> <span className="sr-only">Allowed</span>
                                                        </span>
                                                    ) : (
                                                        <span title="Not allowed" className="inline-flex items-center gap-1 text-xs text-slate-400">
                                                            <X className="size-4 text-accent-rose-dark" /> <span className="sr-only">Not allowed</span>
                                                        </span>
                                                    )}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                            </Table>
                        ) : (
                            <EmptyState
                                title="No roles configured"
                                description="Create staff roles to see their permission matrix here."
                            />
                        )}
                    </Panel>
                )
            )}
        </div>
    );
}
