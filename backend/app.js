const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");
const env = require("./config/env");
const { connectDB } = require("./config/db");
const createRateLimiter = require("./middleware/rateLimiter");
const requestLogger = require("./middleware/requestLogger");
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

function createApp() {
  const app = express();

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
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );

  app.use(requestLogger);
  app.use(
    createRateLimiter({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
    })
  );
  app.use(express.json({ limit: env.JSON_BODY_LIMIT }));

  // Ensure MongoDB connection is established on serverless cold starts
  app.use(async (req, res, next) => {
    try {
      await connectDB();
      return next();
    } catch (error) {
      return next(error);
    }
  });

  app.get("/", (req, res) => {
    res.send("NEXORA MERN Backend is running successfully!");
  });

  app.get("/health", (req, res) => {
    const dbState = mongoose.connection.readyState === 1 ? "connected" : "disconnected";
    res.status(dbState === "connected" ? 200 : 503).json({
      status: dbState === "connected" ? "ok" : "degraded",
      database: dbState,
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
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
  app.use("/api", systemRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
