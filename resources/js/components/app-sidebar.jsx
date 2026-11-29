import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import {
    BarChart3,
    BellRing,
    Building2,
    CalendarClock,
    CalendarPlus,
    CalendarRange,
    ClipboardCheck,
    CreditCard,
    Inbox,
    LayoutGrid,
    ListFilter,
    LogOut,
    Menu,
    Settings,
    ShieldCheck,
    Stethoscope,
    UserCircle,
    Users,
    Wallet,
    X,
} from "lucide-react";
import AppLogo from "./app-logo";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { useAuth } from "../context/AuthContext";

export function AppSidebar() {
    const { user, logout, hasRole, hasPermission } = useAuth();
    const [mobileOpen, setMobileOpen] = useState(false);

    const sections = [
        {
            heading: "Overview",
            items: [
                {
                    title: "Dashboard",
                    href: "/dashboard",
                    icon: LayoutGrid,
                    visible: true,
                },
            ],
        },
        {
            heading: "Clinical & Operations",
            items: [
                {
                    title: "Patients & Records",
                    href: "/patients",
                    icon: Users,
                    visible: hasPermission("patients"),
                },
                {
                    title: "Appointments",
                    href: "/appointments",
                    icon: CalendarClock,
                    visible: hasPermission("appointments"),
                },
                {
                    title: "Scheduling Ops",
                    href: "/scheduling",
                    icon: CalendarRange,
                    visible: hasPermission("appointments") || user?.is_clinical,
                },
                {
                    title: "Patient Care Plans",
                    href: "/care-plan",
                    icon: ClipboardCheck,
                    visible: hasRole("admin_hr", "front_desk"),
                },
                {
                    title: "Chairside",
                    href: "/chairside",
                    icon: Stethoscope,
                    visible: hasPermission("patients") || user?.is_clinical,
                },
                {
                    title: "Online Booking",
                    href: "/booking",
                    icon: CalendarPlus,
                    visible: true,
                },
                {
                    title: "Shared Inbox",
                    href: "/inbox",
                    icon: Inbox,
                    visible: true,
                },
                {
                    title: "Inbox Triage",
                    href: "/inbox-operations",
                    icon: ListFilter,
                    visible: hasPermission("inbox") || hasPermission("*"),
                },
                {
                    title: "Clinic Information",
                    href: "/clinic-information",
                    icon: Building2,
                    visible: true,
                },
                {
                    title: "POS Billing & Receipts",
                    href: "/billing",
                    icon: CreditCard,
                    visible: hasPermission("billing"),
                },
                {
                    title: "Billing Intelligence",
                    href: "/billing-intelligence",
                    icon: Wallet,
                    visible: hasPermission("billing"),
                },
                {
                    title: "6-Mo Recall & Alerts",
                    href: "/notifications",
                    icon: BellRing,
                    visible: hasPermission("notifications"),
                },
            ],
        },
        {
            heading: "Analytics & Admin",
            items: [
                {
                    title: "Financial & Clinical Reports",
                    href: "/reports",
                    icon: BarChart3,
                    visible: hasPermission("reports"),
                },
                {
                    title: "Advanced Analytics",
                    href: "/analytics",
                    icon: BarChart3,
                    visible: hasPermission("reports"),
                },
                {
                    title: "Users & Custom Roles",
                    href: "/users",
                    icon: ShieldCheck,
                    visible: hasRole("admin_hr"),
                },
                {
                    title: "Governance & Sessions",
                    href: "/governance",
                    icon: ShieldCheck,
                    visible: true,
                },
                {
                    title: "HR & System Config",
                    href: "/hr-admin",
                    icon: Settings,
                    visible: hasRole("admin_hr"),
                },
            ],
        },
    ];

    const handleLogout = async () => {
        await logout();
    };

    const initials = (user?.name || "U")
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();

    const sidebarContent = (
        <div className="flex h-full min-h-0 flex-col bg-ink text-white">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="shrink-0 p-5 border-b border-slate-700/80 flex items-center justify-between">
                    <AppLogo dark />
                    <button
                        type="button"
                        onClick={() => setMobileOpen(false)}
                        className="lg:hidden text-slate-300 hover:text-white"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="shrink-0 px-5 py-2.5 bg-slate-900/40 border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-accent-bright">
                    {user?.role_label}
                </div>

                <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3">
                    {sections.map((section) => {
                        const visibleItems = section.items.filter((i) => i.visible);
                        if (!visibleItems.length) return null;

                        return (
                            <div key={section.heading}>
                                <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                                    {section.heading}
                                </p>
                                <div className="space-y-1">
                                    {visibleItems.map(({ title, href, icon: Icon }) => (
                                        <NavLink
                                            key={href}
                                            to={href}
                                            onClick={() => setMobileOpen(false)}
                                            className={({ isActive }) =>
                                                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                                                    isActive
                                                        ? "accent-gradient text-white shadow-sm"
                                                        : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                                                }`
                                            }
                                        >
                                            <Icon className="h-4 w-4 shrink-0" />
                                            <span>{title}</span>
                                        </NavLink>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </nav>
            </div>

            <div className="shrink-0 space-y-2.5 border-t border-slate-700/80 p-4">
                <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-800 transition"
                >
                    <Avatar>
                        <AvatarImage src={user?.avatar_url} alt={user?.name} />
                        <AvatarFallback className="accent-gradient">{initials}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold truncate">{user?.name}</p>
                        <p className="text-xs text-accent-bright flex items-center gap-1">
                            <UserCircle className="h-3 w-3" /> Edit Profile &amp; Photo
                        </p>
                    </div>
                </Link>

                <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-2 bg-slate-800 hover:bg-red-600 text-xs font-semibold py-2.5 rounded-xl transition cursor-pointer"
                >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                </button>
            </div>
        </div>
    );

    return (
        <>
            {/* Mobile Top Header */}
            <div className="lg:hidden bg-ink text-white px-4 py-3 flex items-center justify-between print:hidden">
                <AppLogo dark />
                <button
                    type="button"
                    onClick={() => setMobileOpen(true)}
                    className="p-2 rounded-lg bg-slate-800 text-white"
                >
                    <Menu className="h-5 w-5" />
                </button>
            </div>

            {/* Mobile Drawer */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div
                        className="fixed inset-0 bg-slate-950/60"
                        onClick={() => setMobileOpen(false)}
                    />
                    <aside className="relative w-72 max-w-full z-10">{sidebarContent}</aside>
                </div>
            )}

            {/* Desktop Fixed Sidebar */}
            <aside className="hidden lg:block w-68 shrink-0 print:hidden">
                <div className="sticky top-0 h-screen min-h-0 overflow-hidden">{sidebarContent}</div>
            </aside>
        </>
    );
}
