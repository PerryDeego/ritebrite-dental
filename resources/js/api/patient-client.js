import axios from "axios";

export const PATIENT_TOKEN_KEY = "ritebrite_patient_token";
export const PATIENT_USER_KEY = "ritebrite_patient_user";

const api = axios.create({
    baseURL: "/api/v1",
    withCredentials: false,
    headers: {
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
    },
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem(PATIENT_TOKEN_KEY);
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        const url = error.config?.url ?? "";
        const hadToken = Boolean(localStorage.getItem(PATIENT_TOKEN_KEY));
        const isCredentialEndpoint = url.includes("/patient/login") || url.includes("/patient/activate");

        if (error.response?.status === 401 && hadToken && !isCredentialEndpoint) {
            localStorage.removeItem(PATIENT_TOKEN_KEY);
            localStorage.removeItem(PATIENT_USER_KEY);
            window.location.replace("/patient/login");
        }

        return Promise.reject(error);
    }
);

export default api;
