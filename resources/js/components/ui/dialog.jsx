import { useEffect } from "react";
import { X } from "lucide-react";

export function Dialog({ open, onClose, title, subtitle, maxWidth = "max-w-2xl", children }) {
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [open, onClose]);

    if (!open) return null;

    return (
        <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn"
        >
            <div className="fixed inset-0" onClick={onClose} />
            <div
                className={`relative z-10 w-full ${maxWidth} rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden`}
            >
                <div className="bg-ink px-6 py-4 text-white flex items-center justify-between gap-4">
                    <div>
                        <h2 className="text-base font-bold leading-snug">{title}</h2>
                        {subtitle && <p className="text-xs text-teal-300 mt-0.5">{subtitle}</p>}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close modal"
                        className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="max-h-[82vh] overflow-y-auto p-6">{children}</div>
            </div>
        </div>
    );
}
