import axios from "axios";

const AUTH_STORAGE_KEY = "lms_auth_user";

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL,
    headers: {
        "Content-Type": "application/json"
    },
    timeout: 30000,
});

api.interceptors.request.use(
    (config) => {
        try {
            const raw = localStorage.getItem(AUTH_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed?.token) {
                    config.headers = config.headers || {};
                    config.headers.Authorization = `Bearer ${parsed.token}`;
                }
            }
        } catch {
            /* ignore storage errors */
        }
        return config;
    },
    (error) => Promise.reject(error)
);

api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (!error.response) {
            const message = `${error.message ?? ""}`.toLowerCase();
            const code = error.code ?? "";

            if (
                code === "ERR_BLOCKED_BY_CLIENT" ||
                code === "ERR_NETWORK" ||
                message.includes("network error") ||
                message.includes("blocked by client")
            ) {
                error.isBlockedOrNetwork = true;
            }
        } else if (error.response.status === 401) {
            const requestUrl = error.config?.url ?? "";
            const isAuthRequest =
                requestUrl.includes("/auth/login") ||
                requestUrl.includes("/auth/register") ||
                requestUrl.includes("/auth/logout");
            if (!isAuthRequest) {
                try {
                    localStorage.removeItem(AUTH_STORAGE_KEY);
                } catch {
                    /* ignore storage errors */
                }
                if (typeof window !== "undefined") {
                    window.dispatchEvent(new Event("lms-auth-expired"));
                }
            }
        }

        return Promise.reject(error);
    }
);

export default api;
