const express = require("express");
const authController = require("../controllers/authController");
const { authenticate } = require("../middleware/auth");
const createRateLimiter = require("../middleware/rateLimiter");

const router = express.Router();

const emailOrIpKey = (req) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  return email ? `${ip}:${email}` : ip;
};

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  prefix: "auth",
  keyGenerator: emailOrIpKey,
  message: "محاولات دخول كثيرة جداً، يرجى الانتظار 15 دقيقة والمحاولة مرة أخرى.",
});

const otpLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 3,
  prefix: "otp",
  keyGenerator: (req) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    return email || req.ip || "unknown";
  },
  message: "تم تجاوز الحد المسموح لطلب رمز الاستعادة، يرجى المحاولة بعد ساعة.",
});

router.post("/register", authLimiter, authController.register);
router.post("/login", authLimiter, authController.login);
router.post("/logout", authController.logout);
router.post("/forgot-password", otpLimiter, authController.forgotPassword);
router.post("/reset-password", authLimiter, authController.resetPassword);
router.get("/session", authController.getSession);
router.get("/me", authenticate, authController.getMe);
router.put("/profile", authenticate, authController.updateProfile);

module.exports = router;
