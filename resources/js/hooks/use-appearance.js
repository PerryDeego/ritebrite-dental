import { useEffect, useState } from "react";

export function useAppearance() {
    const [appearance, setAppearance] = useState(() => {
        return localStorage.getItem("ritebrite_appearance") || "light";
    });

    useEffect(() => {
        const root = document.documentElement;
        const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

        const applyTheme = (mode) => {
            const isDark =
                mode === "dark" || (mode === "system" && mediaQuery.matches);
            root.classList.toggle("dark", isDark);
        };

        applyTheme(appearance);
        localStorage.setItem("ritebrite_appearance", appearance);

        const listener = () => {
            if (appearance === "system") applyTheme("system");
        };

        mediaQuery.addEventListener("change", listener);
        return () => mediaQuery.removeEventListener("change", listener);
    }, [appearance]);

    return { appearance, updateAppearance: setAppearance };
}
