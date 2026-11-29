import axios from "axios";

const api = axios.create({
    baseURL: "/api/v1",
    withCredentials: false,
    headers: {
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
    },
});

export default api;
