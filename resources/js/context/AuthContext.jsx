import { createContext, useContext, useEffect, useState } from "react";
import api from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(() => {
        const saved = localStorage.getItem("ritebrite_user");
        return saved ? JSON.parse(saved) : null;
    });
    const [loading, setLoading] = useState(true);

    // Hydrate user automatically from active Laravel session cookie or Bearer token
    useEffect(() => {
        api.get("/auth/me")
            .then(({ data }) => {
                localStorage.setItem("ritebrite_user", JSON.stringify(data));
                setUser(data);
            })
            .catch(() => {
                localStorage.removeItem("ritebrite_token");
                localStorage.removeItem("ritebrite_user");
                setUser(null);
            })
            .finally(() => setLoading(false));
    }, []);

    const login = async (username, password) => {
        const { data } = await api.post("/auth/login", { username, password });
        if (data.token) {
            localStorage.setItem("ritebrite_token", data.token);
        }
        localStorage.setItem("ritebrite_user", JSON.stringify(data.user));
        setUser(data.user);
        return data.user;
    };

    const updateUserSession = (updatedUser) => {
        localStorage.setItem("ritebrite_user", JSON.stringify(updatedUser));
        setUser(updatedUser);
    };

    const logout = async () => {
        try {
            await api.post("/auth/logout");
        } catch {
            // Local sign-out must still complete if token revocation fails.
        } finally {
            localStorage.removeItem("ritebrite_token");
            localStorage.removeItem("ritebrite_user");
            setUser(null);
            window.location.replace("/login");
        }
    };

    const hasRole = (...roles) => Boolean(user && roles.includes(user.role));

    const hasPermission = (permission) => {
        if (!user) return false;
        if (user.role === "admin_hr") return true;
        const perms = user.permissions || [];
        return perms.includes("*") || perms.includes(permission);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                login,
                logout,
                hasRole,
                hasPermission,
                updateUserSession,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
