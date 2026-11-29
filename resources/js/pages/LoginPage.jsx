import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, UserCircle2 } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Field, inputClass } from "../components/ui/crud";
import { errorMessage } from "../utils/api";
import { notifyError } from "../utils/alerts";

export default function LoginPage() {
    const { login, user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (user) {
            navigate("/dashboard", { replace: true });
        }
    }, [navigate, user]);

    const handleSubmit = async (event) => {
        event.preventDefault();
        setSubmitting(true);
        setError(null);

        try {
            await login(username.trim(), password);
            navigate(location.state?.from?.pathname || "/dashboard", { replace: true });
        } catch (requestError) {
            const message = errorMessage(requestError, "Unable to sign in.");
            setError(message);
            await notifyError(message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="flex min-h-screen flex-col lg:flex-row">
            <section
                className="relative isolate hidden min-h-screen flex-col justify-between bg-cover bg-center p-10 text-white lg:flex lg:w-[46%]"
                style={{
                    backgroundImage:
                        "radial-gradient(circle at 72% 22%, rgba(192, 132, 252, 0.32), transparent 36%), radial-gradient(circle at 12% 78%, rgba(244, 114, 182, 0.2), transparent 34%), linear-gradient(180deg, rgb(27 16 43 / 92%) 0%, rgb(27 16 43 / 76%) 100%), url('/images/hero-dentistry.jpg')",
                }}
                aria-hidden="true"
            >
                <div>
                    <span className="accent-gradient inline-flex size-11 items-center justify-center rounded-xl text-sm font-extrabold shadow-lg">
                        RB.
                    </span>
                    <p className="mt-10 text-xs font-extrabold tracking-[0.2em] text-accent-bright uppercase">
                        RiteBrite Dental Studio
                    </p>
                    <h1 className="font-display mt-4 max-w-lg text-4xl leading-tight font-extrabold tracking-tight">
                        Coordinated care, <span className="accent-text-bright">brilliantly run.</span>
                    </h1>
                    <p className="mt-5 max-w-md text-sm leading-7 text-white/75">
                        Patient records, specialist scheduling, Health Card billing and clinical
                        reporting — together in one calm workspace.
                    </p>
                </div>

                <div className="grid grid-cols-3 gap-3 border-t border-white/15 pt-6">
                    {[
                        ["01", "Patient first"],
                        ["02", "One care record"],
                        ["03", "Secure by design"],
                    ].map(([number, label]) => (
                        <div key={number}>
                            <p className="font-display text-xl font-extrabold accent-text-bright">
                                {number}
                            </p>
                            <p className="mt-1 text-[11px] font-semibold tracking-wide text-white/70 uppercase">
                                {label}
                            </p>
                        </div>
                    ))}
                </div>
            </section>

            <main className="flex flex-1 items-center justify-center px-5 py-12 sm:px-10">
                <div className="w-full max-w-md">
                    <div className="mb-8 lg:hidden">
                        <span className="accent-gradient inline-flex size-10 items-center justify-center rounded-xl text-sm font-extrabold text-white">
                            RB.
                        </span>
                    </div>

                    <p className="text-xs font-extrabold tracking-[0.18em] text-accent uppercase">
                        Staff portal
                    </p>
                    <h2 className="font-display mt-2 text-3xl font-extrabold tracking-tight text-ink">
                        Sign in to your <span className="accent-text">workspace</span>
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                        Use your staff credentials to continue to the practice portal.
                    </p>

                    {error && (
                        <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="mt-7 space-y-4">
                        <Field label="Username">
                            <div className="relative">
                                <UserCircle2 className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                                <input
                                    autoComplete="username"
                                    autoFocus
                                    required
                                    value={username}
                                    onChange={(event) => setUsername(event.target.value)}
                                    placeholder="e.g. admin"
                                    className={`${inputClass} pl-9`}
                                />
                            </div>
                        </Field>

                        <Field label="Password">
                            <div className="relative">
                                <LockKeyhole className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                                <input
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="current-password"
                                    required
                                    value={password}
                                    onChange={(event) => setPassword(event.target.value)}
                                    placeholder="••••••••••"
                                    className={`${inputClass} pr-10 pl-9`}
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

                        <button
                            type="submit"
                            disabled={submitting}
                            className="focus-ring accent-gradient inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold text-white transition hover:brightness-110 disabled:opacity-60"
                        >
                            {submitting ? "Signing in…" : "Sign in"}
                            {!submitting && <ArrowRight className="size-4" />}
                        </button>
                    </form>

                    <p className="mt-6 text-center text-xs leading-5 text-slate-500">
                        Access is restricted to authorised RiteBrite team members.
                        <br />
                        <Link to="/patient/login" className="font-bold text-accent hover:underline">
                            Looking for your dental records? Patient login →
                        </Link>
                    </p>
                </div>
            </main>
        </div>
    );
}
