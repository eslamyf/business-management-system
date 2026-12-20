const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");
const env = require("./config/env");
const { connectDB } = require("./config/db");
const createRateLimiter = require("./middleware/rateLimiter");
const createIdempotencyMiddleware = require("./middleware/idempotency");
const requestLogger = require("./middleware/requestLogger");
const { createServerTimingMiddleware } = require("./utils/serverTiming");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

const authRoutes = require("./routes/auth");
const customersRoutes = require("./routes/customers");
const productsRoutes = require("./routes/products");
const salesRoutes = require("./routes/sales");
const purchasesRoutes = require("./routes/purchases");
const returnsRoutes = require("./routes/returns");
const stockMovementsRoutes = require("./routes/stockMovements");
const expensesRoutes = require("./routes/expenses");
const systemRoutes = require("./routes/system");
const orgRoutes = require("./routes/org");
const accountingRoutes = require("./routes/accounting");
const treasuryRoutes = require("./routes/treasury");
const salesErpRoutes = require("./routes/salesErp");
const taxEtaRoutes = require("./routes/taxEta");
const purchasingRoutes = require("./routes/purchasing");
const reportsRoutes = require("./routes/reports");
const hrRoutes = require("./routes/hr");
const assetsProjectsRoutes = require("./routes/assetsProjects");
const erpExtrasRoutes = require("./routes/erpExtras");
const customerPortalRoutes = require("./routes/customerPortal");

function hasUnsafeMongoKeys(value) {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeMongoKeys(item));
  }
  for (const key of Object.keys(value)) {
    if (key.startsWith("$") || key.includes(".")) return true;
    if (hasUnsafeMongoKeys(value[key])) return true;
  }
  return false;
}

function rejectNoSqlInjection(req, res, next) {
  if (
    hasUnsafeMongoKeys(req.body) ||
    hasUnsafeMongoKeys(req.query) ||
    hasUnsafeMongoKeys(req.params)
  ) {
    return res.status(400).json({
      message: "تم رفض الطلب لاحتوائه على مفاتيح غير صالحة.",
      code: "INVALID_INPUT_KEYS",
    });
  }
  return next();
}

function csrfOriginCheck(req, res, next) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return next();
  }
  const hasCookie = typeof req.headers.cookie === "string" && req.headers.cookie.includes("nexora_session=");
  if (!hasCookie) return next();

  const origin = req.headers.origin;
  if (!origin) {
    const referer = req.headers.referer;
    if (!referer) return next();
    try {
      const refOrigin = new URL(referer).origin;
      if (!env.CORS_ORIGINS.includes(refOrigin) && !refOrigin.endsWith(`://${req.headers.host}`)) {
        return res.status(403).json({
          message: "تم رفض الطلب لعدم تطابق مصدر الطلب (CSRF).",
          code: "CSRF_ORIGIN_MISMATCH",
        });
      }
    } catch {
      return res.status(403).json({
        message: "مصدر الطلب غير صالح.",
        code: "CSRF_ORIGIN_INVALID",
      });
    }
    return next();
  }

  const sameHost = (() => {
    try {
      return new URL(origin).host === req.headers.host;
    } catch {
      return false;
    }
  })();

  if (!sameHost && !env.CORS_ORIGINS.includes(origin)) {
    return res.status(403).json({
      message: "تم رفض الطلب لعدم تطابق مصدر الطلب (CSRF).",
      code: "CSRF_ORIGIN_MISMATCH",
    });
  }
  return next();
}

function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.CORS_ORIGINS.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Company-Id", "X-Branch-Id"],
      exposedHeaders: ["Server-Timing"],
      credentials: true,
    })
  );

  app.use(createServerTimingMiddleware());
  app.use(requestLogger);
  app.use(
    createRateLimiter({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
    })
  );
  app.use(express.json({ limit: env.JSON_BODY_LIMIT }));
  app.use(rejectNoSqlInjection);
  app.use(csrfOriginCheck);
  app.use(createIdempotencyMiddleware());

  app.get("/", (req, res) => {
    res.send("Mizan MERN Backend is running successfully!");
  });

  app.get("/health", async (req, res) => {
    try {
      await connectDB();
    } catch {
      // Handled below via readyState
    }
    const dbState = mongoose.connection.readyState === 1 ? "connected" : "disconnected";
    const missingEnv = [];
    if (env.NODE_ENV === "production" && !env.HAS_MONGODB_URI) missingEnv.push("MONGODB_URI");
    if (env.NODE_ENV === "production" && !env.HAS_JWT_SECRET) missingEnv.push("JWT_SECRET");

    if (missingEnv.length > 0) {
      console.error("[health] Missing required production env vars:", missingEnv.join(", "));
    }

    res.status(dbState === "connected" ? 200 : 503).json({
      status: dbState === "connected" && missingEnv.length === 0 ? "ok" : "degraded",
      database: dbState,
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Ensure MongoDB connection is established on serverless cold starts for API routes
  app.use("/api", async (req, res, next) => {
    try {
      await connectDB();
      return next();
    } catch (error) {
      return next(error);
    }
  });

  // API Routes
  app.use("/api/auth", authRoutes);
  app.use("/api/customers", customersRoutes);
  app.use("/api/products", productsRoutes);
  app.use("/api/sales", salesRoutes);
  app.use("/api/purchases", purchasesRoutes);
  app.use("/api/returns", returnsRoutes);
  app.use("/api/stock-movements", stockMovementsRoutes);
  app.use("/api/expenses", expensesRoutes);
  app.use("/api/org", orgRoutes);
  app.use("/api/accounting", accountingRoutes);
  app.use("/api/treasury", treasuryRoutes);
  app.use("/api/erp-sales", salesErpRoutes);
  app.use("/api/tax-eta", taxEtaRoutes);
  app.use("/api/purchasing", purchasingRoutes);
  app.use("/api/reports", reportsRoutes);
  app.use("/api/hr", hrRoutes);
  app.use("/api/assets-projects", assetsProjectsRoutes);
  app.use("/api/erp", erpExtrasRoutes);
  app.use("/api/customer-portal", customerPortalRoutes);
  app.use("/api", systemRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
