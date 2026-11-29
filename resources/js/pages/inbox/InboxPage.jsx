import { useCallback, useState } from "react";
import { CheckCircle2, RefreshCw, Send, UserRound } from "lucide-react";
import api from "../../api/client";
import { useResource } from "../../hooks/use-resource";
import {
    Button,
    EmptyState,
    ErrorBanner,
    LoadingState,
    PageHeader,
    Pagination,
    Panel,
    SearchInput,
    StatusPill,
    Table,
    inputClass,
} from "../../components/ui/crud";
import { errorMessage, formatDate } from "../../utils/api";
import { notifyError, notifySuccess } from "../../utils/alerts";

const asArray = (value) => (Array.isArray(value) ? value : value?.data || []);

const toneForStatus = (status) => {
    const value = String(status || "").toLowerCase();

    if (value === "closed" || value === "converted") return "success";
    if (value === "pending" || value === "new") return "warning";
    return "accent";
};

const senderFor = (message) => {
    const value = String(
        message.sender_type || message.sender_role || message.role || message.sender || message.source || "visitor"
    ).toLowerCase();

    if (value.includes("staff") || value.includes("user") || value.includes("employee")) {
        return { label: "Staff", className: "border border-accent-bright/40 bg-accent-soft text-accent" };
    }
    if (value.includes("assistant") || value.includes("bot")) {
        return { label: "Assistant", className: "border border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700" };
    }
    if (value.includes("messenger") || value.includes("facebook") || value.includes("instagram")) {
        return { label: "Messenger", className: "border border-violet-200 bg-violet-50 text-violet-700" };
    }
    if (value.includes("patient")) {
        return { label: "Patient", className: "border border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700" };
    }

    return { label: "Visitor", className: "border border-slate-200 bg-white text-slate-600" };
};

const assigneeValue = (assignedTo) =>
    assignedTo?.name || assignedTo?.full_name || assignedTo?.emp_number || (typeof assignedTo === "string" ? assignedTo : "");

export default function InboxPage() {
    const [tab, setTab] = useState("conversations");
    const conversations = useResource("/inbox/conversations", {
        filters: { status: "", source: "", search: "", per_page: 15 },
    });
    const leads = useResource("/inbox/leads", {
        filters: { status: "", per_page: 15 },
    });

    const [selectedId, setSelectedId] = useState(null);
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [reply, setReply] = useState("");
    const [assignee, setAssignee] = useState("");
    const [busy, setBusy] = useState(false);
    const [leadDrafts, setLeadDrafts] = useState({});

    const loadConversation = useCallback(async (id) => {
        setSelectedId(id);
        setDetail(null);
        setDetailLoading(true);

        try {
            const { data } = await api.get(`/inbox/conversations/${id}`);
            setDetail(data);
            setAssignee(assigneeValue(data.assigned_to));
            setReply("");
        } catch (error) {
            await notifyError(errorMessage(error, "Could not load this conversation."));
        } finally {
            setDetailLoading(false);
        }
    }, []);

    const refreshConversation = async (id) => {
        await Promise.all([loadConversation(id), conversations.load()]);
    };

    const handleReply = async (event) => {
        event.preventDefault();

        const body = reply.trim();
        if (!body || !detail) return;

        setBusy(true);

        try {
            const { data } = await api.post(`/inbox/conversations/${detail.id}/reply`, { body });
            await notifySuccess(data.message || "Reply sent.");
            await refreshConversation(detail.id);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not send this reply."));
        } finally {
            setBusy(false);
        }
    };

    const handleAssign = async (event) => {
        event.preventDefault();
        if (!detail) return;

        setBusy(true);

        try {
            const { data } = await api.patch(`/inbox/conversations/${detail.id}/assign`, {
                assignee: assignee.trim() || null,
            });
            await notifySuccess(data.message || (assignee.trim() ? "Conversation assigned." : "Conversation unassigned."));
            await refreshConversation(detail.id);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not update the assignment."));
        } finally {
            setBusy(false);
        }
    };

    const handleUnassign = async () => {
        if (!detail) return;

        setBusy(true);

        try {
            const { data } = await api.patch(`/inbox/conversations/${detail.id}/assign`, {
                assignee: null,
            });
            setAssignee("");
            await notifySuccess(data.message || "Conversation unassigned.");
            await refreshConversation(detail.id);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not unassign this conversation."));
        } finally {
            setBusy(false);
        }
    };

    const handleClose = async () => {
        if (!detail) return;

        setBusy(true);

        try {
            const { data } = await api.patch(`/inbox/conversations/${detail.id}/close`);
            await notifySuccess(data.message || "Conversation closed.");
            await refreshConversation(detail.id);
        } catch (error) {
            await notifyError(errorMessage(error, "Could not close this conversation."));
        } finally {
            setBusy(false);
        }
    };

    const updateLeadDraft = (id, field, value) => {
        setLeadDrafts((previous) => ({
            ...previous,
            [id]: {
                status: "",
                notes: "",
                ...previous[id],
                [field]: value,
            },
        }));
    };

    const handleLeadSave = async (lead) => {
        const draft = leadDrafts[lead.id] || { status: lead.status || "", notes: lead.notes || "" };

        try {
            const { data } = await api.patch(`/inbox/leads/${lead.id}`, draft);
            await notifySuccess(data.message || "Lead updated.");
            setLeadDrafts((previous) => {
                const next = { ...previous };
                delete next[lead.id];
                return next;
            });
            await leads.load();
        } catch (error) {
            await notifyError(errorMessage(error, "Could not update this lead."));
        }
    };

    const tabButton = (value, label) => (
        <button
            type="button"
            onClick={() => setTab(value)}
            className={`focus-ring rounded-lg px-4 py-2 text-sm font-bold transition ${
                tab === value
                    ? "accent-gradient text-white shadow-xs"
                    : "border border-slate-300 bg-white text-slate-600 hover:bg-accent-soft/60"
            }`}
        >
            {label}
        </button>
    );

    return (
        <div>
            <PageHeader
                eyebrow="Team workspace"
                title="Shared inbox"
                description="Reply to patients, website visitors and messenger contacts, assign conversations, and follow up on leads."
                actions={
                    <Button
                        variant="secondary"
                        onClick={() => {
                            if (tab === "conversations") {
                                void conversations.load();
                                if (selectedId) void loadConversation(selectedId);
                            } else {
                                void leads.load();
                            }
                        }}
                    >
                        <RefreshCw className="size-4" /> Refresh
                    </Button>
                }
            />

            <div className="mb-5 flex gap-2">
                {tabButton("conversations", "Conversations")}
                {tabButton("leads", "Leads")}
            </div>

            {tab === "conversations" ? (
                <div className="grid gap-5 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
                    <Panel
                        title="Conversations"
                        description="Website chat, messenger, and assistant handoffs."
                        actions={
                            <select
                                aria-label="Filter by status"
                                value={conversations.filters.status}
                                onChange={(event) => conversations.updateFilters({ status: event.target.value, page: 1 })}
                                className={`${inputClass} w-auto min-w-28`}
                            >
                                <option value="">All statuses</option>
                                <option value="open">Open</option>
                                <option value="pending">Pending</option>
                                <option value="assigned">Assigned</option>
                                <option value="closed">Closed</option>
                            </select>
                        }
                    >
                        <div className="space-y-3">
                            <div className="flex flex-col gap-2 sm:flex-row">
                                <SearchInput
                                    className="flex-1"
                                    placeholder="Search conversations…"
                                    value={conversations.filters.search}
                                    onChange={(search) => conversations.updateFilters({ search, page: 1 })}
                                />
                                <select
                                    aria-label="Filter by source"
                                    value={conversations.filters.source}
                                    onChange={(event) => conversations.updateFilters({ source: event.target.value, page: 1 })}
                                    className={`${inputClass} w-auto min-w-28`}
                                >
                                    <option value="">All sources</option>
                                    <option value="assistant">Assistant</option>
                                    <option value="messenger">Messenger</option>
                                    <option value="patient">Patient portal</option>
                                    <option value="website">Website</option>
                                </select>
                            </div>

                            <ErrorBanner message={conversations.error} onRetry={() => conversations.load()} />

                            {conversations.loading ? (
                                <LoadingState label="Loading conversations…" />
                            ) : conversations.records.length ? (
                                <div className="-mx-2 divide-y divide-slate-100">
                                    {conversations.records.map((conversation) => (
                                        <button
                                            key={conversation.id}
                                            type="button"
                                            onClick={() => loadConversation(conversation.id)}
                                            className={`focus-ring w-full rounded-lg px-2 py-3 text-left transition ${
                                                selectedId === conversation.id
                                                    ? "bg-accent-soft/70"
                                                    : "hover:bg-accent-soft/30"
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <p className="truncate text-sm font-bold text-ink">
                                                    {conversation.visitor_name || conversation.patient?.full_name || "Anonymous visitor"}
                                                </p>
                                                <StatusPill tone={toneForStatus(conversation.status)}>
                                                    {conversation.status || "open"}
                                                </StatusPill>
                                            </div>
                                            <p className="mt-1 text-[11px] text-slate-500">
                                                {formatDate(conversation.last_message_at, true)}
                                            </p>
                                            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500">
                                                <span className="capitalize">{conversation.source || "chat"}</span>
                                                <span>{conversation.messages_count ?? 0} messages</span>
                                                <span>{conversation.leads_count ?? 0} leads</span>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <EmptyState title="No conversations found" description="Try clearing the filters above." />
                            )}

                            <Pagination
                                meta={conversations.meta}
                                onPage={(page) => conversations.updateFilters({ page })}
                            />
                        </div>
                    </Panel>

                    <Panel
                        title={detail ? detail.visitor_name || detail.patient?.full_name || "Anonymous visitor" : "Conversation"}
                        description={
                            detail
                                ? `${detail.visitor_email || "No email"} · ${detail.visitor_phone || "No phone"}`
                                : "Select a conversation to see the full thread."
                        }
                    >
                        {!selectedId ? (
                            <EmptyState
                                title="Nothing selected"
                                description="Pick a conversation from the list to reply or assign it."
                            />
                        ) : detailLoading ? (
                            <LoadingState label="Loading conversation…" />
                        ) : !detail ? (
                            <EmptyState title="Conversation unavailable" description="Try selecting it again." />
                        ) : (
                            <div className="space-y-5">
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-paper/70 p-4">
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                        <StatusPill tone={toneForStatus(detail.status)}>{detail.status || "open"}</StatusPill>
                                        <span className="capitalize">Source: {detail.source || "chat"}</span>
                                        {detail.patient?.full_name && (
                                            <span className="flex items-center gap-1 font-semibold text-accent">
                                                <UserRound className="size-3.5" />
                                                {detail.patient.full_name}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <form onSubmit={handleAssign} className="flex gap-2">
                                            <input
                                                value={assignee}
                                                onChange={(event) => setAssignee(event.target.value)}
                                                placeholder="Assign to name or #"
                                                aria-label="Assignee"
                                                className={`${inputClass} w-auto min-w-44`}
                                            />
                                            <Button size="sm" disabled={busy}>
                                                Assign
                                            </Button>
                                        </form>
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            disabled={busy}
                                            onClick={handleUnassign}
                                        >
                                            Unassign
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            disabled={busy || detail.status === "closed"}
                                            onClick={handleClose}
                                        >
                                            <CheckCircle2 className="size-3.5" /> Close
                                        </Button>
                                    </div>
                                </div>

                                <div className="max-h-[26rem] space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-paper/50 p-4">
                                    {asArray(detail.messages).length ? (
                                        asArray(detail.messages).map((message, index) => {
                                            const sender = senderFor(message);

                                            return (
                                                <div key={message.id || index} className="space-y-1">
                                                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold ${sender.className}`}>
                                                        {sender.label}
                                                    </span>
                                                    <p className={`rounded-xl border px-3 py-2 text-xs leading-5 whitespace-pre-wrap ${sender.className}`}>
                                                        {message.body || message.message || message.content || ""}
                                                    </p>
                                                    <p className="text-[10px] text-slate-400">
                                                        {formatDate(message.created_at, true)}
                                                    </p>
                                                </div>
                                            );
                                        })
                                    ) : (
                                        <p className="py-6 text-center text-xs text-slate-400">No messages yet.</p>
                                    )}
                                </div>

                                <form onSubmit={handleReply} className="space-y-3">
                                    <textarea
                                        rows={3}
                                        value={reply}
                                        onChange={(event) => setReply(event.target.value)}
                                        placeholder="Write a reply to this visitor…"
                                        aria-label="Reply body"
                                        className={inputClass}
                                    />
                                    <div className="flex justify-end">
                                        <Button type="submit" disabled={busy || !reply.trim()}>
                                            <Send className="size-4" /> {busy ? "Sending…" : "Send reply"}
                                        </Button>
                                    </div>
                                </form>
                            </div>
                        )}
                    </Panel>
                </div>
            ) : (
                <Panel
                    title="Leads"
                    description="Capture follow-up details from assistant and chat conversations."
                    actions={
                        <select
                            aria-label="Filter leads by status"
                            value={leads.filters.status}
                            onChange={(event) => leads.updateFilters({ status: event.target.value, page: 1 })}
                            className={`${inputClass} w-auto min-w-36`}
                        >
                            <option value="">All statuses</option>
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="qualified">Qualified</option>
                            <option value="converted">Converted</option>
                        </select>
                    }
                >
                    <ErrorBanner message={leads.error} onRetry={() => leads.load()} />

                    {leads.loading ? (
                        <LoadingState label="Loading leads…" />
                    ) : leads.records.length ? (
                        <>
                            <Table
                                headers={["Name", "Contact", "Intent", "Status", "Source", "Update"]}
                                dense
                            >
                                {leads.records.map((lead) => {
                                    const draft = leadDrafts[lead.id] || {
                                        status: lead.status || "",
                                        notes: lead.notes || "",
                                    };

                                    return (
                                        <tr key={lead.id} className="hover:bg-accent-soft/25">
                                            <td className="px-4 py-3 font-semibold text-ink">
                                                {lead.name || lead.visitor_name || lead.patient?.full_name || "—"}
                                            </td>
                                            <td className="px-4 py-3">
                                                <p>{lead.email || "—"}</p>
                                                <p className="text-slate-500">{lead.phone || lead.phone_number || "—"}</p>
                                            </td>
                                            <td className="max-w-56 px-4 py-3 truncate text-slate-600" title={lead.intent || ""}>
                                                {lead.intent || lead.summary || "—"}
                                            </td>
                                            <td className="px-4 py-3">
                                                <StatusPill tone={toneForStatus(lead.status)}>
                                                    {lead.status || "new"}
                                                </StatusPill>
                                            </td>
                                            <td className="px-4 py-3 capitalize">
                                                {lead.conversation?.source || lead.source || "—"}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex min-w-56 items-center gap-2">
                                                    <select
                                                        aria-label={`Status for ${lead.name || "lead"}`}
                                                        value={draft.status}
                                                        onChange={(event) => updateLeadDraft(lead.id, "status", event.target.value)}
                                                        className={`${inputClass} w-28 py-1.5`}
                                                    >
                                                        {!draft.status && <option value="">Select</option>}
                                                        {["new", "contacted", "qualified", "converted", "closed"].map((status) => (
                                                            <option key={status} value={status}>
                                                                {status}
                                                            </option>
                                                        ))}
                                                        {draft.status && !["new", "contacted", "qualified", "converted", "closed"].includes(draft.status) && (
                                                            <option value={draft.status}>{draft.status}</option>
                                                        )}
                                                    </select>
                                                    <input
                                                        aria-label={`Notes for ${lead.name || "lead"}`}
                                                        value={draft.notes}
                                                        onChange={(event) => updateLeadDraft(lead.id, "notes", event.target.value)}
                                                        placeholder="Notes"
                                                        className={`${inputClass} py-1.5`}
                                                    />
                                                    <Button size="sm" onClick={() => handleLeadSave(lead)}>
                                                        Save
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </Table>
                            <Pagination meta={leads.meta} onPage={(page) => leads.updateFilters({ page })} />
                        </>
                    ) : (
                        <EmptyState title="No leads found" description="Try clearing the status filter above." />
                    )}
                </Panel>
            )}
        </div>
    );
}
