const express = require("express");
const authController = require("../controllers/authController");
const { authenticate } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const createRateLimiter = require("../middleware/rateLimiter");
const {
  loginSchema,
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} = require("../validators/authSchemas");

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

const blockPublicSignup = (req, res, next) => {
  if (process.env.ALLOW_PUBLIC_SIGNUP === "true") {
    return next();
  }
  return res.status(403).json({
    message: "التسجيل الذاتي مغلق حالياً. تُنشأ الحسابات عبر إدارة النظام فقط.",
    code: "PUBLIC_SIGNUP_DISABLED",
  });
};

router.post("/register", blockPublicSignup, authLimiter, validate(registerSchema), authController.register);
router.post("/login", authLimiter, validate(loginSchema), authController.login);
router.post("/logout", authController.logout);
router.post("/forgot-password", otpLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
router.post("/reset-password", authLimiter, validate(resetPasswordSchema), authController.resetPassword);
router.get("/session", authController.getSession);
router.get("/me", authenticate, authController.getMe);
router.put("/profile", authenticate, authController.updateProfile);

module.exports = router;
