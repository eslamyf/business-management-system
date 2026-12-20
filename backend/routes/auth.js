const express = require("express");
const authController = require("../controllers/authController");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/logout", authController.logout);
router.post("/forgot-password", authController.forgotPassword);
router.post("/reset-password", authController.resetPassword);
router.get("/session", authController.getSession);
router.get("/me", authenticate, authController.getMe);
router.put("/profile", authenticate, authController.updateProfile);

module.exports = router;
