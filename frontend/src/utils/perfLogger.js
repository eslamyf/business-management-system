const IS_DEV = Boolean(import.meta.env.DEV);

const TRACKED_PATTERNS = [
  "/auth/session",
  "/auth/me",
  "/bootstrap",
  "/customer-portal/overview",
  "/erp/dashboard-kpis",
  "/erp-sales/documents",
  "/accounting/accounts",
  "/accounting/journals",
  "/accounting/trial-balance",
  "/accounting/fiscal-years",
  "/org/bootstrap",
  "/org/audit-logs",
];

export function isTrackedPerfUrl(url = "") {
  return TRACKED_PATTERNS.some((p) => url.includes(p));
}

export function logApiTiming(url, durationMs, serverTiming = "", cached = false) {
  if (!IS_DEV) return;
  const tag = cached ? "CACHE HIT" : `${durationMs.toFixed(1)}ms`;
  const stPart = serverTiming ? ` | Server-Timing: ${serverTiming}` : "";
  console.info(`[PERF API] ${url} -> ${tag}${stPart}`);
}

export function logFirstRenderAfterData(label, dataReadyAt) {
  if (!IS_DEV || !Number.isFinite(dataReadyAt)) return;
  requestAnimationFrame(() => {
    const paintMs = Math.max(0, performance.now() - dataReadyAt);
    console.info(`[PERF RENDER] ${label} first render after data -> ${paintMs.toFixed(1)}ms`);
  });
}
