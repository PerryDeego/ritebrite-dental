export function Label({ htmlFor, required = false, className = "", children }) {
    return (
        <label
            htmlFor={htmlFor}
            className={`block text-xs font-semibold text-slate-700 mb-1.5 ${className}`}
        >
            {children}
            {required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
    );
}

export function Input({ className = "", ...props }) {
    return (
        <input
            className={`w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 ${className}`}
            {...props}
        />
    );
}

export function Select({ className = "", children, ...props }) {
    return (
        <select
            className={`w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none ${className}`}
            {...props}
        >
            {children}
        </select>
    );
}
