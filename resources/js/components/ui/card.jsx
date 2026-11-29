export function Card({ className = "", children }) {
    return (
        <div className={`bg-white rounded-2xl border border-slate-200 shadow-xs ${className}`}>
            {children}
        </div>
    );
}

export function CardHeader({ className = "", children }) {
    return (
        <div className={`px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 ${className}`}>
            {children}
        </div>
    );
}

export function CardTitle({ className = "", children }) {
    return <h3 className={`text-base font-bold text-ink ${className}`}>{children}</h3>;
}

export function CardDescription({ className = "", children }) {
    return <p className={`text-xs text-slate-500 mt-0.5 ${className}`}>{children}</p>;
}

export function CardContent({ className = "", children }) {
    return <div className={`p-6 ${className}`}>{children}</div>;
}
