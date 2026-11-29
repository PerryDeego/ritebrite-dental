import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Users, CalendarClock, CreditCard, BarChart3, ArrowRight } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

export function CommandSearch() {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [patients, setPatients] = useState([]);
    const navigate = useNavigate();
    const { hasRole } = useAuth();

    useEffect(() => {
        const handleKeyDown = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                setOpen((prev) => !prev);
            }
            if (e.key === "Escape") setOpen(false);
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, []);

    useEffect(() => {
        if (!open || query.trim().length < 2) {
            setPatients([]);
            return;
        }
        const timer = setTimeout(() => {
            api.get(`/patients?search=${encodeURIComponent(query)}`)
                .then(({ data }) => setPatients(data.data?.slice(0, 5) || []))
                .catch(() => setPatients([]));
        }, 200);
        return () => clearTimeout(timer);
    }, [query, open]);

    const go = (path) => {
        setOpen(false);
        setQuery("");
        navigate(path);
    };

    const quickLinks = [
        { label: "Patient Directory", path: "/patients", icon: Users, roles: ["admin_hr", "front_desk", "dentist", "dental_surgeon", "orthodontist"] },
        { label: "Appointments & 48-Hr Reminders", path: "/appointments", icon: CalendarClock, roles: ["admin_hr", "front_desk", "dentist", "dental_surgeon", "orthodontist"] },
        { label: "POS 80/20 Billing & Receipts", path: "/billing", icon: CreditCard, roles: ["admin_hr", "front_desk"] },
        { label: "Financial & Clinical Reports", path: "/reports", icon: BarChart3, roles: ["admin_hr", "front_desk", "dentist", "dental_surgeon", "orthodontist"] },
    ].filter((l) => hasRole(...l.roles));

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs text-slate-500 transition cursor-pointer"
            >
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <span>Quick search...</span>
                <kbd className="hidden sm:inline-block rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 border border-slate-200">
                    ⌘K
                </kbd>
            </button>

            {open && (
                <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-slate-950/60 backdrop-blur-xs">
                    <div className="fixed inset-0" onClick={() => setOpen(false)} />
                    <div className="relative z-10 w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
                        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200">
                            <Search className="h-5 w-5 text-accent shrink-0" />
                            <input
                                autoFocus
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search patients (name, PT-10001, phone) or jump to page..."
                                className="w-full text-sm focus:outline-none"
                            />
                        </div>

                        <div className="max-h-80 overflow-y-auto p-3 space-y-4">
                            {patients.length > 0 && (
                                <div>
                                    <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                        Matching Patients
                                    </p>
                                    {patients.map((p) => (
                                        <button
                                            key={p.reg_number}
                                            type="button"
                                            onClick={() => go("/patients")}
                                            className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-teal-50 text-left text-sm transition"
                                        >
                                            <div>
                                                <span className="font-bold text-ink">{p.full_name}</span>
                                                <span className="ml-2 text-xs font-mono text-slate-500">
                                                    {p.reg_number}
                                                </span>
                                            </div>
                                            <span className="text-xs text-teal-700 font-semibold">
                                                Card: J${Number(p.card_balance).toLocaleString()}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}

                            <div>
                                <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    Quick Navigation
                                </p>
                                {quickLinks.map(({ label, path, icon: Icon }) => (
                                    <button
                                        key={path}
                                        type="button"
                                        onClick={() => go(path)}
                                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 text-sm text-slate-700 transition"
                                    >
                                        <span className="flex items-center gap-2.5 font-medium">
                                            <Icon className="h-4 w-4 text-accent" />
                                            {label}
                                        </span>
                                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

