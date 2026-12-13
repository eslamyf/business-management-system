const User = require("../models/User");
const PasswordReset = require("../models/PasswordReset");
const AppError = require("../errors/AppError");
const { signToken, setAuthCookie, clearAuthCookie } = require("../middleware/auth");
const crypto = require("crypto");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body || {};

    const trimmedName = typeof name === "string" ? name.trim() : "";
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

    if (!trimmedName || !normalizedEmail || typeof password !== "string") {
      throw new AppError("Name, email, and password are required", 400, "VALIDATION_ERROR");
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      throw new AppError("Please provide a valid email address", 400, "VALIDATION_ERROR");
    }

    if (password.length < 6) {
      throw new AppError("Password must be at least 6 characters", 400, "VALIDATION_ERROR");
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new AppError("An account with this email already exists", 409, "USER_EXISTS");
    }

    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password,
      role: "staff",
    });

    const token = signToken(user);
    setAuthCookie(res, token);

    return res.status(201).json({
      message: "Account created successfully",
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password, rememberMe } = req.body || {};
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

    if (!normalizedEmail || typeof password !== "string" || !password) {
      throw new AppError("Email and password are required", 400, "VALIDATION_ERROR");
    }

    const user = await User.findOne({ email: normalizedEmail }).select("+password");
    if (!user || !user.isActive) {
      throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      throw new AppError("Invalid email or password", 401, "INVALID_CREDENTIALS");
    }

    const token = signToken(user);
    setAuthCookie(res, token, Boolean(rememberMe));

    return res.json({
      message: "Logged in successfully",
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    return next(error);
  }
}

async function getMe(req, res) {
  return res.json({ user: req.user.toJSON() });
}

async function logout(req, res) {
  clearAuthCookie(res);
  return res.json({ message: "Logged out successfully" });
}

async function updateProfile(req, res, next) {
  try {
    const { name, currentPassword, newPassword } = req.body || {};
    const user = await User.findById(req.user._id).select("+password");

    if (!user) {
      throw new AppError("User not found", 404, "NOT_FOUND");
    }

    if (typeof name === "string" && name.trim()) {
      user.name = name.trim();
    }

    if (newPassword) {
      if (typeof newPassword !== "string" || newPassword.length < 6) {
        throw new AppError("New password must be at least 6 characters", 400, "VALIDATION_ERROR");
      }
      if (!currentPassword || !(await user.comparePassword(currentPassword))) {
        throw new AppError("Current password is incorrect", 400, "INVALID_PASSWORD");
      }
      user.password = newPassword;
    }

    await user.save();

    return res.json({
      message: "Profile updated successfully",
      user: user.toJSON(),
    });
  } catch (error) {
    return next(error);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!EMAIL_REGEX.test(email)) {
      throw new AppError("Please provide a valid email address", 400, "VALIDATION_ERROR");
    }

    const user = await User.findOne({ email });
    if (!user) {
      throw new AppError("لا يوجد حساب مسجل بهذا البريد الإلكتروني", 404, "ACCOUNT_NOT_FOUND");
    }

    const mailUser = process.env.GMAIL_USER?.trim();
    const mailPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
    if (!mailUser || !mailPassword) {
      throw new AppError(
        "Password recovery email is not configured",
        503,
        "EMAIL_NOT_CONFIGURED"
      );
    }

    const code = String(crypto.randomInt(100000, 999999));
    await PasswordReset.deleteMany({ email });
    await PasswordReset.create({
      email,
      codeHash: crypto.createHash("sha256").update(code).digest("hex"),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const nodemailer = require("nodemailer");
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: mailUser, pass: mailPassword },
    });
    await transporter.sendMail({
      from: mailUser,
      to: email,
      subject: "رمز استعادة كلمة المرور - ميزان",
      text: `رمز الاستعادة الخاص بك هو: ${code}. صالح لمدة 10 دقائق.`,
    });

    return res.json({ message: "Recovery code sent", codeSent: true });
  } catch (error) {
    return next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!EMAIL_REGEX.test(email) || !/^\d{6}$/.test(code) || password.length < 6) {
      throw new AppError("Invalid recovery details", 400, "VALIDATION_ERROR");
    }

    const codeHash = crypto.createHash("sha256").update(code).digest("hex");
    const reset = await PasswordReset.findOne({ email, codeHash, expiresAt: { $gt: new Date() } });
    if (!reset) throw new AppError("Recovery code is invalid or expired", 400, "INVALID_OTP");

    const user = await User.findOne({ email });
    if (!user) throw new AppError("Account not found", 404, "USER_NOT_FOUND");
    user.password = password;
    await user.save();
    await PasswordReset.deleteMany({ email });
    return res.json({ message: "Password reset successfully" });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  forgotPassword,
  resetPassword,
};
