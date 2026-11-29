import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, CalendarDays, ClipboardList, CreditCard, Users } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../api/client";
import { ServiceMixChart, StatusDonutChart, WeeklyVisitsChart } from "../components/DashboardCharts";
import { useAuth } from "../context/AuthContext";
import {
    Button,
    EmptyState,
    ErrorBanner,
    LoadingState,
    PageHeader,
    Panel,
    StatusPill,
    Table,
} from "../components/ui/crud";
import { errorMessage, formatDate, formatMoney } from "../utils/api";

const KPI_ICONS = {
    total_patients: Users,
    todays_visits: CalendarDays,
    fees_collected: CreditCard,
    insurance_receivable: CreditCard,
    flagged_recalls: ClipboardList,
    assigned_patients: Users,
    total_procedures_billed: CreditCard,
    pending_today: CalendarDays,
};

const STATUS_SEGMENTS = [
    { key: "scheduled", label: "Scheduled", color: "#a855f7" },
    { key: "completed", label: "Completed", color: "#10b981" },
    { key: "missed", label: "Missed", color: "#f43f5e" },
    { key: "cancelled", label: "Cancelled", color: "#94a3b8" },
];

export default function CustomDashboard() {
    const { user } = useAuth();
    const [summary, setSummary] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [statusFilter, setStatusFilter] = useState(null);
    const [selectedDay, setSelectedDay] = useState(null);
    const [serviceFilter, setServiceFilter] = useState(null);

    const loadSummary = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const { data } = await api.get("/dashboard/summary");
            setSummary(data);
        } catch (requestError) {
            setError(errorMessage(requestError));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadSummary();
    }, [loadSummary]);

    const firstName = String(user?.name || "there").split(" ")[0];
    const isClinical = summary?.mode === "clinical";
    const todaysSchedule = summary?.todays_schedule ?? [];
    const statusData = STATUS_SEGMENTS.map((segment) => ({
        ...segment,
        value: todaysSchedule.filter((appointment) => appointment.status === segment.key).length,
    }));

    const filteredSchedule = todaysSchedule.filter((appointment) => {
        const matchesStatus = !statusFilter || appointment.status === statusFilter;
        const matchesService = !serviceFilter || (appointment.service?.service_name ?? "") === serviceFilter;

        return matchesStatus && matchesService;
    });

    const activeFilters = [
        statusFilter && {
            key: "status",
            label: STATUS_SEGMENTS.find((segment) => segment.key === statusFilter)?.label ?? statusFilter,
            clear: () => setStatusFilter(null),
        },
        serviceFilter && {
            key: "service",
            label: serviceFilter,
            clear: () => setServiceFilter(null),
        },
    ].filter(Boolean);

    const clearFilters = () => {
        setStatusFilter(null);
        setServiceFilter(null);
    };

    return (
        <div>
            <PageHeader
                eyebrow="Workspace overview"
                title={`Welcome back, ${firstName}.`}
                description={`Signed in as ${user?.role_label || user?.role || "staff"} · ${summary?.mode === "clinical" ? "Clinical schedule" : "Operational summary"}`}
                actions={
                    <Button variant="secondary" onClick={loadSummary}>
                        Refresh
                    </Button>
                }
            />

            <ErrorBanner message={error} onRetry={loadSummary} />

            {loading ? (
                <Panel>
                    <LoadingState label="Preparing your dashboard…" />
                </Panel>
            ) : (
                <div className="space-y-6">
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        {Object.entries(summary?.kpis || {}).map(([key, value]) => {
                            const Icon = KPI_ICONS[key] || ClipboardList;
                            const isMoney = key.toLowerCase().includes("fee") || key.toLowerCase().includes("billed") || key.toLowerCase().includes("receivable");

                            return (
                                <div
                                    key={key}
                                    className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="accent-gradient-soft flex size-10 items-center justify-center rounded-xl text-accent">
                                            <Icon className="size-4" />
                                        </span>
                                        <ArrowUpRight className="size-4 text-slate-300" />
                                    </div>
                                    <p className="font-display mt-4 text-2xl font-extrabold text-ink">
                                        {isMoney ? formatMoney(value) : Number(value || 0).toLocaleString()}
                                    </p>
                                    <p className="mt-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                                        {key.replaceAll("_", " ")}
                                    </p>
                                </div>
                            );
                        })}
                    </div>

                    {isClinical && (
                        <div className="grid gap-4 lg:grid-cols-3">
                            <Panel
                                title="Visits this week"
                                description="Your appointment volume over the last seven days."
                                className="lg:col-span-2"
                            >
                                <WeeklyVisitsChart
                                    data={summary?.weekly_visits ?? []}
                                    activeDate={selectedDay}
                                    onSelect={setSelectedDay}
                                />
                            </Panel>
                            <Panel
                                title="Today's status mix"
                                description="How today's schedule is progressing."
                            >
                                <StatusDonutChart
                                    data={statusData}
                                    activeKey={statusFilter}
                                    onSelect={setStatusFilter}
                                />
                            </Panel>
                        </div>
                    )}

                    {isClinical && (
                        <Panel
                            title="Treatment mix"
                            description="Your most frequent services in the recent period."
                            actions={
                                <span className="rounded-full bg-accent-soft/60 px-3 py-1 text-[11px] font-bold text-accent">
                                    Last 30 days
                                </span>
                            }
                        >
                            <ServiceMixChart
                                data={summary?.service_mix ?? []}
                                activeService={serviceFilter}
                                onSelect={setServiceFilter}
                            />
                        </Panel>
                    )}

                    <Panel
                        title="Today's schedule"
                        description="Live appointments for your scope of access."
                        actions={
                            <Link
                                to="/appointments"
                                className="focus-ring rounded-lg px-3 py-1.5 text-xs font-bold text-accent hover:bg-accent-soft/60"
                            >
                                Open calendar →
                            </Link>
                        }
                    >
                        {activeFilters.length > 0 && (
                            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-accent-bright/40 bg-accent-soft/30 px-3 py-2 text-[11px]">
                                <span className="font-extrabold tracking-wide text-accent uppercase">Filtered by</span>
                                {activeFilters.map((filter) => (
                                    <button
                                        key={filter.key}
                                        type="button"
                                        onClick={filter.clear}
                                        className="focus-ring rounded-full bg-white px-2.5 py-1 font-bold text-ink shadow-xs hover:bg-accent-soft/70"
                                    >
                                        {filter.label} ×
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    className="focus-ring font-extrabold text-accent hover:underline"
                                >
                                    Clear all
                                </button>
                            </div>
                        )}

                        {filteredSchedule.length ? (
                            <Table headers={["Time", "Patient", "Service", "Practitioner", "Status"]}>
                                {filteredSchedule.map((appointment) => (
                                    <tr key={appointment.id} className="hover:bg-accent-soft/25">
                                        <td className="px-4 py-3 font-semibold text-ink">
                                            {formatDate(appointment.scheduled_at, true)}
                                        </td>
                                        <td className="px-4 py-3">{appointment.patient?.full_name || "—"}</td>
                                        <td className="px-4 py-3">{appointment.service?.service_name || "—"}</td>
                                        <td className="px-4 py-3">{appointment.doctor?.full_name || "—"}</td>
                                        <td className="px-4 py-3">
                                            <StatusPill tone="soft">{appointment.status}</StatusPill>
                                        </td>
                                    </tr>
                                ))}
                            </Table>
                        ) : (
                            <EmptyState
                                title={activeFilters.length ? "No visits match these filters" : "No visits scheduled today"}
                                description={
                                    activeFilters.length
                                        ? "Clear a chart filter to see the rest of today's schedule."
                                        : "New bookings will appear here as soon as they are confirmed."
                                }
                            />
                        )}
                    </Panel>
                </div>
            )}
        </div>
    );
}
