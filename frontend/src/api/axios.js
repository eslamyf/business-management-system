import axios from "axios";
import { isTrackedPerfUrl, logApiTiming } from "../utils/perfLogger";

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

// Pure in-memory GET deduplication & short-TTL cache (zero browser storage used)
const GET_CACHE_TTL_MS = 120_000;
const getResponseCache = new Map();
const inflightGetRequests = new Map();
let cacheScope = { userId: "anon", companyId: "default" };

const NO_CACHE_PATHS = [
  "/auth/session",
  "/auth/me",
  "/auth/login",
  "/auth/register",
  "/auth/logout",
  "/treasury/accounts",
  "/treasury/checks",
  "/accounting/integrity-check",
];

export function setApiCacheScope({ userId, companyId } = {}) {
  const nextScope = {
    userId: userId ? String(userId) : "anon",
    companyId: companyId ? String(companyId) : "default",
  };
  if (nextScope.userId !== cacheScope.userId || nextScope.companyId !== cacheScope.companyId) {
    clearApiCache();
    cacheScope = nextScope;
  }
}

export function clearApiCache() {
  getResponseCache.clear();
  inflightGetRequests.clear();
}

function shouldCacheGet(url = "", config = {}) {
  if (config.skipCache) return false;
  if (config.responseType && config.responseType !== "json") return false;
  return !NO_CACHE_PATHS.some((path) => url.includes(path));
}

function buildCacheKey(url = "", config = {}) {
  const companyHeader = config.headers?.["X-Company-Id"] || config.headers?.["x-company-id"] || "";
  const prefix = `${cacheScope.userId}:${companyHeader || cacheScope.companyId}:`;
  const params = config.params;
  if (!params) return `${prefix}${url}`;
  const keys = Object.keys(params).sort();
  if (!keys.length) return `${prefix}${url}`;
  const qs = keys
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== "")
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(params[k]))}`)
    .join("&");
  return qs ? `${prefix}${url}${url.includes("?") ? "&" : "?"}${qs}` : `${prefix}${url}`;
}

const rawGet = API.get.bind(API);

API.get = function cachedGet(url, config = {}) {
  const key = buildCacheKey(url, config);
  const canCache = shouldCacheGet(url, config);
  const now = Date.now();
  const tracked = isTrackedPerfUrl(url);

  if (canCache) {
    const cached = getResponseCache.get(key);
    if (cached && now - cached.timestamp < GET_CACHE_TTL_MS) {
      if (tracked) logApiTiming(url, 0, "", true);
      return Promise.resolve(cached.response);
    }
  }

  // Deduplicate concurrent identical GET requests (even for uncached endpoints like auth/session)
  if (inflightGetRequests.has(key)) {
    return inflightGetRequests.get(key);
  }

  const startedAt = performance.now();
  const requestPromise = rawGet(url, config)
    .then((response) => {
      if (tracked) {
        const st = response.headers?.["server-timing"] || response.headers?.get?.("server-timing") || "";
        logApiTiming(url, performance.now() - startedAt, st, false);
      }
      if (canCache) {
        getResponseCache.set(key, { response, timestamp: Date.now() });
        // Bound cache size cleanly
        if (getResponseCache.size > 100) {
          const oldestKey = getResponseCache.keys().next().value;
          if (oldestKey) getResponseCache.delete(oldestKey);
        }
      }
      return response;
    })
    .finally(() => {
      inflightGetRequests.delete(key);
    });

  inflightGetRequests.set(key, requestPromise);
  return requestPromise;
};

API.interceptors.response.use(
  (response) => {
    const method = (response.config?.method || "get").toLowerCase();
    if (method !== "get" && method !== "head" && method !== "options") {
      clearApiCache();
    }
    return response;
  },
  (error) => {
    const status = error.response?.status;
    const isAuthEndpoint =
      error.config?.url?.includes("/auth/login") ||
      error.config?.url?.includes("/auth/register") ||
      error.config?.url?.includes("/auth/me");

    if (status === 401 && !isAuthEndpoint) {
      clearApiCache();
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
