import React from "react";

const VARIANTS = {
    default: "accent-gradient text-white hover:brightness-110 shadow-xs",
    teal: "accent-gradient text-white hover:brightness-110 shadow-xs",
    destructive: "bg-red-600 text-white hover:bg-red-700 shadow-xs",
    outline: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
    ghost: "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900",
};

const SIZES = {
    default: "h-10 px-4 py-2 text-sm",
    sm: "h-8 px-3 text-xs",
    lg: "h-11 px-6 text-sm",
    icon: "h-9 w-9 p-0",
};

export function Button({
    className = "",
    variant = "default",
    size = "default",
    type = "button",
    children,
    ...props
}) {
    return (
        <button
            type={type}
            className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50 cursor-pointer ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
            {...props}
        >
            {children}
        </button>
    );
}
