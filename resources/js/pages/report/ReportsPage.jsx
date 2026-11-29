import { useCallback, useEffect, useState } from "react";
import { BarChart3, Printer, RefreshCw } from "lucide-react";
import api from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import {
    Button,
    EmptyState,
    ErrorBanner,
    LoadingState,
    PageHeader,
    Panel,
    Table,
} from "../../components/ui/crud";
import { errorMessage, formatDate, formatMoney } from "../../utils/api";

export default function ReportsPage() {
    const { user, hasPermission } = useAuth();
    const [tab, setTab] = useState("clinic");
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [empNumber, setEmpNumber] = useState("");

    const canSeeClinic = hasPermission("reports") || hasPermission("*");
    const tabs = [
        ["clinic", "Clinic income", canSeeClinic],
        ["doctor", "Doctor income", true],
        ["roster", "Patient roster", true],
    ].filter(([, , visible]) => visible);

    const activeTab = tabs.some(([key]) => key === tab) ? tab : tabs[0]?.[0];
    const endpoint = {
        clinic: "/reports/clinic-income",
        doctor: "/reports/doctor-income",
        roster: "/reports/doctor-roster",
    }[activeTab];

    const loadReport = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const params = activeTab === "doctor" && empNumber ? { emp_number: empNumber } : {};
            const { data: response } = await api.get(endpoint, { params });
            setData(response);
        } catch (requestError) {
            setError(errorMessage(requestError));
        } finally {
            setLoading(false);
        }
    }, [activeTab, empNumber, endpoint]);

    useEffect(() => {
        void loadReport();
    }, [loadReport]);

    return (
        <div>
            <PageHeader
                eyebrow="Analytics"
                title="Financial & clinical reports"
                description="Income splits, practitioner earnings and assigned patient rosters."
                actions={
                    <>
                        <Button variant="secondary" onClick={loadReport}>
                            <RefreshCw className="size-4" /> Refresh
                        </Button>
                        <Button variant="secondary" onClick={() => window.print()}>
                            <Printer className="size-4" /> Print
                        </Button>
                    </>
                }
            />

            <div className="mb-5 flex flex-wrap gap-2">
                {tabs.map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => setTab(key)}
                        className={`focus-ring rounded-lg px-4 py-2 text-sm font-bold ${activeTab === key ? "accent-gradient text-white" : "border border-slate-300 bg-white text-slate-600 hover:bg-accent-soft/60"}`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <ErrorBanner message={error} onRetry={loadReport} />

            {activeTab === "doctor" && !user?.is_clinical && (
                <div className="mb-4">
                    <input
                        value={empNumber}
                        onChange={(event) => setEmpNumber(event.target.value)}
                        placeholder="Filter by employee number (e.g. EMP-101)"
                        className="focus-ring w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-accent focus:ring-2 focus:ring-accent/15 focus:outline-none"
                    />
                </div>
            )}

            {loading ? (
                <Panel><LoadingState /></Panel>
            ) : (
                <>
                    {activeTab === "clinic" && (
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            {[
                                ["Patients", data?.number_of_patients ?? 0, false],
                                ["Fees charged", data?.total_fees_charged ?? 0, true],
                                ["Collected", data?.total_fees_collected ?? 0, true],
                                ["Insurance receivable", data?.total_fees_to_collect_from_insurance ?? 0, true],
                                ["Unpaid balances", data?.total_unpaid_balances ?? 0, true],
                            ].map(([label, value, money]) => (
                                <div key={label} className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm">
                                    <p className="text-xs font-bold tracking-wide text-slate-500 uppercase">{label}</p>
                                    <p className="font-display mt-3 text-2xl font-extrabold text-ink">
                                        {money ? formatMoney(value) : Number(value).toLocaleString()}
                                    </p>
                                </div>
                            ))}
                        </div>
                    )}

                    {activeTab === "doctor" && (
                        <Panel title="Income by practitioner" description="Consultations include the 80/20 Health Card split.">
                            {data?.length ? (
                                <div className="space-y-5">
                                    {data.map((doctor) => (
                                        <div key={doctor.emp_number}>
                                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                                <div>
                                                    <p className="font-display font-extrabold text-ink">{doctor.doctor_name}</p>
                                                    <p className="text-xs text-slate-500">{doctor.emp_number} · {doctor.specialisation}</p>
                                                </div>
                                                <div className="flex gap-4 text-sm">
                                                    <span>Patients: <strong>{doctor.total_number_of_patients}</strong></span>
                                                    <span>Collected: <strong>{formatMoney(doctor.total_fees_collected)}</strong></span>
                                                    <span>Insurance: <strong>{formatMoney(doctor.total_insurance_billed)}</strong></span>
                                                </div>
                                            </div>
                                            <Table headers={["Receipt", "Date", "Patient", "Treatment", "Charged", "Paid"]} dense>
                                                {(doctor.consultations || []).map((consultation) => (
                                                    <tr key={consultation.receipt_number}>
                                                        <td className="px-4 py-2 font-semibold text-accent">{consultation.receipt_number}</td>
                                                        <td className="px-4 py-2">{formatDate(consultation.date)}</td>
                                                        <td className="px-4 py-2">{consultation.patient_name || "—"}</td>
                                                        <td className="px-4 py-2">{consultation.treatment || "—"}</td>
                                                        <td className="px-4 py-2">{formatMoney(consultation.fee_charged)}</td>
                                                        <td className="px-4 py-2">{formatMoney(consultation.amount_paid)}</td>
                                                    </tr>
                                                ))}
                                            </Table>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <EmptyState title="No income records" description="Checkouts will appear here." />
                            )}
                        </Panel>
                    )}

                    {activeTab === "roster" && (
                        <Panel title="Doctor rosters" description="Unique patients assigned to each practitioner.">
                            {data?.length ? (
                                <div className="space-y-5">
                                    {data.map((doctor) => (
                                        <div key={doctor.emp_number}>
                                            <p className="font-display mb-2 font-extrabold text-ink">
                                                {doctor.doctor_name} · {doctor.number_of_patients} patients
                                            </p>
                                            <Table headers={["Reg. no.", "Patient", "Phone", "Last treatment", "Next visit"]} dense>
                                                {(doctor.patients || []).map((patient) => (
                                                    <tr key={patient.reg_number}>
                                                        <td className="px-4 py-2 font-semibold text-accent">{patient.reg_number}</td>
                                                        <td className="px-4 py-2">{patient.full_name}</td>
                                                        <td className="px-4 py-2">{patient.phone_number}</td>
                                                        <td className="px-4 py-2">{patient.last_treatment || "—"}</td>
                                                        <td className="px-4 py-2">{formatDate(patient.next_appt_date)}</td>
                                                    </tr>
                                                ))}
                                            </Table>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <EmptyState title="No rosters found" description="Booked patients will appear here." />
                            )}
                        </Panel>
                    )}
                </>
            )}
        </div>
    );
}
