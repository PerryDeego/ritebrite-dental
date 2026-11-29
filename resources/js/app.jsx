import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { PatientAuthProvider, usePatientAuth } from "./context/PatientAuthContext";
import AppShell from "./components/app-shell";
import AssistantChat from "./components/AssistantChat";
import LoginPage from "./pages/LoginPage";
import CustomDashboard from "./pages/CustomDashboard";
import BillingPage from "./pages/BillingPage";
import ProfilePage from "./pages/profile/ProfilePage";
import PatientsPage from "./pages/patient/PatientsPage";
import ClinicalChartPage from "./pages/patient/ClinicalChartPage";
import AppointmentsPage from "./pages/appointment/AppointmentsPage";
import AppointmentResponsePage from "./pages/appointment/AppointmentResponsePage";
import InboxPage from "./pages/inbox/InboxPage";
import ClinicInformationPage from "./pages/information/ClinicInformationPage";
import OnlineBookingPage from "./pages/booking/OnlineBookingPage";
import PatientLoginPage from "./pages/patient/PatientLoginPage";
import PatientPortalPage from "./pages/patient/PatientPortalPage";
import NotificationsPage from "./pages/notification/NotificationsPage";
import ReportsPage from "./pages/report/ReportsPage";
import HrAdminPage from "./pages/hradmin/HrAdminPage";
import UsersAndRolesPage from "./pages/users/UsersAndRolesPage";
import SchedulingOperationsPage from "./pages/appointment/SchedulingOperationsPage";
import CarePlanPage from "./pages/patient/CarePlanPage";
import ChairsidePage from "./pages/patient/ChairsidePage";
import BillingIntelligencePage from "./pages/BillingIntelligencePage";
import InboxOperationsPage from "./pages/inbox/InboxOperationsPage";
import AnalyticsPage from "./pages/report/AnalyticsPage";
import GovernancePage from "./pages/users/GovernancePage";

function LandingPage() {
    const { user } = useAuth();
    const { patient } = usePatientAuth();

    return (
        <div className="plum-glow relative isolate flex min-h-screen flex-col justify-between overflow-hidden bg-paper">
            <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-5">
                <Link to="/" className="flex items-center gap-3">
                    <span className="accent-gradient inline-flex size-11 items-center justify-center rounded-2xl text-sm font-extrabold text-white shadow-lg">
                        RB.
                    </span>
                    <span>
                        <span className="font-display block text-lg font-extrabold tracking-tight text-ink">
                            RiteBrite{" "}
                            <span className="font-semibold text-slate-600">Dental Studio</span>
                        </span>
                        <span className="block text-[11px] font-semibold tracking-[0.14em] text-accent uppercase">
                            Care done right. Smiles made bright.
                        </span>
                    </span>
                </Link>

                <Link
                    to={user ? "/dashboard" : "/login"}
                    className="accent-gradient focus-ring inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110"
                >
                    {user ? "Go to dashboard" : "Staff portal"} <span aria-hidden="true">→</span>
                </Link>
            </header>

            <main className="mx-auto max-w-4xl px-6 py-16 text-center">
                <div className="accent-gradient-soft inline-flex items-center gap-2 rounded-full border border-accent-bright/40 px-3.5 py-1.5 text-xs font-extrabold text-accent shadow-xs uppercase">
                    <span className="accent-gradient size-2 rounded-full" />
                    Practice operations, connected
                </div>

                <h1 className="font-display mt-6 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
                    Better coordinated care starts{" "}
                    <span className="accent-text">behind the scenes.</span>
                </h1>

                <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
                    One secure workspace for the people who keep every visit moving—from patient
                    records and specialist routing to scheduling and Health Card billing.
                </p>

                <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                    <Link
                        to="/login"
                        className="accent-gradient focus-ring inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110"
                    >
                        Sign in to the portal <span aria-hidden="true">↗</span>
                    </Link>
                    <Link
                        to="/booking"
                        className="focus-ring inline-flex items-center justify-center gap-2 rounded-xl border border-accent-bright/50 bg-white/80 px-6 py-3.5 text-sm font-extrabold text-accent transition hover:bg-accent-soft/70"
                    >
                        Book an appointment <span aria-hidden="true">→</span>
                    </Link>
                    <Link
                        to={patient ? "/patient/portal" : "/patient/login"}
                        className="focus-ring inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-ink transition hover:bg-accent-soft/60"
                    >
                        {patient ? "My records" : "Patient login"}
                    </Link>
                    {user && (
                        <Link
                            to="/dashboard"
                            className="focus-ring inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-ink transition hover:bg-accent-soft/60"
                        >
                            Resume session ({user.name})
                        </Link>
                    )}
                </div>
            </main>

            <footer className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-2 border-t border-slate-200 px-6 py-5 text-xs text-slate-500 sm:flex-row">
                <span>© {new Date().getFullYear()} RiteBrite Dental Studio.</span>
                <span>
                    Engineered by <strong className="text-slate-700">Elemental Tech Inc.</strong>
                </span>
            </footer>
        </div>
    );
}

function ProtectedRoute({ children, allowedRoles }) {
    const { user, loading, hasRole } = useAuth();
    const location = useLocation();

    if (loading) {
        return (
            <div className="plum-glow flex min-h-screen items-center justify-center bg-paper text-sm font-semibold text-slate-500">
                Verifying your session…
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace state={{ from: location }} />;
    }

    if (allowedRoles && !hasRole(...allowedRoles)) {
        return <Navigate to="/dashboard" replace />;
    }

    return children;
}

function PatientProtectedRoute({ children }) {
    const { patient, loading } = usePatientAuth();
    const location = useLocation();

    if (loading) {
        return (
            <div className="plum-glow flex min-h-screen items-center justify-center bg-paper text-sm font-semibold text-slate-500">
                Verifying your patient session…
            </div>
        );
    }

    if (!patient) {
        return <Navigate to="/patient/login" replace state={{ from: location }} />;
    }

    return children;
}

const STAFF_PATH_PREFIXES = [
    "/dashboard",
    "/patients",
    "/appointments",
    "/billing",
    "/notifications",
    "/users",
    "/hr-admin",
    "/reports",
    "/profile",
    "/clinic-information",
    "/inbox",
    "/patient/portal",
    "/scheduling",
    "/care-plan",
    "/chairside",
    "/billing-intelligence",
    "/inbox-operations",
    "/analytics",
    "/governance",
];

function PublicAssistant() {
    const { pathname } = useLocation();

    if (STAFF_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
        return null;
    }

    return <AssistantChat />;
}

function App() {
    return (
        <AuthProvider>
            <PatientAuthProvider>
                <BrowserRouter>
                    <Routes>
                        <Route path="/" element={<LandingPage />} />
                        <Route path="/login" element={<LoginPage />} />
                        <Route path="/booking" element={<OnlineBookingPage />} />
                        <Route path="/appointment/respond" element={<AppointmentResponsePage />} />
                        <Route path="/patient/login" element={<PatientLoginPage />} />
                        <Route
                            path="/patient/portal"
                            element={
                                <PatientProtectedRoute>
                                    <PatientPortalPage />
                                </PatientProtectedRoute>
                            }
                        />

                        <Route
                            element={
                                <ProtectedRoute>
                                    <AppShell />
                                </ProtectedRoute>
                            }
                        >
                            <Route path="/dashboard" element={<CustomDashboard />} />
                            <Route path="/profile" element={<ProfilePage />} />
                            <Route path="/patients" element={<PatientsPage />} />
                            <Route path="/patients/:regNumber/chart" element={<ClinicalChartPage />} />
                            <Route path="/clinic-information" element={<ClinicInformationPage />} />
                            <Route path="/appointments" element={<AppointmentsPage />} />
                            <Route path="/scheduling" element={<SchedulingOperationsPage />} />
                            <Route
                                path="/care-plan"
                                element={
                                    <ProtectedRoute allowedRoles={["admin_hr", "front_desk"]}>
                                        <CarePlanPage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route path="/chairside" element={<ChairsidePage />} />
                            <Route path="/inbox" element={<InboxPage />} />
                            <Route path="/inbox-operations" element={<InboxOperationsPage />} />

                            <Route
                                path="/billing-intelligence"
                                element={
                                    <ProtectedRoute allowedRoles={["admin_hr", "front_desk"]}>
                                        <BillingIntelligencePage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/billing"
                                element={
                                    <ProtectedRoute allowedRoles={["admin_hr", "front_desk"]}>
                                        <BillingPage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/notifications"
                                element={
                                    <ProtectedRoute allowedRoles={["admin_hr", "front_desk"]}>
                                        <NotificationsPage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/users"
                                element={
                                    <ProtectedRoute allowedRoles={["admin_hr"]}>
                                        <UsersAndRolesPage />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/hr-admin"
                                element={
                                    <ProtectedRoute allowedRoles={["admin_hr"]}>
                                        <HrAdminPage />
                                    </ProtectedRoute>
                                }
                            />

                            <Route path="/reports" element={<ReportsPage />} />
                            <Route path="/analytics" element={<AnalyticsPage />} />
                            <Route path="/governance" element={<GovernancePage />} />
                        </Route>

                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                    <PublicAssistant />
                </BrowserRouter>
            </PatientAuthProvider>
        </AuthProvider>
    );
}

ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>
);
