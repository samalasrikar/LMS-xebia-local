import axios from "axios";

const AUTH_STORAGE_KEY = "lms_auth_user";

/**
 * Normalizes VITE_API_URL so bare origins (e.g. https://host.onrender.com) and
 * trailing slashes resolve consistently to the backend /api prefix.
 */
export function normalizeApiBaseUrl(rawUrl) {
    const cleaned =
        typeof rawUrl === "string"
            ? rawUrl.trim().replace(/^["']|["']$/g, "").trim().replace(/\/+$/, "")
            : "";
    if (!cleaned) {
        return "/api";
    }
    return /\/api$/i.test(cleaned) ? cleaned : `${cleaned}/api`;
}

export function getBackendOrigin(rawUrl = import.meta.env.VITE_API_URL) {
    const apiBase = normalizeApiBaseUrl(rawUrl);
    if (apiBase === "/api") {
        return "";
    }
    return apiBase.replace(/\/api$/i, "");
}

function isPublicAuthRequest(url) {
    const requestUrl = typeof url === "string" ? url : "";
    return requestUrl.includes("/auth/login") || requestUrl.includes("/auth/register");
}

const api = axios.create({
    baseURL: normalizeApiBaseUrl(import.meta.env.VITE_API_URL),
    headers: {
        "Content-Type": "application/json"
    },
    timeout: 30000,
});

api.interceptors.request.use(
    (config) => {
        if (isPublicAuthRequest(config.url)) {
            return config;
        }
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
                isPublicAuthRequest(requestUrl) ||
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
