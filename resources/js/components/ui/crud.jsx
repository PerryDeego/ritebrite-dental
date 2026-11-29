import { AlertTriangle, LoaderCircle, Search, X } from "lucide-react";

export function PageHeader({ eyebrow, title, description, actions }) {
    return (
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
                {eyebrow && (
                    <p className="text-xs font-extrabold tracking-[0.18em] text-accent uppercase">
                        {eyebrow}
                    </p>
                )}
                <h1 className="font-display mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                    {title}
                </h1>
                {description && (
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{description}</p>
                )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
    );
}

export function Panel({ title, description, actions, children, className = "" }) {
    return (
        <section
            className={`rounded-2xl border border-slate-200/80 bg-white/90 shadow-sm backdrop-blur ${className}`}
        >
            {(title || actions) && (
                <div className="flex flex-col gap-3 border-b border-slate-200/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        {title && (
                            <h2 className="font-display text-base font-extrabold text-ink">{title}</h2>
                        )}
                        {description && (
                            <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>
                        )}
                    </div>
                    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
                </div>
            )}
            <div className="p-5">{children}</div>
        </section>
    );
}

export function Button({
    variant = "primary",
    size = "md",
    className = "",
    type = "button",
    children,
    ...props
}) {
    const variants = {
        primary: "accent-gradient text-white hover:brightness-110 shadow-xs",
        secondary: "border border-slate-300 bg-white text-ink hover:bg-accent-soft/60",
        ghost: "text-slate-600 hover:bg-accent-soft/60 hover:text-accent",
        danger: "bg-red-600 text-white hover:bg-red-700",
    };
    const sizes = {
        sm: "px-3 py-1.5 text-xs",
        md: "px-4 py-2.5 text-sm",
        icon: "size-9 p-0",
    };

    return (
        <button
            type={type}
            className={`inline-flex items-center justify-center gap-2 rounded-lg font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
            {...props}
        >
            {children}
        </button>
    );
}

export function SearchInput({ value, onChange, placeholder = "Search…", className = "" }) {
    return (
        <label className={`relative block ${className}`}>
            <span className="sr-only">{placeholder}</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input
                type="search"
                value={value ?? ""}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-ink placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/15 focus:outline-none"
            />
        </label>
    );
}

export function Field({ label, hint, children, className = "" }) {
    return (
        <label className={`block ${className}`}>
            <span className="mb-1.5 block text-xs font-bold text-slate-700">{label}</span>
            {children}
            {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
        </label>
    );
}

export const inputClass =
    "focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-ink placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/15 focus:outline-none disabled:bg-slate-100";

export function FormGrid({ children, className = "" }) {
    return <div className={`grid gap-4 sm:grid-cols-2 ${className}`}>{children}</div>;
}

export function Modal({ open, onClose, title, description, children, footer, size = "md" }) {
    if (!open) return null;

    const widths = {
        sm: "max-w-md",
        md: "max-w-xl",
        lg: "max-w-3xl",
        xl: "max-w-5xl",
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-ink/60 backdrop-blur-sm" onClick={onClose} />
            <div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className={`relative z-10 max-h-[92vh] w-full ${widths[size]} overflow-hidden rounded-2xl bg-white shadow-2xl`}
            >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
                    <div>
                        <h2 className="font-display text-lg font-extrabold text-ink">{title}</h2>
                        {description && (
                            <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="focus-ring rounded-lg p-1.5 text-slate-500 hover:bg-accent-soft/60 hover:text-accent"
                        aria-label="Close dialog"
                    >
                        <X className="size-5" />
                    </button>
                </div>

                <div className="max-h-[65vh] overflow-y-auto px-5 py-5">{children}</div>

                {footer && (
                    <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-paper/60 px-5 py-4">
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}

export function EmptyState({ title, description, action }) {
    return (
        <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <div className="accent-gradient-soft mb-4 flex size-12 items-center justify-center rounded-2xl text-accent">
                <AlertTriangle className="size-5" />
            </div>
            <p className="font-display font-extrabold text-ink">{title}</p>
            {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
            {action && <div className="mt-5">{action}</div>}
        </div>
    );
}

export function LoadingState({ label = "Loading records…" }) {
    return (
        <div className="flex items-center justify-center gap-2 px-4 py-14 text-sm font-semibold text-slate-500">
            <LoaderCircle className="size-4 animate-spin text-accent" />
            {label}
        </div>
    );
}

export function ErrorBanner({ message, onRetry }) {
    if (!message) return null;

    return (
        <div className="mb-4 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between">
            <span>{message}</span>
            {onRetry && (
                <Button variant="secondary" size="sm" onClick={onRetry}>
                    Retry
                </Button>
            )}
        </div>
    );
}

export function StatusPill({ children, tone = "accent" }) {
    const tones = {
        accent: "accent-gradient text-white",
        soft: "accent-gradient-soft text-accent border border-accent-bright/40",
        success: "bg-emerald-50 text-emerald-700 border border-emerald-200",
        warning: "bg-amber-50 text-amber-700 border border-amber-200",
        danger: "bg-red-50 text-red-700 border border-red-200",
        neutral: "bg-slate-100 text-slate-600 border border-slate-200",
    };

    return (
        <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tones[tone]}`}
        >
            {children}
        </span>
    );
}

export function Table({ headers, children, dense = false }) {
    return (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className={`w-full min-w-[640px] text-left text-sm ${dense ? "text-xs" : ""}`}>
                <thead className="bg-accent-soft/50 text-[11px] font-extrabold tracking-wide text-ink uppercase">
                    <tr>
                        {headers.map((header) => (
                            <th key={header} className="px-4 py-3 whitespace-nowrap">
                                {header}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">{children}</tbody>
            </table>
        </div>
    );
}

export function Pagination({ meta, onPage }) {
    if (!meta || meta.last_page <= 1) return null;

    return (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>
                Page {meta.current_page} of {meta.last_page} · {meta.total} records
            </span>
            <div className="flex gap-2">
                <Button
                    variant="secondary"
                    size="sm"
                    disabled={meta.current_page <= 1}
                    onClick={() => onPage(meta.current_page - 1)}
                >
                    Previous
                </Button>
                <Button
                    variant="secondary"
                    size="sm"
                    disabled={meta.current_page >= meta.last_page}
                    onClick={() => onPage(meta.current_page + 1)}
                >
                    Next
                </Button>
            </div>
        </div>
    );
}
