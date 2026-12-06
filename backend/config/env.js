const path = require("path");

try {
  require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
} catch {
  // dotenv is optional when environment variables are injected externally
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseCorsOrigins(raw) {
  if (!raw) return ["http://localhost:5173"];
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const NODE_ENV = process.env.NODE_ENV || "development";
const JWT_SECRET =
  process.env.JWT_SECRET ||
  (NODE_ENV === "production"
    ? ""
    : "nexora-dev-jwt-secret-key-change-in-production-2026");

if (NODE_ENV === "production" && (!JWT_SECRET || JWT_SECRET.length < 32)) {
  throw new Error("JWT_SECRET must be set and at least 32 characters in production.");
}

const env = Object.freeze({
  NODE_ENV,
  PORT: parsePositiveInt(process.env.PORT, 5000),
  MONGODB_URI: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/nexora",
  JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d",
  CORS_ORIGINS: parseCorsOrigins(process.env.CORS_ORIGIN),
  JSON_BODY_LIMIT: process.env.JSON_BODY_LIMIT || "100kb",
  RATE_LIMIT_WINDOW_MS: parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 60_000),
  RATE_LIMIT_MAX: parsePositiveInt(process.env.RATE_LIMIT_MAX, 300),
});

module.exports = env;
