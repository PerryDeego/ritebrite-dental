import { AlertCircle } from "lucide-react";

export function Alert({ variant = "default", className = "", children }) {
    const styles =
        variant === "destructive"
            ? "border-red-300 bg-red-50 text-red-900"
            : "border-slate-200 bg-slate-50 text-slate-800";

    return (
        <div
            role="alert"
            className={`relative w-full rounded-xl border p-4 text-sm flex items-start gap-3 ${styles} ${className}`}
        >
            {children}
        </div>
    );
}

export function AlertTitle({ children }) {
    return <h5 className="font-bold leading-none tracking-tight mb-1">{children}</h5>;
}

export function AlertDescription({ children }) {
    return <div className="text-xs opacity-90">{children}</div>;
}

export function AlertError({ errors = [], title }) {
    if (!errors.length) return null;

    return (
        <Alert variant="destructive">
            <AlertCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
            <div>
                <AlertTitle>{title || "Something went wrong."}</AlertTitle>
                <AlertDescription>
                    <ul className="list-inside list-disc space-y-0.5 mt-1">
                        {Array.from(new Set(errors)).map((err, i) => (
                            <li key={i}>{err}</li>
                        ))}
                    </ul>
                </AlertDescription>
            </div>
        </Alert>
    );
}
