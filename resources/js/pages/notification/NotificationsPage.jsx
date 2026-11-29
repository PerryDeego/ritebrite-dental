import { useCallback, useEffect, useState } from "react";
import { BellRing, Pencil, Printer, RefreshCw, Send, Trash2 } from "lucide-react";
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
    Pagination,
    Panel,
    SearchInput,
    StatusPill,
    Table,
} from "../../components/ui/crud";
import { errorMessage, formatDate, formatMoney } from "../../utils/api";
import { confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

export default function NotificationsPage() {
    const notices = useResource("/notifications", { filters: { search: "", status: "" } });
    const [report, setReport] = useState(null);
    const [reportLoading, setReportLoading] = useState(true);
    const [reportError, setReportError] = useState(null);
    const [filter, setFilter] = useState("all");
    const [tab, setTab] = useState("flagged");
    const [sendTarget, setSendTarget] = useState(null);
    const [editTarget, setEditTarget] = useState(null);
    const [form, setForm] = useState({ channel: "sms", message: "", status: "sent" });

    const loadReport = useCallback(async () => {
        setReportLoading(true);
        setReportError(null);

        try {
            const { data } = await api.get("/reports/patient-notifications");
            setReport(data);
        } catch (error) {
            setReportError(errorMessage(error));
        } finally {
            setReportLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadReport();
    }, [loadReport]);

    const flaggedPatients = (report?.patients || []).filter((patient) => {
        if (filter === "inactive") return patient.reason?.includes("Inactive");
        if (filter === "balance") return Number(patient.amount_outstanding) > 0;
        return true;
    });

    const openSend = (patient) => {
        setSendTarget(patient);
        setForm({
            channel: "sms",
            status: "sent",
            message: `Hello ${patient.name?.split(" ")[0] || "there"}, this is a reminder from RiteBrite Dental Studio regarding your ${patient.reason?.toLowerCase() || "upcoming care"}. Please call us at ${patient.contact_number} to arrange your visit.`,
        });
    };

    const handleSend = async (event) => {
        event.preventDefault();

        try {
            const registration = sendTarget.patient_reg_number
                || sendTarget.account_number
                || sendTarget.patientRegNumber;

            const { data } = await api.post("/notifications", {
                patient_reg_number: registration,
                channel: form.channel,
                message: form.message,
                status: form.status,
            });

            await notifySuccess(data.message);
            setSendTarget(null);
            await notices.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const openEdit = (notice) => {
        setEditTarget(notice);
        setForm({
            channel: notice.channel,
            message: notice.message,
            status: notice.status,
        });
    };

    const handleUpdate = async (event) => {
        event.preventDefault();

        try {
            const { data } = await api.put(`/notifications/${editTarget.id}`, form);
            await notifySuccess(data.message);
            setEditTarget(null);
            await notices.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    const handleDelete = async (notice) => {
        if (!(await confirmDelete(`notice to ${notice.patient_name}`))) return;

        try {
            const { data } = await api.delete(`/notifications/${notice.id}`);
            await notifySuccess(data.message);
            await notices.load();
        } catch (error) {
            await notifyError(errorMessage(error));
        }
    };

    return (
        <div>
            <PageHeader
                eyebrow="Patient outreach"
                title="Recall & notices"
                description="Review inactive patients and outstanding balances, then log outreach."
                actions={
                    <>
                        <Button variant="secondary" onClick={() => { void loadReport(); void notices.load(); }}>
                            <RefreshCw className="size-4" /> Refresh
                        </Button>
                        <Button variant="secondary" onClick={() => window.print()}>
                            <Printer className="size-4" /> Print
                        </Button>
                    </>
                }
            />

            <div className="mb-5 flex gap-2">
                <button type="button" onClick={() => setTab("flagged")} className={`focus-ring rounded-lg px-4 py-2 text-sm font-bold ${tab === "flagged" ? "accent-gradient text-white" : "border border-slate-300 bg-white text-slate-600 hover:bg-accent-soft/60"}`}>
                    Flagged patients {report?.total_flagged ? `(${report.total_flagged})` : ""}
                </button>
                <button type="button" onClick={() => setTab("log")} className={`focus-ring rounded-lg px-4 py-2 text-sm font-bold ${tab === "log" ? "accent-gradient text-white" : "border border-slate-300 bg-white text-slate-600 hover:bg-accent-soft/60"}`}>
                    Notice log
                </button>
            </div>

            <ErrorBanner message={reportError || notices.error} onRetry={() => { void loadReport(); void notices.load(); }} />

            {tab === "flagged" && (
                <Panel
                    title="Patients needing attention"
                    description={`Flagged using the ${report?.inactive_days || "configured"} day recall window.`}
                    actions={
                        <div className="flex gap-2">
                            {["all", "inactive", "balance"].map((value) => (
                                <button
                                    key={value}
                                    type="button"
                                    onClick={() => setFilter(value)}
                                    className={`focus-ring rounded-lg px-3 py-1.5 text-xs font-bold capitalize ${filter === value ? "accent-gradient text-white" : "border border-slate-300 bg-white text-slate-600"}`}
                                >
                                    {value}
                                </button>
                            ))}
                        </div>
                    }
                >
                    {reportLoading ? (
                        <LoadingState />
                    ) : flaggedPatients.length ? (
                        <Table headers={["Patient", "Contact", "Last visit", "Outstanding", "Reason", ""]}>
                            {flaggedPatients.map((patient) => (
                                <tr key={patient.account_number} className="hover:bg-accent-soft/25">
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-ink">{patient.name}</p>
                                        <p className="text-xs text-slate-500">{patient.account_number}</p>
                                    </td>
                                    <td className="px-4 py-3">
                                        <p>{patient.contact_number}</p>
                                        <p className="text-xs text-slate-500">{patient.contact_address}</p>
                                    </td>
                                    <td className="px-4 py-3">{patient.last_visit_date}</td>
                                    <td className="px-4 py-3 font-bold text-accent">{formatMoney(patient.amount_outstanding)}</td>
                                    <td className="px-4 py-3"><StatusPill tone="warning">{patient.reason}</StatusPill></td>
                                    <td className="px-4 py-3 text-right">
                                        <Button size="sm" onClick={() => openSend(patient)}>
                                            <Send className="size-3.5" /> Send notice
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </Table>
                    ) : (
                        <EmptyState title="No patients flagged" description="Everyone is up to date for now." />
                    )}
                </Panel>
            )}

            {tab === "log" && (
                <Panel
                    title="Notice history"
                    description="Every outreach message recorded by the team."
                    actions={
                        <SearchInput
                            className="w-56"
                            placeholder="Search notices…"
                            value={notices.filters.search}
                            onChange={(search) => notices.updateFilters({ search })}
                        />
                    }
                >
                    {notices.loading ? (
                        <LoadingState />
                    ) : notices.records.length ? (
                        <>
                            <Table headers={["Patient", "Channel", "Message", "Status", "Sent", "Actions"]} dense>
                                {notices.records.map((notice) => (
                                    <tr key={notice.id} className="hover:bg-accent-soft/25">
                                        <td className="px-4 py-3">
                                            <p className="font-semibold text-ink">{notice.patient_name}</p>
                                            <p className="text-xs text-slate-500">{notice.patient_reg_number}</p>
                                        </td>
                                        <td className="px-4 py-3 capitalize">{notice.channel}</td>
                                        <td className="px-4 py-3 max-w-xs truncate text-slate-600" title={notice.message}>{notice.message}</td>
                                        <td className="px-4 py-3"><StatusPill tone={notice.status === "delivered" ? "success" : notice.status === "failed" ? "danger" : "soft"}>{notice.status}</StatusPill></td>
                                        <td className="px-4 py-3">{formatDate(notice.sent_at || notice.created_at, true)}</td>
                                        <td className="px-4 py-3">
                                            <div className="flex gap-1">
                                                <button type="button" onClick={() => openEdit(notice)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent" aria-label="Edit notice">
                                                    <Pencil className="size-4" />
                                                </button>
                                                <button type="button" onClick={() => handleDelete(notice)} className="focus-ring rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label="Delete notice">
                                                    <Trash2 className="size-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                            <Pagination meta={notices.meta} onPage={(page) => notices.updateFilters({ page })} />
                        </>
                    ) : (
                        <EmptyState title="No notices logged" description="Send a notice from the flagged patients tab." />
                    )}
                </Panel>
            )}

            <Modal
                open={Boolean(sendTarget || editTarget)}
                onClose={() => { setSendTarget(null); setEditTarget(null); }}
                title={sendTarget ? "Send patient notice" : "Edit notice"}
                description={sendTarget ? `Recipient: ${sendTarget.name || sendTarget.patient_name}` : "Update the message or delivery state."}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => { setSendTarget(null); setEditTarget(null); }}>Cancel</Button>
                        <Button type="submit" form="notice-form" disabled={!form.message.trim()}>
                            <BellRing className="size-4" /> {sendTarget ? "Record & send" : "Save changes"}
                        </Button>
                    </>
                }
            >
                <form id="notice-form" onSubmit={sendTarget ? handleSend : handleUpdate}>
                    <FormGrid>
                        <Field label="Channel">
                            <select className={inputClass} value={form.channel} onChange={(event) => setForm({ ...form, channel: event.target.value })}>
                                <option value="sms">SMS</option>
                                <option value="email">Email</option>
                                <option value="whatsapp">WhatsApp</option>
                            </select>
                        </Field>
                        <Field label="Status">
                            <select className={inputClass} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                                <option value="pending">Pending</option>
                                <option value="sent">Sent</option>
                                <option value="delivered">Delivered</option>
                                <option value="failed">Failed</option>
                            </select>
                        </Field>
                        <Field label="Message" className="sm:col-span-2">
                            <textarea required rows="5" maxLength="1000" className={inputClass} value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} />
                        </Field>
                    </FormGrid>
                </form>
            </Modal>
        </div>
    );
}
