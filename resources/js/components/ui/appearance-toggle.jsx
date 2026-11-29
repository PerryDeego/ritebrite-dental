import { Monitor, Moon, Sun } from "lucide-react";
import { useAppearance } from "../../hooks/use-appearance";

export function AppearanceToggle({ className = "" }) {
    const { appearance, updateAppearance } = useAppearance();

    const tabs = [
        { value: "light", icon: Sun, label: "Light" },
        { value: "dark", icon: Moon, label: "Dark" },
        { value: "system", icon: Monitor, label: "System" },
    ];

    return (
        <div
            role="group"
            aria-label="Theme appearance"
            className={`inline-flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 ${className}`}
        >
            {tabs.map(({ value, icon: Icon, label }) => {
                const active = appearance === value;
                return (
                    <button
                        key={value}
                        type="button"
                        onClick={() => updateAppearance(value)}
                        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                            active
                                ? "bg-white dark:bg-slate-700 text-ink dark:text-white shadow-xs"
                                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        }`}
                    >
                        <Icon className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{label}</span>
                    </button>
                );
            })}
        </div>
    );
}
