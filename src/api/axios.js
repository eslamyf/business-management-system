import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

// Wipe any legacy token from browser storage so zero credentials exist in localStorage/sessionStorage
try {
  localStorage.removeItem("nexora-token");
  sessionStorage.removeItem("nexora-token");
} catch {
  // Ignore storage cleanup errors
}

const API = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

API.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const isAuthEndpoint =
      error.config?.url?.includes("/auth/login") ||
      error.config?.url?.includes("/auth/register") ||
      error.config?.url?.includes("/auth/me");

    if (status === 401 && !isAuthEndpoint) {
      window.dispatchEvent(new Event("nexora:unauthorized"));
    }

    const message =
      error.response?.data?.message ||
      error.message ||
      "Unexpected network error";

    return Promise.reject(
      Object.assign(new Error(message), {
        status,
        code: error.response?.data?.code,
        data: error.response?.data,
        originalError: error,
      })
    );
  }
);

export default API;
