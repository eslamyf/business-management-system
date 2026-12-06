import axios from "axios";

export const TOKEN_STORAGE_KEY = "nexora-token";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const API = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

API.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Ignore storage read errors
  }
  return config;
});

API.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const isAuthEndpoint =
      error.config?.url?.includes("/auth/login") ||
      error.config?.url?.includes("/auth/register");

    if (status === 401 && !isAuthEndpoint) {
      try {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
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
