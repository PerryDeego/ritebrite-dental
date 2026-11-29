import { Link } from "react-router-dom";

export function AppLogoIcon({ className = "h-10 w-10" }) {
    return (
        <span
            className={`flex items-center justify-center rounded-2xl bg-ink text-sm font-extrabold tracking-tight text-white shadow-md ${className}`}
        >
            RB<span className="text-teal-300">.</span>
        </span>
    );
}

export default function AppLogo({ to = "/dashboard", dark = false }) {
    return (
        <Link to={to} className="flex items-center gap-3">
            <AppLogoIcon />
            <div className="text-left leading-tight">
                <span
                    className={`block text-base font-extrabold tracking-tight ${
                        dark ? "text-white" : "text-ink"
                    }`}
                >
                    Rite<span className="text-teal-400">Brite</span>{" "}
                    <span className={dark ? "font-medium text-slate-300" : "font-semibold text-slate-600"}>
                        Dental Studio
                    </span>
                </span>
                <span
                    className={`block text-[10px] font-medium tracking-wider uppercase ${
                        dark ? "text-slate-400" : "text-slate-500"
                    }`}
                >
                    Care done right.
                </span>
            </div>
        </Link>
    );
}
