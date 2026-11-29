import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    ArrowRight,
    CalendarPlus,
    Eye,
    EyeOff,
    KeyRound,
    ShieldCheck,
    UserRound,
} from "lucide-react";
import { Field, inputClass } from "../../components/ui/crud";
import { usePatientAuth } from "../../context/PatientAuthContext";
import { errorMessage } from "../../utils/api";
import { notifyError } from "../../utils/alerts";

const emptyForm = {
    email: "",
    password: "",
    password_confirmation: "",
    reg_number: "",
    date_of_birth: "",
    phone_number: "",
};

export default function PatientLoginPage() {
    const { patient, login, activate } = usePatientAuth();
    const navigate = useNavigate();
    const [mode, setMode] = useState("login");
    const [form, setForm] = useState(emptyForm);
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (patient) {
            navigate("/patient/portal", { replace: true });
        }
    }, [navigate, patient]);

    const updateField = (field, value) => {
        setForm((previous) => ({ ...previous, [field]: value }));
    };

    const switchMode = (nextMode) => {
        setMode(nextMode);
        setError(null);
        setForm(emptyForm);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setSubmitting(true);
        setError(null);

        try {
            if (mode === "login") {
                await login(form.email.trim(), form.password);
            } else {
                await activate({
                    reg_number: form.reg_number.trim().toUpperCase(),
                    email: form.email.trim(),
                    date_of_birth: form.date_of_birth,
                    phone_number: form.phone_number.trim(),
                    password: form.password,
                    password_confirmation: form.password_confirmation,
                });
            }
            navigate("/patient/portal", { replace: true });
        } catch (requestError) {
            const message = errorMessage(requestError, "Unable to continue. Please try again.");
            setError(message);
            await notifyError(message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="plum-glow flex min-h-screen flex-col bg-paper text-ink">
            <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
                <Link to="/" className="flex items-center gap-3">
                    <span className="accent-gradient inline-flex size-10 items-center justify-center rounded-xl text-xs font-extrabold text-white">
                        RB.
                    </span>
                    <span>
                        <span className="font-display block text-sm font-extrabold">
                            RiteBrite Dental Studio
                        </span>
                        <span className="block text-[10px] font-bold tracking-[0.14em] text-accent uppercase">
                            Patient self-service
                        </span>
                    </span>
                </Link>

                <div className="flex items-center gap-4 text-xs font-bold">
                    <Link to="/booking" className="text-accent hover:underline">
                        Book a visit
                    </Link>
                    <Link to="/login" className="text-slate-500 hover:text-ink">
                        Staff portal
                    </Link>
                </div>
            </header>

            <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-6 py-10 lg:grid-cols-[1fr_420px]">
                <section className="hidden lg:block">
                    <p className="text-xs font-extrabold tracking-[0.18em] text-accent uppercase">
                        Your care, in one place
                    </p>
                    <h1 className="font-display mt-3 text-4xl leading-tight font-extrabold tracking-tight">
                        Check your visits, receipts and{" "}
                        <span className="accent-text">dental records.</span>
                    </h1>
                    <p className="mt-5 max-w-lg text-sm leading-7 text-slate-600">
                        Sign in with the email address on your patient record. If this is your first
                        visit to the self-service portal, activate your account with your registration
                        number and identity details.
                    </p>

                    <div className="mt-8 grid max-w-lg gap-3 sm:grid-cols-2">
                        {[
                            [ShieldCheck, "Private, scoped access"],
                            [CalendarPlus, "Upcoming appointments"],
                            [UserRound, "Personal record check"],
                            [KeyRound, "Change your password"],
                        ].map(([Icon, label]) => (
                            <div
                                key={label}
                                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white/80 p-3.5 text-xs font-bold text-slate-600"
                            >
                                <Icon className="h-4 w-4 text-accent" />
                                {label}
                            </div>
                        ))}
                    </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                    <div className="flex rounded-xl bg-accent-soft/50 p-1">
                        {[
                            ["login", "Sign in"],
                            ["activate", "Activate account"],
                        ].map(([value, label]) => (
                            <button
                                key={value}
                                type="button"
                                onClick={() => switchMode(value)}
                                className={`flex-1 rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                                    mode === value
                                        ? "accent-gradient text-white shadow-xs"
                                        : "text-accent hover:bg-white/70"
                                }`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    <h2 className="font-display mt-6 text-2xl font-extrabold tracking-tight text-ink">
                        {mode === "login" ? "Welcome back" : "Set up your account"}
                    </h2>
                    <p className="mt-1.5 text-xs leading-5 text-slate-500">
                        {mode === "login"
                            ? "Use your patient email and password to continue."
                            : "Confirm the details on your patient record, then choose a password."}
                    </p>

                    {error && (
                        <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-5 text-red-700">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                        {mode === "activate" && (
                            <>
                                <Field label="Registration number">
                                    <input
                                        required
                                        value={form.reg_number}
                                        onChange={(event) =>
                                            updateField("reg_number", event.target.value.toUpperCase())
                                        }
                                        placeholder="PT-10000"
                                        className={`${inputClass} font-mono`}
                                    />
                                </Field>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field label="Date of birth">
                                        <input
                                            required
                                            type="date"
                                            value={form.date_of_birth}
                                            onChange={(event) =>
                                                updateField("date_of_birth", event.target.value)
                                            }
                                            className={inputClass}
                                        />
                                    </Field>
                                    <Field label="Phone number">
                                        <input
                                            required
                                            type="tel"
                                            value={form.phone_number}
                                            onChange={(event) =>
                                                updateField("phone_number", event.target.value)
                                            }
                                            placeholder="876-555-0100"
                                            className={inputClass}
                                        />
                                    </Field>
                                </div>
                            </>
                        )}

                        <Field label="Email address">
                            <input
                                required
                                type="email"
                                autoComplete="email"
                                autoFocus={mode === "login"}
                                value={form.email}
                                onChange={(event) => updateField("email", event.target.value)}
                                placeholder="you@example.com"
                                className={inputClass}
                            />
                        </Field>

                        <Field label={mode === "login" ? "Password" : "Choose a password"}>
                            <div className="relative">
                                <input
                                    required
                                    type={showPassword ? "text" : "password"}
                                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                                    minLength={mode === "activate" ? 8 : undefined}
                                    value={form.password}
                                    onChange={(event) => updateField("password", event.target.value)}
                                    placeholder="••••••••••"
                                    className={`${inputClass} pr-11`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((visible) => !visible)}
                                    className="focus-ring absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-accent"
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                >
                                    {showPassword ? (
                                        <EyeOff className="size-4" />
                                    ) : (
                                        <Eye className="size-4" />
                                    )}
                                </button>
                            </div>
                        </Field>

                        {mode === "activate" && (
                            <Field label="Confirm password">
                                <input
                                    required
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="new-password"
                                    minLength={8}
                                    value={form.password_confirmation}
                                    onChange={(event) =>
                                        updateField("password_confirmation", event.target.value)
                                    }
                                    className={inputClass}
                                />
                            </Field>
                        )}

                        <button
                            type="submit"
                            disabled={submitting}
                            className="focus-ring accent-gradient inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-white transition hover:brightness-110 disabled:opacity-60"
                        >
                            {submitting
                                ? mode === "login"
                                    ? "Signing in…"
                                    : "Activating…"
                                : mode === "login"
                                  ? "Sign in to my records"
                                  : "Activate my account"}
                            {!submitting && <ArrowRight className="size-4" />}
                        </button>
                    </form>

                    <p className="mt-5 text-center text-[11px] leading-5 text-slate-500">
                        Need help activating your account? Call the front desk at (876) 555-0100.
                    </p>
                </section>
            </main>
        </div>
    );
}
