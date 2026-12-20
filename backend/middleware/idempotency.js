/**
 * Lightweight Idempotency-Key middleware for financial write endpoints
 * (e.g., creating invoices, vouchers, or posting journals).
 * Prevents duplicate financial mutations on double-click or network retries.
 */
function createIdempotencyMiddleware({ ttlMs = 10 * 60 * 1000 } = {}) {
  const store = new Map();

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [k, entry] of store.entries()) {
      if (entry.expiresAt <= now) store.delete(k);
    }
  }, Math.min(ttlMs, 5 * 60 * 1000));
  timer.unref?.();

  return function idempotency(req, res, next) {
    const rawKey = req.headers["idempotency-key"];
    if (!rawKey || typeof rawKey !== "string") return next();

    const trimmed = rawKey.trim();
    if (trimmed.length < 8 || trimmed.length > 128) {
      return res.status(400).json({
        message: "قيمة Idempotency-Key غير صالحة.",
        code: "INVALID_IDEMPOTENCY_KEY",
      });
    }

    const scopeKey = `${req.user?._id || "anon"}:${req.method}:${req.originalUrl}:${trimmed}`;
    const existing = store.get(scopeKey);
    const now = Date.now();

    if (existing && existing.expiresAt > now) {
      if (existing.pending) {
        return res.status(409).json({
          message: "جاري تنفيذ هذا الطلب بالفعل، يرجى الانتظار.",
          code: "IDEMPOTENCY_CONFLICT",
        });
      }
      res.setHeader("X-Idempotent-Replay", "true");
      return res.status(existing.statusCode).json(existing.body);
    }

    store.set(scopeKey, { pending: true, expiresAt: now + ttlMs });

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 500) {
        store.set(scopeKey, {
          pending: false,
          statusCode: res.statusCode,
          body,
          expiresAt: Date.now() + ttlMs,
        });
      } else {
        store.delete(scopeKey);
      }
      return originalJson(body);
    };

    res.on("close", () => {
      const current = store.get(scopeKey);
      if (current?.pending) {
        store.delete(scopeKey);
      }
    });

    return next();
  };
}

module.exports = createIdempotencyMiddleware;
