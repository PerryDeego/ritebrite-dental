import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Pencil, Plus, RefreshCw, SlidersHorizontal, Sparkles, Trash2 } from "lucide-react";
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
    Pagination,
    Panel,
    SearchInput,
    StatusPill,
    Table,
} from "../../components/ui/crud";
import { errorMessage, formatDate, toDateTimeLocal, toIsoString } from "../../utils/api";
import { confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

const emptyReplyForm = {
    title: "",
    category: "",
    body: "",
    is_active: true,
};

const asTagList = (tags) => {
    if (Array.isArray(tags)) return tags;
    if (typeof tags === "string" && tags.trim()) return tags.split(",").map((tag) => tag.trim());
    return [];
};

const displayName = (row) =>
    row.visitor_name
    || row.patient_name
    || row.patient?.full_name
    || `Conversation #${row.id}`;

const isPastDue = (value) => {
    if (!value) return false;

    const date = new Date(String(value).replace(" ", "T"));
    return !Number.isNaN(date.getTime()) && date.getTime() < Date.now();
};

const statusTone = (status) => {
    const value = String(status || "").toLowerCase();

    if (value === "closed" || value === "converted") return "success";
    if (value === "pending" || value === "new") return "warning";
    if (value === "assigned") return "soft";
    return "neutral";
};

const priorityTone = (priority) => {
    if (priority === "urgent") return "danger";
    if (priority === "high") return "warning";
    if (priority === "low") return "neutral";
    return "soft";
};

export default function InboxOperationsPage() {
    const { hasPermission } = useAuth();
    const canManage = hasPermission("inbox") || hasPermission("*");

    const slaBoard = useResource("/inbox/sla-board");
    const cannedReplies = useResource("/inbox/canned-replies", { filters: { category: "" } });
    const conversations = useResource("/inbox/conversations", {
        filters: { status: "", source: "", search: "", per_page: 15 },
    });

    const [busyId, setBusyId] = useState(null);
    const [triageTarget, setTriageTarget] = useState(null);
    const [triageForm, setTriageForm] = useState({ priority: "normal", tags: "", sla_due_at: "" });
    const [replyEditor, setReplyEditor] = useState(null);
    const [replyForm, setReplyForm] = useState(emptyReplyForm);
    const [savingReply, setSavingReply] = useState(false);
    const [deletingReplyId, setDeletingReplyId] = useState(null);
    const [replyCategories, setReplyCategories] = useState([]);

    const loadReplyCategories = useCallback(async () => {
        const { data } = await api.get("/inbox/canned-replies");
        if (Array.isArray(data)) {
            setReplyCategories(
                Array.from(new Set(data.map((reply) => reply.category).filter(Boolean))).sort()
            );
        }
    }, []);

    useEffect(() => {
        void loadReplyCategories().catch(() => {
            // The filtered canned-reply panel owns the visible error state.
        });
    }, [loadReplyCategories]);

    const refreshAll = () => {
        void slaBoard.load();
        void cannedReplies.load();
        void conversations.load();
    };

    const reloadAfterTriage = async () => {
        await Promise.all([slaBoard.load(), conversations.load()]);
    };

    const handleAutoTriage = async (conversationId) => {
        setBusyId(conversationId);

        try {
            const { data } = await api.post(`/inbox/conversations/${conversationId}/auto-triage`);
            await notifySuccess(data.message);
            await reloadAfterTriage();
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setBusyId(null);
        }
    };

    const openTriage = (conversation) => {
        setTriageTarget({
            id: conversation.id,
            label: displayName(conversation),
        });
        setTriageForm({
            priority: conversation.priority || "normal",
            tags: asTagList(conversation.tags).join(", "),
            sla_due_at: toDateTimeLocal(conversation.sla_due_at),
        });
    };

    const updateTriageField = (key, value) => {
        setTriageForm((current) => ({ ...current, [key]: value }));
    };

    const handleTriageSave = async (event) => {
        event.preventDefault();
        if (!triageTarget) return;

        setBusyId(triageTarget.id);

        try {
            const { data } = await api.patch(`/inbox/conversations/${triageTarget.id}/triage`, {
                priority: triageForm.priority,
                tags: triageForm.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
                sla_due_at: triageForm.sla_due_at ? toIsoString(triageForm.sla_due_at) : null,
            });

            await notifySuccess(data.message);
            setTriageTarget(null);
            await reloadAfterTriage();
        } catch (error) {
            await notifyError(errorMessage(error, "Could not update conversation triage."));
        } finally {
            setBusyId(null);
        }
    };

    const openCreateReply = () => {
        setReplyEditor({ mode: "create" });
        setReplyForm(emptyReplyForm);
    };

    const openEditReply = (reply) => {
        setReplyEditor({ mode: "edit", id: reply.id });
        setReplyForm({
            title: reply.title || "",
            category: reply.category || "",
            body: reply.body || "",
            is_active: Boolean(reply.is_active),
        });
    };

    const updateReplyField = (key, value) => {
        setReplyForm((current) => ({ ...current, [key]: value }));
    };

    const handleReplySave = async (event) => {
        event.preventDefault();
        if (!replyEditor) return;

        setSavingReply(true);

        const payload = {
            title: replyForm.title.trim(),
            category: replyForm.category.trim() || null,
            body: replyForm.body.trim(),
            is_active: replyForm.is_active,
        };

        try {
            const { data } = replyEditor.mode === "create"
                ? await api.post("/inbox/canned-replies", payload)
                : await api.put(`/inbox/canned-replies/${replyEditor.id}`, payload);

            await notifySuccess(data.message);
            setReplyEditor(null);
            await Promise.all([cannedReplies.load(), loadReplyCategories()]);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not save this canned reply."));
        } finally {
            setSavingReply(false);
        }
    };

    const handleReplyDelete = async (reply) => {
        if (!(await confirmDelete(`canned reply "${reply.title}"`))) return;

        setDeletingReplyId(reply.id);

        try {
            const { data } = await api.delete(`/inbox/canned-replies/${reply.id}`);
            await notifySuccess(data.message);
            await Promise.all([cannedReplies.load(), loadReplyCategories()]);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not delete this canned reply."));
        } finally {
            setDeletingReplyId(null);
        }
    };

    const categories = replyCategories;

    const overdueCount = slaBoard.records.filter((row) => row.is_overdue).length;
    const urgentCount = slaBoard.records.filter((row) => row.priority === "urgent").length;

    return (
        <div>
            <PageHeader
                eyebrow="Inbox operations"
                title="Triage & saved replies"
                description="Keep the conversation queue within SLA, apply clinic triage rules, and maintain the shared reply library."
                actions={
                    <>
                        <Button variant="secondary" onClick={refreshAll}>
                            <RefreshCw className="size-4" /> Refresh
                        </Button>
                        <Link
                            to="/inbox"
                            className="focus-ring inline-flex items-center gap-2 rounded-lg border border-accent-bright/50 bg-white px-4 py-2.5 text-sm font-bold text-accent transition hover:bg-accent-soft/60"
                        >
                            <ExternalLink className="size-4" /> Open shared inbox
                        </Link>
                    </>
                }
            />

            <Panel
                title="SLA board"
                description="Open and pending conversations with a response deadline, ordered by due date."
            >
                <ErrorBanner message={slaBoard.error} onRetry={() => slaBoard.load()} />

                {slaBoard.loading ? (
                    <LoadingState label="Loading SLA board…" />
                ) : (
                    <>
                        <div className="mb-4 grid gap-3 sm:grid-cols-3">
                            {[
                                { label: "Tracked conversations", value: slaBoard.records.length },
                                { label: "Overdue", value: overdueCount, highlight: true },
                                { label: "Urgent priority", value: urgentCount },
                            ].map((card) => (
                                <div
                                    key={card.label}
                                    className={`rounded-xl border px-4 py-3 ${
                                        card.highlight
                                            ? "border-rose-200 bg-rose-50 text-rose-700"
                                            : "border-slate-200/80 bg-paper/70"
                                    }`}
                                >
                                    <p className="text-[11px] font-extrabold tracking-[0.12em] uppercase opacity-75">
                                        {card.label}
                                    </p>
                                    <p className="font-display mt-1 text-xl font-extrabold">{card.value}</p>
                                </div>
                            ))}
                        </div>

                        {slaBoard.records.length ? (
                            <Table headers={["Conversation", "Status", "Priority", "Tags", "SLA due", "Response", "Actions"]} dense>
                                {slaBoard.records.map((row) => (
                                    <tr
                                        key={row.id}
                                        className={row.is_overdue ? "bg-rose-50/70 hover:bg-rose-50" : "hover:bg-accent-soft/25"}
                                    >
                                        <td className="px-4 py-3 font-semibold text-ink">{displayName(row)}</td>
                                        <td className="px-4 py-3 capitalize">{row.status || "open"}</td>
                                        <td className="px-4 py-3">
                                            <StatusPill tone={priorityTone(row.priority)}>
                                                {row.priority || "normal"}
                                            </StatusPill>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex flex-wrap gap-1">
                                                {asTagList(row.tags).length ? (
                                                    asTagList(row.tags).map((tag) => (
                                                        <StatusPill key={tag} tone="neutral">{tag}</StatusPill>
                                                    ))
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-slate-600">{formatDate(row.sla_due_at, true)}</td>
                                        <td className="px-4 py-3">
                                            <StatusPill tone={row.is_overdue ? "danger" : "success"}>
                                                {row.is_overdue ? "Overdue" : "On track"}
                                            </StatusPill>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => void handleAutoTriage(row.id)}
                                                    disabled={!canManage || busyId === row.id}
                                                    aria-label={`Auto-triage ${displayName(row)}`}
                                                    title="Apply triage rules"
                                                    className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                                                >
                                                    <Sparkles className="size-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openTriage(row)}
                                                    disabled={!canManage}
                                                    aria-label={`Manually triage ${displayName(row)}`}
                                                    title="Manual triage"
                                                    className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                                                >
                                                    <SlidersHorizontal className="size-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                        ) : (
                            <EmptyState
                                title="No conversations on the SLA board"
                                description="Auto-triage a conversation below to assign a priority and response deadline."
                            />
                        )}
                    </>
                )}
            </Panel>

            <div className="mt-6 grid gap-6 xl:grid-cols-2">
                <Panel
                    title="Canned replies"
                    description="Reusable answers for billing, appointment and clinical questions."
                    actions={
                        <div className="flex flex-wrap gap-2">
                            <select
                                aria-label="Filter canned replies by category"
                                className={`${inputClass} w-auto min-w-36`}
                                value={cannedReplies.filters.category}
                                onChange={(event) => cannedReplies.updateFilters({ category: event.target.value })}
                            >
                                <option value="">All categories</option>
                                {categories.map((category) => (
                                    <option key={category} value={category}>{category}</option>
                                ))}
                            </select>
                            {canManage && (
                                <Button size="sm" onClick={openCreateReply}>
                                    <Plus className="size-3.5" /> New reply
                                </Button>
                            )}
                        </div>
                    }
                >
                    <ErrorBanner message={cannedReplies.error} onRetry={() => cannedReplies.load()} />

                    {cannedReplies.loading ? (
                        <LoadingState label="Loading saved replies…" />
                    ) : cannedReplies.records.length ? (
                        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200">
                            {cannedReplies.records.map((reply) => (
                                <div key={reply.id} className="bg-white px-4 py-3 hover:bg-accent-soft/25">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="font-semibold text-ink">{reply.title}</p>
                                            <p className="text-[11px] text-slate-500">
                                                {reply.category || "Uncategorised"} · by {reply.created_by || "unknown"}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <StatusPill tone={reply.is_active ? "success" : "neutral"}>
                                                {reply.is_active ? "Active" : "Inactive"}
                                            </StatusPill>
                                            {canManage && (
                                                <div className="flex gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditReply(reply)}
                                                        aria-label={`Edit ${reply.title}`}
                                                        className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent"
                                                    >
                                                        <Pencil className="size-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleReplyDelete(reply)}
                                                        disabled={deletingReplyId === reply.id}
                                                        aria-label={`Delete ${reply.title}`}
                                                        className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                                                    >
                                                        <Trash2 className="size-4" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <p className="mt-2 line-clamp-2 text-xs whitespace-pre-wrap text-slate-600">
                                        {reply.body}
                                    </p>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <EmptyState title="No saved replies" description="Create a canned reply to speed up common answers." />
                    )}
                </Panel>

                <Panel
                    title="Conversation queue"
                    description="Filter and triage the shared inbox. Open a conversation in the inbox itself to read or reply to the full thread."
                    actions={
                        <select
                            aria-label="Filter conversations by status"
                            className={`${inputClass} w-auto min-w-32`}
                            value={conversations.filters.status}
                            onChange={(event) => conversations.updateFilters({ status: event.target.value, page: 1 })}
                        >
                            <option value="">All statuses</option>
                            <option value="open">Open</option>
                            <option value="pending">Pending</option>
                            <option value="closed">Closed</option>
                        </select>
                    }
                >
                    <div className="mb-4 flex flex-col gap-2 sm:flex-row">
                        <SearchInput
                            className="flex-1"
                            placeholder="Search conversations…"
                            value={conversations.filters.search}
                            onChange={(search) => conversations.updateFilters({ search, page: 1 })}
                        />
                        <select
                            aria-label="Filter conversations by source"
                            className={`${inputClass} w-auto min-w-28`}
                            value={conversations.filters.source}
                            onChange={(event) => conversations.updateFilters({ source: event.target.value, page: 1 })}
                        >
                            <option value="">All sources</option>
                            <option value="website">Website</option>
                            <option value="messenger">Messenger</option>
                            <option value="patient">Patient portal</option>
                            <option value="staff">Staff</option>
                        </select>
                    </div>

                    <ErrorBanner message={conversations.error} onRetry={() => conversations.load()} />

                    {conversations.loading ? (
                        <LoadingState label="Loading conversation queue…" />
                    ) : conversations.records.length ? (
                        <>
                            <Table headers={["Conversation", "Status", "Priority", "Tags", "SLA", "Actions"]} dense>
                                {conversations.records.map((conversation) => (
                                    <tr
                                        key={conversation.id}
                                        className={isPastDue(conversation.sla_due_at)
                                            ? "bg-rose-50/60 hover:bg-rose-50"
                                            : "hover:bg-accent-soft/25"}
                                    >
                                        <td className="px-4 py-3">
                                            <p className="font-semibold text-ink">{displayName(conversation)}</p>
                                            <p className="text-slate-500 capitalize">{conversation.source || "chat"}</p>
                                        </td>
                                        <td className="px-4 py-3">
                                            <StatusPill tone={statusTone(conversation.status)}>
                                                {conversation.status || "open"}
                                            </StatusPill>
                                        </td>
                                        <td className="px-4 py-3">
                                            <StatusPill tone={priorityTone(conversation.priority)}>
                                                {conversation.priority || "normal"}
                                            </StatusPill>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex max-w-40 flex-wrap gap-1">
                                                {asTagList(conversation.tags).map((tag) => (
                                                    <StatusPill key={tag} tone="neutral">{tag}</StatusPill>
                                                ))}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-slate-600">{formatDate(conversation.sla_due_at, true)}</td>
                                        <td className="px-4 py-3">
                                            <div className="flex gap-1">
                                                <Link
                                                    to="/inbox"
                                                    aria-label={`Open ${displayName(conversation)} in the shared inbox`}
                                                    className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent"
                                                >
                                                    <ExternalLink className="size-4" />
                                                </Link>
                                                {canManage && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => void handleAutoTriage(conversation.id)}
                                                            disabled={busyId === conversation.id}
                                                            aria-label={`Auto-triage ${displayName(conversation)}`}
                                                            className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                                                        >
                                                            <Sparkles className="size-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => openTriage(conversation)}
                                                            aria-label={`Manually triage ${displayName(conversation)}`}
                                                            className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent"
                                                        >
                                                            <SlidersHorizontal className="size-4" />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                            <Pagination
                                meta={conversations.meta}
                                onPage={(page) => conversations.updateFilters({ page })}
                            />
                        </>
                    ) : (
                        <EmptyState title="No conversations found" description="Try clearing the filters above." />
                    )}
                </Panel>
            </div>

            <Modal
                open={Boolean(triageTarget)}
                onClose={() => setTriageTarget(null)}
                title="Manual triage"
                description={triageTarget ? `Set priority, tags and SLA for ${triageTarget.label}.` : ""}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setTriageTarget(null)}>Cancel</Button>
                        <Button type="submit" form="triage-form" disabled={busyId === triageTarget?.id}>
                            Save triage
                        </Button>
                    </>
                }
            >
                <form id="triage-form" onSubmit={handleTriageSave}>
                    <FormGrid>
                        <Field label="Priority">
                            <select
                                className={inputClass}
                                value={triageForm.priority}
                                onChange={(event) => updateTriageField("priority", event.target.value)}
                            >
                                <option value="low">Low</option>
                                <option value="normal">Normal</option>
                                <option value="high">High</option>
                                <option value="urgent">Urgent</option>
                            </select>
                        </Field>
                        <Field label="SLA deadline">
                            <input
                                type="datetime-local"
                                className={inputClass}
                                value={triageForm.sla_due_at}
                                onChange={(event) => updateTriageField("sla_due_at", event.target.value)}
                            />
                        </Field>
                        <Field
                            label="Tags"
                            hint="Separate multiple tags with commas. Leaving this blank clears existing tags."
                            className="sm:col-span-2"
                        >
                            <input
                                className={inputClass}
                                value={triageForm.tags}
                                onChange={(event) => updateTriageField("tags", event.target.value)}
                                placeholder="billing, follow-up"
                            />
                        </Field>
                    </FormGrid>
                </form>
            </Modal>

            <Modal
                open={Boolean(replyEditor)}
                onClose={() => setReplyEditor(null)}
                title={replyEditor?.mode === "create" ? "New canned reply" : "Edit canned reply"}
                description="These replies are available to staff handling shared inbox conversations."
                size="lg"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setReplyEditor(null)}>Cancel</Button>
                        <Button type="submit" form="canned-reply-form" disabled={savingReply}>
                            {savingReply ? "Saving…" : "Save reply"}
                        </Button>
                    </>
                }
            >
                <form id="canned-reply-form" onSubmit={handleReplySave}>
                    <FormGrid>
                        <Field label="Title">
                            <input
                                required
                                className={inputClass}
                                value={replyForm.title}
                                onChange={(event) => updateReplyField("title", event.target.value)}
                                placeholder="e.g. Outstanding balance follow-up"
                            />
                        </Field>
                        <Field label="Category" hint="Optional — used for filtering the library.">
                            <input
                                className={inputClass}
                                value={replyForm.category}
                                onChange={(event) => updateReplyField("category", event.target.value)}
                                placeholder="e.g. Billing"
                            />
                        </Field>
                        <Field label="Body" className="sm:col-span-2">
                            <textarea
                                required
                                rows={6}
                                className={inputClass}
                                value={replyForm.body}
                                onChange={(event) => updateReplyField("body", event.target.value)}
                                placeholder="Write the reply text…"
                            />
                        </Field>
                    </FormGrid>
                    <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
                        <input
                            type="checkbox"
                            className="focus-ring size-4 rounded border-slate-300 accent-accent"
                            checked={replyForm.is_active}
                            onChange={(event) => updateReplyField("is_active", event.target.checked)}
                        />
                        Active — available for staff use
                    </label>
                </form>
            </Modal>
        </div>
    );
}
