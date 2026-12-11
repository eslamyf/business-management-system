const User = require("../models/User");
const AppError = require("../errors/AppError");
const { signToken, setAuthCookie, clearAuthCookie } = require("../middleware/auth");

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

    // First user registered in an empty database becomes admin; subsequent self-registrations are staff
    const totalUsers = await User.countDocuments();
    const role = totalUsers === 0 ? "admin" : "staff";

    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password,
      role,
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
    const { email, password } = req.body || {};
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
    setAuthCookie(res, token);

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

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateProfile,
};
