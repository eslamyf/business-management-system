const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/User");
const AppError = require("../errors/AppError");

function signToken(user) {
  if (!env.JWT_SECRET) {
    throw new AppError("Server authentication is not configured (missing JWT_SECRET)", 500, "CONFIG_ERROR");
  }
  return jwt.sign(
    {
      sub: String(user._id || user.id),
      role: user.role,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!token) {
      throw new AppError("Authentication required", 401, "UNAUTHORIZED");
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET);
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        throw new AppError("Session expired. Please log in again.", 401, "TOKEN_EXPIRED");
      }
      throw new AppError("Invalid authentication token", 401, "INVALID_TOKEN");
    }

    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) {
      throw new AppError("Account not found or disabled", 401, "UNAUTHORIZED");
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          "You do not have permission to perform this action",
          403,
          "FORBIDDEN"
        )
      );
    }

    return next();
  };
}

module.exports = {
  signToken,
  authenticate,
  authorize,
};
