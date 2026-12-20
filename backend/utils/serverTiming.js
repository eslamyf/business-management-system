const { performance } = require("node:perf_hooks");

function createServerTimingMiddleware() {
  return function serverTimingMiddleware(req, res, next) {
    const reqStart = performance.now();
    const metrics = new Map();

    req.serverTiming = {
      record(name, durationMs, desc) {
        if (!name || !Number.isFinite(durationMs)) return;
        const existing = metrics.get(name);
        const totalDur = (existing ? existing.dur : 0) + Math.max(0, durationMs);
        metrics.set(name, {
          name,
          dur: totalDur,
          desc: desc || existing?.desc || "",
        });
      },
      async measure(name, fn, desc) {
        const start = performance.now();
        try {
          return await fn();
        } finally {
          this.record(name, performance.now() - start, desc);
        }
      },
    };

    const origWriteHead = res.writeHead;
    res.writeHead = function patchedWriteHead(...args) {
      if (!res.headersSent) {
        const parts = [];
        for (const entry of metrics.values()) {
          const descPart = entry.desc ? `;desc="${String(entry.desc).replace(/"/g, "'")}"` : "";
          parts.push(`${entry.name};dur=${entry.dur.toFixed(1)}${descPart}`);
        }
        const totalMs = Math.max(0, performance.now() - reqStart);
        parts.push(`total;dur=${totalMs.toFixed(1)};desc="Total Express"`);
        res.setHeader("Server-Timing", parts.join(", "));
      }
      return origWriteHead.apply(this, args);
    };

    next();
  };
}

function serializeDecimals(doc) {
  if (!doc || typeof doc !== "object") return doc;
  const out = { ...doc };
  if (out._id && !out.id) out.id = String(out._id);
  for (const [k, v] of Object.entries(out)) {
    if (v && typeof v === "object" && v._bsontype === "Decimal128") {
      out[k] = Number(v.toString());
    } else if (Array.isArray(v)) {
      out[k] = v.map((item) => (item && typeof item === "object" ? serializeDecimals(item) : item));
    }
  }
  return out;
}

module.exports = { createServerTimingMiddleware, serializeDecimals };
