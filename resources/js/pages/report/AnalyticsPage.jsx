import { useCallback, useEffect, useState } from "react";
import {
    Activity,
    Bookmark,
    BookmarkPlus,
    CalendarDays,
    Download,
    RefreshCw,
    Trash2,
    Wallet,
} from "lucide-react";
import api from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import {
    Button,
    EmptyState,
    ErrorBanner,
    Field,
    LoadingState,
    Modal,
    PageHeader,
    Panel,
    StatusPill,
    Table,
    inputClass,
} from "../../components/ui/crud";
import {
    errorMessage,
    errorMessageFromBlob,
    formatDate,
    formatDateOnly,
    formatMoney,
} from "../../utils/api";
import { confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

const REPORT_TABS = [
    { key: "appointments", label: "Appointments", icon: CalendarDays },
    { key: "income", label: "Income", icon: Wallet },
    { key: "treatments", label: "Treatments", icon: Activity },
];

const EMPTY_FILTERS = { date_from: "", date_to: "", doctor: "" };
const MONEY_KEY_PARTS = ["amount", "collected", "charged", "insurance", "outstanding", "balance"];

function humanize(key) {
    return String(key)
        .replace(/_/g, " ")
        .toLowerCase()
        .replace(/\b\w/g, (character) => character.toUpperCase());
}

function isMoneyKey(key) {
    const normalised = String(key).toLowerCase();
    return MONEY_KEY_PARTS.some((part) => normalised.includes(part));
}

function displayValue(value) {
    if (value === null || value === undefined || value === "") return "—";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "number") return Number.isFinite(value) ? value.toLocaleString() : "—";
    if (Array.isArray(value)) return value.length ? value.map(displayValue).join(", ") : "—";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
}

function formatField(key, value) {
    if (value === null || value === undefined || value === "") return "—";
    if (isMoneyKey(key)) return formatMoney(value);
    if (typeof value === "string" && (key === "date" || key.endsWith("_at") || key.endsWith("_date"))) {
        return formatDate(value, true);
    }

    return displayValue(value);
}

function formatSummaryValue(key, value) {
    if (isMoneyKey(key)) return formatMoney(value);

    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue.toLocaleString() : displayValue(value);
}

function statusTone(status) {
    if (status === "completed" || status === "paid") return "success";
    if (status === "missed" || status === "cancelled") return "danger";
    if (status === "confirmed" || status === "pending") return "warning";
    return "soft";
}

function DetailFields({ record }) {
    const fields = Object.entries(record).filter(
        ([, value]) => value === null || typeof value !== "object",
    );

    if (!fields.length) {
        return <p className="text-sm text-slate-500">No summary fields recorded.</p>;
    }

    return (
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {fields.map(([key, value]) => (
                <div key={key} className="border-b border-slate-100 pb-2">
                    <dt className="text-[11px] font-extrabold tracking-wide text-slate-500 uppercase">
                        {humanize(key)}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-ink">{formatField(key, value)}</dd>
                </div>
            ))}
        </dl>
    );
}

function RelationSection({ label, value }) {
    if (Array.isArray(value) && !value.length) {
        return (
            <div className="mt-5 rounded-xl border border-slate-200 bg-paper/40 p-4">
                <p className="mb-2 text-xs font-extrabold tracking-wide text-accent uppercase">{humanize(label)}</p>
                <p className="text-sm text-slate-500">No related records.</p>
            </div>
        );
    }

    if (value && typeof value === "object" && !Array.isArray(value)) {
        return (
            <div className="mt-5 rounded-xl border border-slate-200 bg-paper/40 p-4">
                <p className="mb-3 text-xs font-extrabold tracking-wide text-accent uppercase">{humanize(label)}</p>
                <DetailFields record={value} />
            </div>
        );
    }

    const rows = Array.isArray(value) ? value.filter((row) => row && typeof row === "object") : [];
    const columns = Array.from(
        new Set(
            rows.flatMap((row) =>
                Object.keys(row).filter((key) => row[key] === null || typeof row[key] !== "object"),
            ),
        ),
    ).slice(0, 6);
    const headers = columns.length ? columns.map(humanize) : ["Details"];

    return (
        <div className="mt-5 rounded-xl border border-slate-200 bg-paper/40 p-4">
            <p className="mb-3 text-xs font-extrabold tracking-wide text-accent uppercase">
                {humanize(label)} · {rows.length}
            </p>
            <Table headers={headers} dense>
                {rows.map((row, index) => (
                    <tr key={row.id ?? index} className="hover:bg-accent-soft/25">
                        {columns.length ? (
                            columns.map((column) => (
                                <td key={column} className="px-4 py-2">{formatField(column, row[column])}</td>
                            ))
                        ) : (
                            <td className="px-4 py-2 text-xs">{JSON.stringify(row)}</td>
                        )}
                    </tr>
                ))}
            </Table>
        </div>
    );
}

export default function AnalyticsPage() {
    const { user, hasPermission } = useAuth();
    const canManageViews = hasPermission("reports");

    const [report, setReport] = useState("appointments");
    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const [doctors, setDoctors] = useState([]);
    const [catalogError, setCatalogError] = useState(null);
    const [savedViews, setSavedViews] = useState([]);
    const [viewsError, setViewsError] = useState(null);
    const [selectedViewId, setSelectedViewId] = useState("");
    const [saveModalOpen, setSaveModalOpen] = useState(false);
    const [viewName, setViewName] = useState("");
    const [savingView, setSavingView] = useState(false);
    const [exporting, setExporting] = useState(false);

    const [drilldown, setDrilldown] = useState(null);

    const reportParams = useCallback(() => {
        const params = { report };

        if (filters.date_from) params.date_from = filters.date_from;
        if (filters.date_to) params.date_to = filters.date_to;
        if (filters.doctor && !user?.is_clinical) params.doctor = filters.doctor;

        return params;
    }, [report, filters, user?.is_clinical]);

    const loadReport = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const { data: response } = await api.get("/analytics/report", { params: reportParams() });
            setData(response);
        } catch (requestError) {
            setData(null);
            setDrilldown(null);
            setError(errorMessage(requestError));
        } finally {
            setLoading(false);
        }
    }, [reportParams]);

    useEffect(() => {
        void loadReport();
    }, [loadReport]);

    const loadDoctors = useCallback(async () => {
        setCatalogError(null);

        try {
            const { data } = await api.get("/catalog/doctors");
            setDoctors(Array.isArray(data) ? data : []);
        } catch (requestError) {
            setDoctors([]);
            setCatalogError(errorMessage(requestError, "Could not load doctors."));
        }
    }, []);

    useEffect(() => {
        void loadDoctors();
    }, [loadDoctors]);

    const loadSavedViews = useCallback(async () => {
        setViewsError(null);

        try {
            const { data } = await api.get("/analytics/saved-views");
            setSavedViews(Array.isArray(data) ? data : []);
        } catch (requestError) {
            setViewsError(errorMessage(requestError));
        }
    }, []);

    useEffect(() => {
        void loadSavedViews();
    }, [loadSavedViews]);

    const updateFilter = (key, value) => {
        setFilters((current) => ({ ...current, [key]: value }));
        setSelectedViewId("");
    };

    const applySavedView = (viewId) => {
        setSelectedViewId(viewId);

        const view = savedViews.find((saved) => String(saved.id) === String(viewId));
        if (!view) return;

        const nextFilters = { ...EMPTY_FILTERS, ...(view.filters || {}) };
        if (user?.is_clinical) nextFilters.doctor = "";

        setReport(REPORT_TABS.some((tab) => tab.key === view.report_type) ? view.report_type : "appointments");
        setFilters(nextFilters);
    };

    const handleSaveView = async (event) => {
        event.preventDefault();
        if (!viewName.trim()) return;

        setSavingView(true);

        try {
            const { data } = await api.post("/analytics/saved-views", {
                name: viewName.trim(),
                report_type: report,
                filters: {
                    date_from: filters.date_from,
                    date_to: filters.date_to,
                    doctor: user?.is_clinical ? "" : filters.doctor,
                },
            });

            await notifySuccess(data.message);
            setSaveModalOpen(false);
            await loadSavedViews();
        } catch (requestError) {
            await notifyError(errorMessage(requestError));
        } finally {
            setSavingView(false);
        }
    };

    const handleDeleteView = async (view) => {
        if (!(await confirmDelete(`saved view ${view.name}`))) return;

        try {
            const { data } = await api.delete(`/analytics/saved-views/${view.id}`);
            await notifySuccess(data.message);

            if (String(selectedViewId) === String(view.id)) setSelectedViewId("");
            await loadSavedViews();
        } catch (requestError) {
            await notifyError(errorMessage(requestError));
        }
    };

    const handleExport = async () => {
        setExporting(true);

        try {
            const { data } = await api.get("/analytics/export", {
                params: reportParams(),
                responseType: "blob",
            });

            const url = URL.createObjectURL(data);
            const link = document.createElement("a");
            link.href = url;
            link.download = `ritebrite-${report}.csv`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch (requestError) {
            await notifyError(await errorMessageFromBlob(requestError, "Could not export this report."));
        } finally {
            setExporting(false);
        }
    };

    const openDrilldown = async (type, id) => {
        setDrilldown({ type, id, record: null, loading: true, error: null });

        try {
            const { data } = await api.get("/analytics/drilldown", { params: { type, id } });
            setDrilldown({ type, id, record: data, loading: false, error: null });
        } catch (requestError) {
            setDrilldown({ type, id, record: null, loading: false, error: errorMessage(requestError) });
        }
    };

    const drilldownType = (row) => {
        if (report === "appointments" && row.id) return "appointment";
        if (report === "income" && row.id) return "transaction";
        return null;
    };

    const openRow = (row) => {
        const type = drilldownType(row);
        if (type) void openDrilldown(type, row.id);
    };

    const rows = Array.isArray(data?.rows) ? data.rows : [];

    return (
        <div>
            <PageHeader
                eyebrow="Analytics"
                title="Practice analytics"
                description="Slice appointments, income and treatment trends, then drill into any record."
                actions={
                    <>
                        <Button variant="secondary" onClick={() => void loadReport()}>
                            <RefreshCw className="size-4" /> Refresh
                        </Button>
                        <Button variant="secondary" disabled={exporting} onClick={() => void handleExport()}>
                            <Download className="size-4" /> {exporting ? "Exporting…" : "Export CSV"}
                        </Button>
                    </>
                }
            />

            <div className="mb-5 flex flex-wrap gap-2">
                {REPORT_TABS.map(({ key, label, icon: Icon }) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => setReport(key)}
                        className={`focus-ring inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold ${report === key ? "accent-gradient text-white" : "border border-slate-300 bg-white text-slate-600 hover:bg-accent-soft/60"}`}
                    >
                        <Icon className="size-4" /> {label}
                    </button>
                ))}
            </div>

            <ErrorBanner message={error} onRetry={loadReport} />

            <Panel
                title="Report filters"
                description="Leave a date blank to use the backend default range."
                actions={
                    canManageViews ? (
                        <>
                            <Button
                                variant="secondary"
                                size="sm"
                                disabled={!selectedViewId}
                                onClick={() => {
                                    const view = savedViews.find(
                                        (saved) => String(saved.id) === String(selectedViewId),
                                    );
                                    if (view) void handleDeleteView(view);
                                }}
                            >
                                <Trash2 className="size-3.5" /> Delete view
                            </Button>
                            <Button
                                size="sm"
                                onClick={() => {
                                    setViewName("");
                                    setSaveModalOpen(true);
                                }}
                            >
                                <BookmarkPlus className="size-3.5" /> Save view
                            </Button>
                        </>
                    ) : null
                }
            >
                <ErrorBanner
                    message={viewsError || catalogError}
                    onRetry={() => {
                        void loadSavedViews();
                        void loadDoctors();
                    }}
                />

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <Field label="From">
                        <input
                            type="date"
                            className={inputClass}
                            value={filters.date_from}
                            onChange={(event) => updateFilter("date_from", event.target.value)}
                        />
                    </Field>
                    <Field label="To">
                        <input
                            type="date"
                            className={inputClass}
                            value={filters.date_to}
                            onChange={(event) => updateFilter("date_to", event.target.value)}
                        />
                    </Field>
                    <Field
                        label="Doctor"
                        hint={user?.is_clinical ? "Clinical staff are scoped to their own patients." : undefined}
                    >
                        <select
                            className={inputClass}
                            disabled={Boolean(user?.is_clinical)}
                            value={user?.is_clinical ? "" : filters.doctor}
                            onChange={(event) => updateFilter("doctor", event.target.value)}
                        >
                            <option value="">All doctors</option>
                            {doctors.map((doctor) => (
                                <option key={doctor.emp_number} value={doctor.emp_number}>
                                    {doctor.full_name || `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim() || doctor.emp_number}
                                    {" · "}
                                    {doctor.emp_number}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Saved view">
                        <select
                            className={inputClass}
                            value={selectedViewId}
                            onChange={(event) => applySavedView(event.target.value)}
                        >
                            <option value="">Select a saved view…</option>
                            {savedViews.map((view) => (
                                <option key={view.id} value={view.id}>
                                    {view.name} · {humanize(view.report_type)}
                                </option>
                            ))}
                        </select>
                    </Field>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Button onClick={() => void loadReport()}>
                        <Bookmark className="size-4" /> Apply filters
                    </Button>
                    {data?.range && (
                        <p className="text-xs font-semibold text-slate-500">
                            Showing {formatDateOnly(data.range.date_from)} – {formatDateOnly(data.range.date_to)}
                        </p>
                    )}
                </div>
            </Panel>

            {data?.summary && Object.keys(data.summary).length > 0 && (
                <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {Object.entries(data.summary).map(([key, value]) => (
                        <div key={key} className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm">
                            <p className="text-xs font-extrabold tracking-wide text-slate-500 uppercase">{humanize(key)}</p>
                            <p className="font-display mt-3 text-2xl font-extrabold text-ink">{formatSummaryValue(key, value)}</p>
                        </div>
                    ))}
                </div>
            )}

            <div className="mt-5">
                <Panel
                    title={`${humanize(report)} detail`}
                    description={
                        drilldownType(rows[0] || {})
                            ? "Select a row to inspect the related record."
                            : `${rows.length} row(s) in the selected range.`
                    }
                >
                    {loading ? (
                        <LoadingState />
                    ) : rows.length ? (
                        report === "appointments" ? (
                            <Table headers={["Date", "Patient", "Reg. no.", "Doctor", "Service", "Status"]} dense>
                                {rows.map((row) => (
                                    <tr
                                        key={row.id}
                                        tabIndex={0}
                                        onClick={() => openRow(row)}
                                        onKeyDown={(event) => {
                                            if (event.key === "Enter" || event.key === " ") openRow(row);
                                        }}
                                        className="cursor-pointer hover:bg-accent-soft/25 focus:bg-accent-soft/40 focus:outline-none"
                                    >
                                        <td className="px-4 py-2">{formatDate(row.date, true)}</td>
                                        <td className="px-4 py-2 font-semibold text-ink">{row.patient_name || "—"}</td>
                                        <td className="px-4 py-2 font-mono text-xs text-accent">{row.patient_reg_number || "—"}</td>
                                        <td className="px-4 py-2">{row.doctor || "—"}</td>
                                        <td className="px-4 py-2">{row.service || "—"}</td>
                                        <td className="px-4 py-2">
                                            <StatusPill tone={statusTone(row.status)}>{humanize(row.status || "unknown")}</StatusPill>
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                        ) : report === "income" ? (
                            <Table
                                headers={["Receipt", "Date", "Patient", "Doctor", "Service", "Charged", "Insurance", "Paid", "Balance"]}
                                dense
                            >
                                {rows.map((row) => (
                                    <tr
                                        key={row.id}
                                        tabIndex={0}
                                        onClick={() => openRow(row)}
                                        onKeyDown={(event) => {
                                            if (event.key === "Enter" || event.key === " ") openRow(row);
                                        }}
                                        className="cursor-pointer hover:bg-accent-soft/25 focus:bg-accent-soft/40 focus:outline-none"
                                    >
                                        <td className="px-4 py-2 font-semibold text-accent">{row.receipt_number || "—"}</td>
                                        <td className="px-4 py-2">{formatDate(row.date, true)}</td>
                                        <td className="px-4 py-2 font-semibold text-ink">{row.patient_name || "—"}</td>
                                        <td className="px-4 py-2">{row.doctor || "—"}</td>
                                        <td className="px-4 py-2">{row.service || "—"}</td>
                                        <td className="px-4 py-2">{formatMoney(row.amount_charged)}</td>
                                        <td className="px-4 py-2">{formatMoney(row.insurance_covered)}</td>
                                        <td className="px-4 py-2 font-bold text-accent">{formatMoney(row.patient_paid)}</td>
                                        <td className="px-4 py-2">{formatMoney(row.balance_remaining)}</td>
                                    </tr>
                                ))}
                            </Table>
                        ) : (
                            <Table headers={["Code", "Treatment", "Visits"]} dense>
                                {rows.map((row) => (
                                    <tr key={row.service_code} className="hover:bg-accent-soft/25">
                                        <td className="px-4 py-2 font-mono text-xs text-accent">{row.service_code}</td>
                                        <td className="px-4 py-2 font-semibold text-ink">{row.service || row.service_code}</td>
                                        <td className="px-4 py-2">{Number(row.visits || 0).toLocaleString()}</td>
                                    </tr>
                                ))}
                            </Table>
                        )
                    ) : (
                        <EmptyState
                            title="No records in this range"
                            description="Try widening the dates or changing the report type."
                        />
                    )}
                </Panel>
            </div>

            <Modal
                open={Boolean(drilldown)}
                onClose={() => setDrilldown(null)}
                title={`${humanize(drilldown?.type || "record")} details`}
                description="Linked records and stored fields for this row."
                size="xl"
                footer={
                    <Button variant="secondary" onClick={() => setDrilldown(null)}>Close</Button>
                }
            >
                {drilldown?.loading ? (
                    <LoadingState label="Loading related records…" />
                ) : drilldown?.error ? (
                    <ErrorBanner message={drilldown.error} />
                ) : drilldown?.record ? (
                    <>
                        <DetailFields record={drilldown.record} />
                        {Object.entries(drilldown.record)
                            .filter(([, value]) => value && typeof value === "object")
                            .map(([key, value]) => (
                                <RelationSection key={key} label={key} value={value} />
                            ))}
                    </>
                ) : (
                    <EmptyState title="No details available" description="This record could not be loaded." />
                )}
            </Modal>

            <Modal
                open={saveModalOpen}
                onClose={() => setSaveModalOpen(false)}
                title="Save current view"
                description="Saved views are private to your staff account."
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setSaveModalOpen(false)}>Cancel</Button>
                        <Button type="submit" form="saved-view-form" disabled={savingView}>
                            {savingView ? "Saving…" : "Save view"}
                        </Button>
                    </>
                }
            >
                <form id="saved-view-form" onSubmit={handleSaveView}>
                    <Field label="View name">
                        <input
                            required
                            maxLength={100}
                            className={inputClass}
                            placeholder="e.g. Last month's income"
                            value={viewName}
                            onChange={(event) => setViewName(event.target.value)}
                        />
                    </Field>
                    <p className="mt-4 rounded-lg border border-accent-bright/40 bg-accent-soft/40 px-3 py-2 text-xs text-slate-600">
                        {humanize(report)} · {filters.date_from || "any start date"} → {filters.date_to || "any end date"} ·{" "}
                        {user?.is_clinical ? "your own patients" : filters.doctor || "all doctors"}
                    </p>
                </form>
            </Modal>
        </div>
    );
}
