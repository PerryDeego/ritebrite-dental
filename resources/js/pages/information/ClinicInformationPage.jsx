import { useEffect, useMemo, useState } from "react";
import {
    Building2,
    Clock,
    CreditCard,
    MapPin,
    Phone,
    Printer,
    Search,
    ShieldCheck,
    Stethoscope,
} from "lucide-react";
import api from "../../api/client";
import { notifyError } from "../../utils/alerts";
import { formatMoney } from "../../utils/api";
import { PrintHeader } from "../../components/ui/print-header";

const SPECIALIST_FILTERS = ["ALL", "Dentist", "Dental Surgeon", "Orthodontist"];

export default function ClinicInformationPage() {
    const [data, setData] = useState({ config: null, services: [], doctors: [] });
    const [search, setSearch] = useState("");
    const [specialistFilter, setSpecialistFilter] = useState("ALL");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;

        api.get("/clinic-information")
            .then(({ data: response }) => {
                if (active) {
                    setData({
                        config: response.config ?? null,
                        services: Array.isArray(response.services) ? response.services : [],
                        doctors: Array.isArray(response.doctors) ? response.doctors : [],
                    });
                }
            })
            .catch(() => notifyError("Load Failed", "Could not fetch clinic information."))
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    const filteredServices = useMemo(() => {
        const query = search.trim().toLowerCase();

        return data.services.filter((service) => {
            const matchesQuery =
                !query ||
                String(service.service_name ?? "").toLowerCase().includes(query) ||
                String(service.service_code ?? "").toLowerCase().includes(query);

            const matchesSpecialist =
                specialistFilter === "ALL" || service.specialist_type === specialistFilter;

            return matchesQuery && matchesSpecialist;
        });
    }, [data.services, search, specialistFilter]);

    const config = data.config ?? {};

    return (
        <div className="mx-auto max-w-7xl space-y-6">
            <PrintHeader documentTitle="Official Clinic Information & Fee Schedule" />

            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <p className="text-xs font-extrabold tracking-[0.18em] text-accent uppercase">
                        Studio reference
                    </p>
                    <h1 className="font-display mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                        Clinic Information &amp; Fee Schedule
                    </h1>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                        Approved procedure rates, specialist routing, and Health Card coverage policies
                        for RiteBrite Dental Studio.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => window.print()}
                    className="accent-gradient focus-ring inline-flex items-center gap-2 self-start rounded-xl px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:brightness-110 print:hidden"
                >
                    <Printer className="h-4 w-4" />
                    Print Schedule
                </button>
            </div>

            {loading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm font-semibold text-slate-400">
                    Loading studio information…
                </div>
            ) : (
                <>
                    <div className="grid gap-5 md:grid-cols-3">
                        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                            <h2 className="font-display flex items-center gap-2.5 text-base font-extrabold text-ink">
                                <Building2 className="h-5 w-5 text-accent" />
                                Location &amp; Hours
                            </h2>
                            <div className="mt-4 space-y-3 text-xs leading-5 text-slate-600">
                                <p className="flex items-start gap-2">
                                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                                    24 Trafalgar Road, New Kingston, Kingston 10, Jamaica
                                </p>
                                <p className="flex items-center gap-2">
                                    <Phone className="h-4 w-4 shrink-0 text-accent" />
                                    (876) 555-0100 · frontdesk@ritebritedental.com
                                </p>
                                <p className="flex items-start gap-2">
                                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                                    <span>
                                        Monday – Friday: 8:00 AM – 5:00 PM
                                        <br />
                                        Saturday: 9:00 AM – 2:00 PM (by appointment)
                                    </span>
                                </p>
                            </div>
                        </section>

                        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                            <h2 className="font-display flex items-center gap-2.5 text-base font-extrabold text-ink">
                                <CreditCard className="h-5 w-5 text-accent" />
                                Health Card &amp; FX Policy
                            </h2>
                            <ul className="mt-4 space-y-2.5 text-xs text-slate-600">
                                <li className="flex justify-between gap-3">
                                    <span>Coverage split</span>
                                    <strong className="text-right text-ink">
                                        {config.insurance_pct ?? 80}% card / {config.patient_copay_pct ?? 20}%
                                        patient
                                    </strong>
                                </li>
                                <li className="flex justify-between gap-3">
                                    <span>Annual card limit</span>
                                    <strong className="text-accent">
                                        {formatMoney(config.card_max_limit ?? 15000)}
                                    </strong>
                                </li>
                                <li className="flex justify-between gap-3">
                                    <span>Live exchange rate</span>
                                    <strong className="text-ink">
                                        US$1 = J${Number(config.usd_to_jmd_rate ?? 156.25).toFixed(2)}
                                    </strong>
                                </li>
                                <li className="flex justify-between gap-3">
                                    <span>Reminder lead time</span>
                                    <strong className="text-ink">
                                        {config.reminder_lead_hrs ?? 48} hours
                                    </strong>
                                </li>
                                <li className="flex justify-between gap-3">
                                    <span>Recall threshold</span>
                                    <strong className="text-ink">
                                        {config.recall_inactive_days ?? 180} days
                                    </strong>
                                </li>
                            </ul>
                        </section>

                        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                            <h2 className="font-display flex items-center gap-2.5 text-base font-extrabold text-ink">
                                <Stethoscope className="h-5 w-5 text-accent" />
                                Specialist Routing Roster
                            </h2>
                            <div className="mt-4 space-y-2">
                                {data.doctors.length ? (
                                    data.doctors.map((doctor) => (
                                        <div
                                            key={doctor.emp_number}
                                            className="flex items-center justify-between gap-3 rounded-xl bg-accent-soft/40 px-3 py-2"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate text-xs font-bold text-ink">
                                                    {doctor.first_name} {doctor.last_name}
                                                </p>
                                                <p className="text-[11px] font-semibold text-accent">
                                                    {doctor.specialisation}
                                                </p>
                                            </div>
                                            <span className="font-mono text-[11px] text-slate-500">
                                                {doctor.emp_number}
                                            </span>
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-xs text-slate-500">
                                        No active specialists are configured.
                                    </p>
                                )}
                            </div>
                        </section>
                    </div>

                    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
                            <div>
                                <h2 className="font-display text-base font-extrabold text-ink">
                                    Approved Procedure Fees
                                </h2>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    {filteredServices.length} of {data.services.length} active services
                                </p>
                            </div>

                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <label className="relative block">
                                    <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="search"
                                        value={search}
                                        onChange={(event) => setSearch(event.target.value)}
                                        placeholder="Search procedures…"
                                        className="focus-ring w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm sm:w-72"
                                    />
                                </label>

                                <div className="flex flex-wrap gap-1.5">
                                    {SPECIALIST_FILTERS.map((specialist) => (
                                        <button
                                            key={specialist}
                                            type="button"
                                            onClick={() => setSpecialistFilter(specialist)}
                                            className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                                                specialistFilter === specialist
                                                    ? "accent-gradient text-white"
                                                    : "bg-accent-soft/60 text-accent hover:bg-accent-soft"
                                            }`}
                                        >
                                            {specialist === "ALL" ? "All" : specialist}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[680px] text-left text-sm">
                                <thead className="bg-paper/80 text-[11px] font-extrabold tracking-wider text-slate-500 uppercase">
                                    <tr>
                                        <th className="px-5 py-3">Code</th>
                                        <th className="px-5 py-3">Procedure</th>
                                        <th className="px-5 py-3">Specialist</th>
                                        <th className="px-5 py-3 text-right">Base fee</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredServices.length ? (
                                        filteredServices.map((service) => (
                                            <tr key={service.service_code} className="hover:bg-paper/60">
                                                <td className="px-5 py-3 font-mono text-xs font-bold text-accent">
                                                    {service.service_code}
                                                </td>
                                                <td className="px-5 py-3 font-semibold text-ink">
                                                    {service.service_name}
                                                </td>
                                                <td className="px-5 py-3 text-xs text-slate-600">
                                                    {service.specialist_type}
                                                </td>
                                                <td className="px-5 py-3 text-right font-bold text-ink">
                                                    {formatMoney(
                                                        service.base_cost,
                                                        service.currency === "USD" ? "USD" : "JMD"
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={4} className="px-5 py-10 text-center text-sm text-slate-500">
                                                No procedures match the current filters.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    <div className="flex items-start gap-3 rounded-2xl border border-accent-bright/40 bg-accent-soft/40 p-5 text-xs leading-6 text-slate-600">
                        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                        <p>
                            Fees are indicative and may be adjusted following clinical examination. Health
                            Card claims are subject to the annual limit and the published card/patient
                            split. All prices are confirmed at checkout before payment is collected.
                        </p>
                    </div>
                </>
            )}
        </div>
    );
}
