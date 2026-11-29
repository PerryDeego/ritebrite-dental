import { Outlet, useLocation } from "react-router-dom";
import { AppSidebar } from "./app-sidebar";
import { Breadcrumbs } from "./ui/breadcrumb";

const ROUTE_TITLES = {
    "/dashboard": "Dashboard",
    "/patients": "Patients & Clinical Records",
    "/clinic-information": "Clinic Information & Fee Schedule",
    "/appointments": "Appointments & Reminders",
    "/billing": "POS Billing & Receipts",
    "/notifications": "6-Month Recall & Alerts",
    "/reports": "Financial & Clinical Reports",
    "/hr-admin": "HR & System Configuration",
    "/users": "Users & Custom Roles",
    "/profile": "My Profile & Account Security",
};

export default function AppShell() {
    const { pathname } = useLocation();
    const isClinicalChart = pathname.startsWith("/patients/") && pathname.endsWith("/chart");
    const currentTitle = isClinicalChart
        ? "32-Tooth Clinical Chart"
        : ROUTE_TITLES[pathname] || "Workspace";

    return (
        <div className="plum-glow min-h-screen flex flex-col bg-paper lg:flex-row">
            <AppSidebar />

            <div className="flex-1 flex flex-col min-w-0">
                <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between print:hidden">
                    <Breadcrumbs
                        items={[
                            { title: "RiteBrite Studio", href: "/dashboard" },
                            { title: currentTitle },
                        ]}
                    />
                    <span className="text-[11px] font-medium text-slate-400 hidden sm:inline">
                        Elemental Tech Inc. • Clinical Cloud
                    </span>
                </header>

                <main className="flex-1 p-5 sm:p-6 lg:p-8 overflow-y-auto">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}
