const BADGE_VARIANTS = {
    default: "bg-slate-100 text-slate-700 border-slate-200",
    teal: "accent-gradient-soft text-accent border-accent-bright/40",
    navy: "accent-gradient text-white border-transparent",
    success: "bg-accent-soft text-accent border-accent-bright/40",
    warning: "accent-gradient-soft text-accent-rose-dark border-accent-rose/40",
    danger: "bg-red-50 text-red-700 border-red-200",
};

export function Badge({ variant = "default", className = "", children }) {
    return (
        <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${BADGE_VARIANTS[variant]} ${className}`}
        >
            {children}
        </span>
    );
}
