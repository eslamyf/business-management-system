import { lazy } from "react";

const RELOAD_KEY = "mizan_chunk_reload_at";
const RELOAD_COOLDOWN_MS = 15000;

export function isChunkLoadError(error) {
  if (!error) return false;
  const message = String(error?.message || error || "");
  const name = String(error?.name || "");

  return (
    name === "ChunkLoadError" ||
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /Loading chunk \d+ failed/i.test(message) ||
    /Loading CSS chunk \d+ failed/i.test(message) ||
    /MIME type of "text\/html"/i.test(message)
  );
}

export function reloadOnceForNewBuild() {
  try {
    const lastReload = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    const now = Date.now();
    if (now - lastReload < RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(RELOAD_KEY, String(now));
  } catch {
    // Ignore storage access errors (private browsing, etc.)
  }

  window.location.reload();
  return true;
}

export function clearChunkReloadFlag() {
  try {
    sessionStorage.removeItem(RELOAD_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function lazyWithRetry(importer) {
  return lazy(async () => {
    try {
      const module = await importer();
      clearChunkReloadFlag();
      return module;
    } catch (error) {
      if (isChunkLoadError(error)) {
        const reloaded = reloadOnceForNewBuild();
        if (reloaded) {
          // Wait briefly while browser navigates/reloads so ErrorBoundary doesn't flash.
          return new Promise(() => {});
        }
      }
      throw error;
    }
  });
}
