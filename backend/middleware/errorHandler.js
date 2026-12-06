const AppError = require("../errors/AppError");
const env = require("../config/env");

function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, "NOT_FOUND"));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Invalid JSON payload" });
  }

  if (err && err.type === "entity.too.large") {
    return res.status(413).json({ message: "Request payload is too large" });
  }

  // Mongoose invalid ObjectId
  if (err && err.name === "CastError") {
    return res.status(400).json({ message: `Invalid ${err.path || "identifier"}` });
  }

  // Mongoose duplicate key error
  if (err && err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || "field";
    return res.status(409).json({
      message: `A record with this ${field} already exists`,
    });
  }

  // Mongoose validation error
  if (err && err.name === "ValidationError") {
    const firstMessage =
      Object.values(err.errors || {})[0]?.message || "Validation failed";
    return res.status(400).json({ message: firstMessage });
  }

  if (err instanceof AppError) {
    const payload = { message: err.message, code: err.code };
    if (err.details) payload.details = err.details;
    return res.status(err.statusCode).json(payload);
  }

  if (env.NODE_ENV !== "test") {
    console.error("Unhandled backend error:", err);
  }

  const response = { message: "Internal server error" };
  if (env.NODE_ENV === "development" && err?.message) {
    response.debug = err.message;
  }

  return res.status(500).json(response);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
