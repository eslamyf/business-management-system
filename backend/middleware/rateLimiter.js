/**
 * Lightweight rate limiter middleware with:
 * - Custom `keyGenerator` (e.g., IP + email for auth routes)
 * - Standard `Retry-After` and `X-RateLimit-*` headers
 * - Arabic-friendly default 429 error message
 * - Optional distributed Upstash Redis REST backend when configured
 *   (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`); falls back to in-memory Map.
 */
async function incrementUpstash(key, windowMs) {
  const url = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const ttlSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  const res = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([
      ["INCR", `rl:${key}`],
      ["EXPIRE", `rl:${key}`, String(ttlSeconds), "NX"],
      ["TTL", `rl:${key}`],
    ]),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const count = Number(data?.[0]?.result);
  const ttl = Number(data?.[2]?.result);
  if (!Number.isFinite(count)) return null;
  return {
    count,
    resetAt: Date.now() + Math.max(1, Number.isFinite(ttl) && ttl > 0 ? ttl : ttlSeconds) * 1000,
  };
}

function createRateLimiter({
  windowMs = 60_000,
  max = 100,
  prefix = "global",
  keyGenerator = null,
  message = "تم تجاوز الحد المسموح من الطلبات، يرجى المحاولة لاحقاً.",
} = {}) {
  const hits = new Map();

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }, windowMs);

  cleanupTimer.unref?.();

  return async function rateLimiter(req, res, next) {
    const rawKey = keyGenerator
      ? keyGenerator(req)
      : req.ip || req.socket?.remoteAddress || "unknown";
    const key = `${prefix}:${rawKey}`;
    const now = Date.now();

    let entry = null;
    if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
      try {
        entry = await incrementUpstash(key, windowMs);
      } catch {
        entry = null; // Fallback cleanly to local memory
      }
    }

    if (!entry) {
      entry = hits.get(key);
      if (!entry || entry.resetAt <= now) {
        entry = { count: 0, resetAt: now + windowMs };
        hits.set(key, entry);
      }
      entry.count += 1;
    }

    const remaining = Math.max(0, max - entry.count);
    const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        message,
        code: "RATE_LIMITED",
        retryAfter: retryAfterSec,
      });
    }

    return next();
  };
}

module.exports = createRateLimiter;
