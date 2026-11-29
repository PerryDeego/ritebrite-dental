import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
    AlertTriangle,
    ArrowLeft,
    CalendarDays,
    CheckCircle2,
    Clock,
    RefreshCw,
    Stethoscope,
    UserRound,
} from "lucide-react";
import publicApi from "../../api/public-client";
import { errorMessage, formatDate } from "../../utils/api";
import { notifyError, notifySuccess } from "../../utils/alerts";

const pad = (value) => String(value).padStart(2, "0");

const today = () => {
    const date = new Date();
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const dateInputValue = (value) => {
    if (!value) return today();

    const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return today();

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export default function AppointmentResponsePage() {
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token");

    const [details, setDetails] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [rescheduling, setRescheduling] = useState(false);
    const [date, setDate] = useState(today());
    const [slots, setSlots] = useState([]);
    const [loadingSlots, setLoadingSlots] = useState(false);
    const [selectedSlot, setSelectedSlot] = useState("");

    useEffect(() => {
        if (!token) {
            setError("This response link is missing. Please use the link sent with your appointment.");
            setLoading(false);
            return;
        }

        let active = true;

        publicApi
            .get(`/appointment-links/${encodeURIComponent(token)}`)
            .then(({ data }) => {
                if (!active) return;
                setDetails(data);
                setDate(dateInputValue(data.appointment?.scheduled_at));
            })
            .catch((requestError) => {
                if (active) {
                    setError(errorMessage(requestError, "This link is invalid or has expired."));
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [token]);

    useEffect(() => {
        if (!rescheduling || !details?.staff_emp_number || !date) {
            setSlots([]);
            return;
        }

        let active = true;
        setLoadingSlots(true);

        publicApi
            .get("/public/booking/availability", {
                params: { staff_emp_number: details.staff_emp_number, date },
            })
            .then(({ data }) => {
                if (active) setSlots(Array.isArray(data.slots) ? data.slots : []);
            })
            .catch(() => {
                if (active) setSlots([]);
            })
            .finally(() => {
                if (active) setLoadingSlots(false);
            });

        return () => {
            active = false;
        };
    }, [date, details?.staff_emp_number, rescheduling]);

    const startReschedule = () => {
        setDate(dateInputValue(details?.appointment?.scheduled_at));
        setSelectedSlot("");
        setRescheduling(true);
    };

    const handleConfirm = async () => {
        setBusy(true);

        try {
            const { data } = await publicApi.post(`/appointment-links/${encodeURIComponent(token)}/confirm`);
            setDetails((previous) => ({
                ...previous,
                appointment: data.appointment || previous?.appointment,
            }));
            await notifySuccess(data.message || "Your appointment is confirmed.");
        } catch (requestError) {
            await notifyError(errorMessage(requestError, "Unable to confirm this appointment."));
        } finally {
            setBusy(false);
        }
    };

    const handleReschedule = async () => {
        if (!selectedSlot) {
            await notifyError("Choose an available time slot first.");
            return;
        }

        setBusy(true);

        try {
            const { data } = await publicApi.post(
                `/appointment-links/${encodeURIComponent(token)}/reschedule`,
                { scheduled_at: selectedSlot }
            );
            setDetails((previous) => ({
                ...previous,
                appointment: data.appointment || previous?.appointment,
            }));
            setDate(dateInputValue(data.appointment?.scheduled_at));
            setRescheduling(false);
            setSelectedSlot("");
            await notifySuccess(data.message || "Your appointment has been rescheduled.");
        } catch (requestError) {
            await notifyError(errorMessage(requestError, "Unable to reschedule this appointment."));
        } finally {
            setBusy(false);
        }
    };

    const pageShell = (children) => (
        <div className="plum-glow min-h-screen bg-paper text-ink">
            <header className="border-b border-slate-200 bg-white/80">
                <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
                    <Link to="/" className="flex items-center gap-3">
                        <span className="accent-gradient inline-flex size-10 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-sm">
                            RB.
                        </span>
                        <span>
                            <span className="font-display block text-base font-extrabold text-ink">
                                RiteBrite Dental Studio
                            </span>
                            <span className="block text-[10px] font-bold tracking-[0.14em] text-accent uppercase">
                                Appointment response
                            </span>
                        </span>
                    </Link>
                    <Link
                        to="/booking"
                        className="focus-ring rounded-lg px-3 py-2 text-xs font-bold text-accent hover:bg-accent-soft/60"
                    >
                        Booking →
                    </Link>
                </div>
            </header>
            <main className="mx-auto max-w-3xl px-5 py-10">{children}</main>
        </div>
    );

    if (loading) {
        return pageShell(
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm font-semibold text-slate-400">
                Checking your appointment link…
            </div>
        );
    }

    if (error || !details) {
        return pageShell(
            <section className="rounded-3xl border border-red-200 bg-white p-8 text-center shadow-sm">
                <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-red-50 text-red-600">
                    <AlertTriangle className="size-7" />
                </div>
                <h1 className="font-display mt-5 text-2xl font-extrabold text-ink">
                    This link cannot be used
                </h1>
                <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
                    {error || "The appointment link is invalid or has expired."}
                </p>
                <Link
                    to="/booking"
                    className="accent-gradient focus-ring mt-7 inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:brightness-110"
                >
                    <ArrowLeft className="size-4" />
                    Book an appointment
                </Link>
            </section>
        );
    }

    const appointment = details.appointment || {};
    const confirmed = Boolean(appointment.confirmed_at) || appointment.status === "confirmed";

    return pageShell(
        <div className="space-y-6">
            <div>
                <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">
                    Confirm or change your visit
                </h1>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                    Review the details below, then confirm your appointment or choose a new time.
                </p>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <h2 className="font-display flex items-center gap-2 text-base font-extrabold text-ink">
                        <CalendarDays className="size-5 text-accent" />
                        Appointment details
                    </h2>
                    {confirmed ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-bright/40 bg-accent-soft px-3 py-1 text-[11px] font-extrabold text-accent">
                            <CheckCircle2 className="size-3.5" />
                            Confirmed
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-700">
                            <Clock className="size-3.5" />
                            Awaiting confirmation
                        </span>
                    )}
                </div>

                <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                    {[
                        ["Patient", appointment.patient_name, UserRound],
                        ["Service", appointment.service_name, Stethoscope],
                        ["Specialist type", appointment.specialist_type, Stethoscope],
                        ["Doctor", appointment.doctor_name, UserRound],
                        ["Date & time", formatDate(appointment.scheduled_at, true), CalendarDays],
                        ["Status", appointment.status || "scheduled", CheckCircle2],
                    ].map(([label, value, Icon]) => (
                        <div key={label} className="rounded-xl bg-paper/70 p-4">
                            <dt className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-slate-500 uppercase">
                                <Icon className="size-3.5 text-accent" />
                                {label}
                            </dt>
                            <dd className="mt-1 text-sm font-bold text-ink capitalize">{value || "—"}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            {details.expires_at && (
                <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-700">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    This link expires on {formatDate(details.expires_at, true)}. Please respond before then.
                </p>
            )}

            {rescheduling ? (
                <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div>
                        <h2 className="font-display text-base font-extrabold text-ink">Choose a new time</h2>
                        <p className="mt-1 text-xs text-slate-500">
                            Live availability for {appointment.doctor_name || "your specialist"}.
                        </p>
                    </div>

                    <label className="block text-xs font-bold text-slate-600">
                        Preferred date
                        <input
                            type="date"
                            min={today()}
                            value={date}
                            onChange={(event) => {
                                setDate(event.target.value);
                                setSelectedSlot("");
                            }}
                            className="focus-ring mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                        />
                    </label>

                    {loadingSlots ? (
                        <p className="text-xs text-slate-400">Checking availability…</p>
                    ) : slots.length ? (
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                            {slots.map((slot) => (
                                <button
                                    key={slot.datetime}
                                    type="button"
                                    disabled={!slot.available}
                                    onClick={() => setSelectedSlot(slot.datetime)}
                                    className={`rounded-lg border px-2 py-2 text-xs font-bold transition ${
                                        selectedSlot === slot.datetime
                                            ? "accent-gradient border-transparent text-white"
                                            : slot.available
                                              ? "border-slate-300 bg-white text-ink hover:bg-accent-soft/60"
                                              : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                                    }`}
                                >
                                    {slot.label || slot.time}
                                </button>
                            ))}
                        </div>
                    ) : (
                        <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                            No slots found for this date. Try another day.
                        </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            disabled={busy || !selectedSlot}
                            onClick={handleReschedule}
                            className="accent-gradient focus-ring inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <RefreshCw className="size-4" />
                            {busy ? "Saving…" : "Confirm new time"}
                        </button>
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => setRescheduling(false)}
                            className="focus-ring rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-ink transition hover:bg-accent-soft/60"
                        >
                            Cancel
                        </button>
                    </div>
                </section>
            ) : (
                <div className="flex flex-col gap-3 rounded-2xl border border-accent-bright/40 bg-accent-soft/40 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs leading-6 text-slate-600">
                        Need a different time? Choose another available slot with the same specialist.
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            disabled={busy}
                            onClick={startReschedule}
                            className="focus-ring inline-flex items-center gap-2 rounded-xl border border-accent-bright/50 bg-white px-5 py-3 text-sm font-bold text-accent transition hover:bg-accent-soft/70"
                        >
                            <CalendarDays className="size-4" />
                            Reschedule
                        </button>
                        <button
                            type="button"
                            disabled={busy || confirmed}
                            onClick={handleConfirm}
                            className="accent-gradient focus-ring inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <CheckCircle2 className="size-4" />
                            {confirmed ? "Already confirmed" : busy ? "Confirming…" : "Confirm appointment"}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
