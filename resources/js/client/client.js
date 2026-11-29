import axios from "axios";

const api = axios.create({
    baseURL: "/api/v1",
    withCredentials: true,
    withXSRFToken: true,
    headers: {
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
    },
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem("ritebrite_token");
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401 && !error.config.url.includes("/auth/")) {
            localStorage.removeItem("ritebrite_token");
            localStorage.removeItem("ritebrite_user");
            window.location.href = "/login";
        }
        return Promise.reject(error);
    }
);

export default api;
