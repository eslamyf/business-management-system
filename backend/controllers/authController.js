const crypto = require("crypto");
const User = require("../models/User");
const Customer = require("../models/Customer");
const PasswordReset = require("../models/PasswordReset");
const AppError = require("../errors/AppError");
const {
  signToken,
  setAuthCookie,
  clearAuthCookie,
  resolveOptionalUser,
  invalidateUserCache,
} = require("../middleware/auth");
const { serializeUserWithPermissions } = require("../middleware/rbac");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function ensureLinkedCustomerForUser(user, extra = {}) {
  if (!user || user.role !== "customer") return null;

  let customer = null;
  if (user.customerId) {
    customer = await Customer.findById(user.customerId);
  }
  if (!customer && user.email) {
    customer = await Customer.findOne({ email: user.email.toLowerCase() });
  }

  const nextPhone = typeof extra.phone === "string" ? extra.phone.trim() : user.phone || "";
  const nextAddress = typeof extra.address === "string" ? extra.address.trim() : user.address || "";

  if (!customer) {
    customer = await Customer.create({
      name: user.name,
      email: user.email.toLowerCase(),
      phone: nextPhone,
      address: nextAddress,
      status: "Active",
      customerType: "B2C",
      createdBy: user._id,
    });
  } else {
    let changed = false;
    if (nextPhone && !customer.phone) {
      customer.phone = nextPhone;
      changed = true;
    }
    if (nextAddress && !customer.address) {
      customer.address = nextAddress;
      changed = true;
    }
    if (changed) await customer.save();
  }

  if (!user.customerId || String(user.customerId) !== String(customer._id)) {
    user.customerId = customer._id;
    await User.updateOne({ _id: user._id }, { $set: { customerId: customer._id } });
  }

  return customer;
}

async function register(req, res, next) {
  try {
    const { name, email, password, phone = "", address = "" } = req.body || {};

    const trimmedName = typeof name === "string" ? name.trim() : "";
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const trimmedPhone = typeof phone === "string" ? phone.trim().slice(0, 30) : "";
    const trimmedAddress = typeof address === "string" ? address.trim().slice(0, 300) : "";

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

    // Public self-registration ALWAYS creates an isolated Customer account
    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password,
      role: "customer",
      phone: trimmedPhone,
      address: trimmedAddress,
      customPermissions: [],
    });

    await ensureLinkedCustomerForUser(user, { phone: trimmedPhone, address: trimmedAddress });

    const token = signToken(user);
    setAuthCookie(res, token);

    return res.status(201).json({
      message: "Account created successfully",
      token,
      user: await serializeUserWithPermissions(user),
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

    if (user.role === "customer") {
      await ensureLinkedCustomerForUser(user);
    }

    const token = signToken(user);
    setAuthCookie(res, token, Boolean(rememberMe));

    return res.json({
      message: "Logged in successfully",
      token,
      user: await serializeUserWithPermissions(user),
    });
  } catch (error) {
    return next(error);
  }
}

async function getSession(req, res, next) {
  try {
    const user = await resolveOptionalUser(req);
    if (!user) {
      res.set("Cache-Control", "private, no-store");
      return res.json({ authenticated: false, user: null });
    }
    if (user.role === "customer" && !user.customerId) {
      await ensureLinkedCustomerForUser(user);
    }
    res.set("Cache-Control", "private, no-store");
    return res.json({
      authenticated: true,
      user: await serializeUserWithPermissions(user),
    });
  } catch (error) {
    return next(error);
  }
}

async function getMe(req, res, next) {
  try {
    if (req.user?.role === "customer" && !req.user.customerId) {
      await ensureLinkedCustomerForUser(req.user);
    }
    return res.json({ user: await serializeUserWithPermissions(req.user) });
  } catch (error) {
    return next(error);
  }
}

async function logout(req, res) {
  const user = await resolveOptionalUser(req).catch(() => null);
  if (user?._id) invalidateUserCache(user._id);
  clearAuthCookie(res);
  return res.json({ message: "Logged out successfully" });
}

async function updateProfile(req, res, next) {
  try {
    const { name, phone, address, currentPassword, newPassword } = req.body || {};
    const user = await User.findById(req.user._id).select("+password");

    if (!user) {
      throw new AppError("User not found", 404, "NOT_FOUND");
    }

    if (typeof name === "string" && name.trim()) {
      user.name = name.trim();
    }
    if (typeof phone === "string") {
      user.phone = phone.trim().slice(0, 30);
    }
    if (typeof address === "string") {
      user.address = address.trim().slice(0, 300);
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
    invalidateUserCache(user._id);

    if (user.role === "customer") {
      const customer = await ensureLinkedCustomerForUser(user, {
        phone: user.phone,
        address: user.address,
      });
      if (customer) {
        customer.name = user.name;
        if (typeof phone === "string") customer.phone = user.phone;
        if (typeof address === "string") customer.address = user.address;
        await customer.save();
      }
    }

    return res.json({
      message: "Profile updated successfully",
      user: await serializeUserWithPermissions(user),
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
    invalidateUserCache(user._id);
    await PasswordReset.deleteMany({ email });
    return res.json({ message: "Password reset successfully" });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  ensureLinkedCustomerForUser,
  register,
  login,
  logout,
  getSession,
  getMe,
  updateProfile,
  forgotPassword,
  resetPassword,
};
