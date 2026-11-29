import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    ArrowLeft,
    CalendarDays,
    CheckCircle2,
    Clock,
    ShieldCheck,
    Stethoscope,
    UserRound,
} from "lucide-react";
import api from "../../api/client";
import { errorMessage, formatMoney } from "../../utils/api";
import { notifyError, notifySuccess } from "../../utils/alerts";

const tomorrow = () => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return date.toISOString().slice(0, 10);
};

const initialForm = {
    patient_type: "new",
    reg_number: "",
    first_name: "",
    last_name: "",
    phone_number: "",
    email: "",
    date_of_birth: "",
    address: "",
    allergies: "",
    service_code: "",
    staff_emp_number: "",
    date: tomorrow(),
    scheduled_at: "",
    notes: "",
};

export default function OnlineBookingPage() {
    const [services, setServices] = useState([]);
    const [doctors, setDoctors] = useState([]);
    const [form, setForm] = useState(initialForm);
    const [slots, setSlots] = useState([]);
    const [loadingOptions, setLoadingOptions] = useState(true);
    const [loadingSlots, setLoadingSlots] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [confirmation, setConfirmation] = useState(null);

    const updateField = (field, value) => {
        setForm((previous) => ({ ...previous, [field]: value }));
    };

    useEffect(() => {
        let active = true;

        api.get("/public/booking/options")
            .then(({ data }) => {
                if (!active) return;

                setServices(Array.isArray(data.services) ? data.services : []);
                setDoctors(Array.isArray(data.doctors) ? data.doctors : []);
            })
            .catch((error) => notifyError("Booking Unavailable", errorMessage(error)))
            .finally(() => {
                if (active) {
                    setLoadingOptions(false);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    const selectedService = services.find((service) => service.service_code === form.service_code);

    const eligibleDoctors = useMemo(() => {
        if (!selectedService) return doctors;

        return doctors.filter(
            (doctor) => doctor.specialisation === selectedService.specialist_type
        );
    }, [doctors, selectedService]);

    const handleServiceChange = (serviceCode) => {
        const service = services.find((item) => item.service_code === serviceCode);
        const match = service
            ? doctors.find((doctor) => doctor.specialisation === service.specialist_type)
            : null;

        setForm((previous) => ({
            ...previous,
            service_code: serviceCode,
            staff_emp_number: match?.emp_number ?? "",
            scheduled_at: "",
        }));
    };

    useEffect(() => {
        if (!form.staff_emp_number || !form.date) {
            setSlots([]);
            return;
        }

        let active = true;
        setLoadingSlots(true);

        const query = new URLSearchParams({
            staff_emp_number: form.staff_emp_number,
            date: form.date,
        });

        api.get(`/public/booking/availability?${query.toString()}`)
            .then(({ data }) => {
                if (active) {
                    setSlots(Array.isArray(data.slots) ? data.slots : []);
                }
            })
            .catch(() => {
                if (active) {
                    setSlots([]);
                }
            })
            .finally(() => {
                if (active) {
                    setLoadingSlots(false);
                }
            });

        return () => {
            active = false;
        };
    }, [form.staff_emp_number, form.date]);

    const handleSubmit = async (event) => {
        event.preventDefault();

        if (!form.scheduled_at) {
            notifyError("Select a time slot", "Please choose an available appointment time.");
            return;
        }

        setSubmitting(true);

        try {
            const { data } = await api.post("/public/booking/confirm", form);
            setConfirmation(data);
            notifySuccess("Booking confirmed", data.message);
        } catch (error) {
            notifyError("Booking failed", errorMessage(error, "Unable to confirm this booking."));
        } finally {
            setSubmitting(false);
        }
    };

    const resetBooking = () => {
        setConfirmation(null);
        setForm({ ...initialForm, date: tomorrow() });
        setSlots([]);
    };

    return (
        <div className="plum-glow min-h-screen bg-paper text-ink">
            <header className="bg-ink text-white">
                <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
                    <Link to="/" className="flex items-center gap-3">
                        <span className="accent-gradient inline-flex size-10 items-center justify-center rounded-xl text-xs font-extrabold text-white">
                            RB.
                        </span>
                        <span>
                            <span className="font-display block text-base font-extrabold">
                                RiteBrite Dental Studio
                            </span>
                            <span className="block text-[10px] font-bold tracking-[0.14em] text-accent-bright uppercase">
                                New Kingston · Online booking
                            </span>
                        </span>
                    </Link>

                    <div className="flex items-center gap-4 text-xs font-bold">
                        <Link to="/patient/login" className="text-white/80 hover:text-white">
                            Patient login
                        </Link>
                        <Link to="/login" className="text-white/80 hover:text-white">
                            Staff login →
                        </Link>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-5xl px-5 py-10">
                {confirmation ? (
                    <section className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                        <div className="accent-gradient-soft mx-auto flex size-16 items-center justify-center rounded-full text-accent">
                            <CheckCircle2 className="h-8 w-8" />
                        </div>
                        <h1 className="font-display mt-5 text-2xl font-extrabold text-ink sm:text-3xl">
                            Your visit is confirmed
                        </h1>
                        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-slate-600">
                            Thank you, <strong>{confirmation.patient_name}</strong>. Your patient
                            registration number is{" "}
                            <span className="font-mono font-bold text-accent">
                                {confirmation.reg_number}
                            </span>
                            . Please arrive ten minutes before your appointment.
                        </p>

                        <div className="mx-auto mt-6 max-w-md space-y-2 rounded-2xl border border-slate-200 bg-paper/70 p-5 text-left text-xs">
                            <p className="flex justify-between gap-3">
                                <span className="text-slate-500">Treatment</span>
                                <strong className="text-right text-ink">
                                    {confirmation.appointment?.service?.service_name || "—"}
                                </strong>
                            </p>
                            <p className="flex justify-between gap-3">
                                <span className="text-slate-500">Specialist</span>
                                <strong className="text-right text-ink">
                                    {confirmation.appointment?.doctor?.full_name || "—"}
                                </strong>
                            </p>
                            <p className="flex justify-between gap-3">
                                <span className="text-slate-500">Date &amp; time</span>
                                <strong className="text-right text-ink">
                                    {confirmation.appointment?.scheduled_at
                                        ? new Date(confirmation.appointment.scheduled_at).toLocaleString(
                                              "en-JM",
                                              { dateStyle: "full", timeStyle: "short" }
                                          )
                                        : "—"}
                                </strong>
                            </p>
                        </div>

                        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                            <button
                                type="button"
                                onClick={resetBooking}
                                className="accent-gradient focus-ring rounded-xl px-6 py-3 text-sm font-bold text-white shadow-xs transition hover:brightness-110"
                            >
                                Book another visit
                            </button>
                            <Link
                                to="/"
                                className="focus-ring inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-ink transition hover:bg-accent-soft/60"
                            >
                                Back to home
                            </Link>
                        </div>
                    </section>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div>
                            <Link
                                to="/"
                                className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-accent hover:underline"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                Back to home
                            </Link>
                            <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">
                                Book your dental visit
                            </h1>
                            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                                Choose a procedure and we will match you with the right dentist, dental
                                surgeon, or orthodontist. Live availability is shown for each specialist.
                            </p>
                        </div>

                        {loadingOptions ? (
                            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm font-semibold text-slate-400">
                                Loading booking options…
                            </div>
                        ) : (
                            <>
                                <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                                    <h2 className="font-display flex items-center gap-2 text-base font-extrabold text-ink">
                                        <Stethoscope className="h-5 w-5 text-accent" />
                                        1. Treatment &amp; specialist
                                    </h2>

                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <label className="block text-xs font-bold text-slate-600">
                                            Procedure *
                                            <select
                                                required
                                                value={form.service_code}
                                                onChange={(event) => handleServiceChange(event.target.value)}
                                                className="focus-ring mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                                            >
                                                <option value="">Select a procedure</option>
                                                {services.map((service) => (
                                                    <option key={service.service_code} value={service.service_code}>
                                                        {service.service_name} ·{" "}
                                                        {service.currency === "USD"
                                                            ? formatMoney(service.base_cost, "USD")
                                                            : formatMoney(service.base_cost)}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>

                                        <label className="block text-xs font-bold text-slate-600">
                                            Specialist *
                                            <select
                                                required
                                                value={form.staff_emp_number}
                                                onChange={(event) => {
                                                    updateField("staff_emp_number", event.target.value);
                                                    updateField("scheduled_at", "");
                                                }}
                                                className="focus-ring mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                                            >
                                                <option value="">Select a specialist</option>
                                                {eligibleDoctors.map((doctor) => (
                                                    <option key={doctor.emp_number} value={doctor.emp_number}>
                                                        {doctor.first_name} {doctor.last_name} ·{" "}
                                                        {doctor.specialisation}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    </div>

                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <label className="block text-xs font-bold text-slate-600">
                                            Appointment date *
                                            <input
                                                required
                                                type="date"
                                                min={new Date().toISOString().slice(0, 10)}
                                                value={form.date}
                                                onChange={(event) => {
                                                    updateField("date", event.target.value);
                                                    updateField("scheduled_at", "");
                                                }}
                                                className="focus-ring mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                                            />
                                        </label>

                                        <div className="flex items-end">
                                            <p className="flex items-center gap-2 rounded-xl bg-accent-soft/50 px-3 py-2.5 text-xs font-semibold text-accent">
                                                <Clock className="h-4 w-4" />
                                                30-minute slots · closed Sundays
                                            </p>
                                        </div>
                                    </div>

                                    <div>
                                        <p className="mb-2 text-xs font-bold text-slate-600">
                                            Available times *
                                        </p>
                                        {loadingSlots ? (
                                            <p className="text-xs text-slate-400">Checking availability…</p>
                                        ) : slots.length ? (
                                            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                                                {slots.map((slot) => (
                                                    <button
                                                        key={slot.datetime}
                                                        type="button"
                                                        disabled={!slot.available}
                                                        onClick={() => updateField("scheduled_at", slot.datetime)}
                                                        className={`rounded-lg border px-2 py-2 text-xs font-bold transition ${
                                                            form.scheduled_at === slot.datetime
                                                                ? "accent-gradient border-transparent text-white"
                                                                : slot.available
                                                                  ? "border-slate-300 bg-white text-ink hover:bg-accent-soft/60"
                                                                  : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                                                        }`}
                                                    >
                                                        {slot.label}
                                                    </button>
                                                ))}
                                            </div>
                                        ) : (
                                            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                                                Select a specialist and date to view available times.
                                            </p>
                                        )}
                                    </div>
                                </section>

                                <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                                    <h2 className="font-display flex items-center gap-2 text-base font-extrabold text-ink">
                                        <UserRound className="h-5 w-5 text-accent" />
                                        2. Patient details
                                    </h2>

                                    <div className="flex flex-wrap gap-2">
                                        {[
                                            ["new", "I am a new patient"],
                                            ["existing", "I already have a registration number"],
                                        ].map(([value, label]) => (
                                            <button
                                                key={value}
                                                type="button"
                                                onClick={() => updateField("patient_type", value)}
                                                className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                                                    form.patient_type === value
                                                        ? "accent-gradient text-white"
                                                        : "bg-accent-soft/60 text-accent hover:bg-accent-soft"
                                                }`}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>

                                    {form.patient_type === "existing" ? (
                                        <label className="block text-xs font-bold text-slate-600">
                                            Registration number *
                                            <input
                                                required
                                                value={form.reg_number}
                                                onChange={(event) =>
                                                    updateField("reg_number", event.target.value.toUpperCase())
                                                }
                                                placeholder="PT-10001"
                                                className="focus-ring mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm"
                                            />
                                        </label>
                                    ) : (
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            {[
                                                ["first_name", "First name *", "text"],
                                                ["last_name", "Last name *", "text"],
                                                ["phone_number", "Phone number *", "tel"],
                                                ["email", "Email address", "email"],
                                                ["date_of_birth", "Date of birth *", "date"],
                                            ].map(([field, label, type]) => (
                                                <label key={field} className="block text-xs font-bold text-slate-600">
                                                    {label}
                                                    <input
                                                        required={field !== "email"}
                                                        type={type}
                                                        value={form[field]}
                                                        onChange={(event) => updateField(field, event.target.value)}
                                                        className="focus-ring mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                                                    />
                                                </label>
                                            ))}
                                            <label className="block text-xs font-bold text-slate-600 sm:col-span-2">
                                                Address *
                                                <input
                                                    required
                                                    value={form.address}
                                                    onChange={(event) => updateField("address", event.target.value)}
                                                    className="focus-ring mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                                                />
                                            </label>
                                            <label className="block text-xs font-bold text-slate-600 sm:col-span-2">
                                                Allergies
                                                <input
                                                    value={form.allergies}
                                                    onChange={(event) => updateField("allergies", event.target.value)}
                                                    placeholder="List any known allergies"
                                                    className="focus-ring mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                                                />
                                            </label>
                                        </div>
                                    )}

                                    <label className="block text-xs font-bold text-slate-600">
                                        Anything we should know? (optional)
                                        <textarea
                                            rows={3}
                                            maxLength={255}
                                            value={form.notes}
                                            onChange={(event) => updateField("notes", event.target.value)}
                                            className="focus-ring mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                                        />
                                    </label>
                                </section>

                                <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-accent-bright/40 bg-accent-soft/40 p-5 sm:flex-row sm:items-center">
                                    <p className="flex items-start gap-3 text-xs leading-6 text-slate-600">
                                        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                                        <span>
                                            Your details are used only to coordinate this appointment and your
                                            clinical record at RiteBrite Dental Studio.
                                        </span>
                                    </p>
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="accent-gradient focus-ring inline-flex shrink-0 items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white shadow-xs transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        <CalendarDays className="h-4 w-4" />
                                        {submitting ? "Confirming…" : "Confirm appointment"}
                                    </button>
                                </div>
                            </>
                        )}
                    </form>
                )}
            </main>
        </div>
    );
}
