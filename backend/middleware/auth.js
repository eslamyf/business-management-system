const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/User");
const AppError = require("../errors/AppError");

const AUTH_COOKIE_NAME = "nexora_session";

// Short-TTL in-memory cache for authenticated user documents to cut redundant Atlas round-trips
const USER_CACHE_TTL_MS = env.NODE_ENV === "test" ? 0 : 15_000;
const userCache = new Map();

function invalidateUserCache(userId) {
  if (!userId) return;
  userCache.delete(String(userId));
}

function getCachedUser(userId) {
  if (USER_CACHE_TTL_MS <= 0) return null;
  const entry = userCache.get(String(userId));
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    userCache.delete(String(userId));
    return null;
  }
  return entry.user;
}

function setCachedUser(user) {
  if (USER_CACHE_TTL_MS <= 0 || !user?._id) return;
  if (userCache.size > 500) {
    userCache.clear();
  }
  userCache.set(String(user._id), {
    user,
    expiresAt: Date.now() + USER_CACHE_TTL_MS,
  });
}

function extractToken(req) {
  const authHeader = req.headers.authorization || "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const cookieToken = parseCookie(req.headers.cookie, AUTH_COOKIE_NAME);
  return bearerToken || cookieToken;
}

function parseCookie(cookieHeader, name) {
  if (!cookieHeader || typeof cookieHeader !== "string") return "";
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [k, ...v] = part.split("=");
    if (k && k.trim() === name) {
      return decodeURIComponent(v.join("=").trim());
    }
  }
  return "";
}

function setAuthCookie(res, token, rememberMe = false) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    maxAge: (rememberMe ? 30 : 1) * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
  });
}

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
    const token = extractToken(req);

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

    let user = getCachedUser(decoded.sub);
    if (!user) {
      user = await User.findById(decoded.sub);
      if (user && user.isActive) {
        setCachedUser(user);
      }
    }

    if (!user || !user.isActive) {
      invalidateUserCache(decoded.sub);
      throw new AppError("Account not found or disabled", 401, "UNAUTHORIZED");
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

async function resolveOptionalUser(req) {
  const token = extractToken(req);
  if (!token || !env.JWT_SECRET) return null;

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET);
  } catch {
    return null;
  }

  let user = getCachedUser(decoded.sub);
  if (!user) {
    user = await User.findById(decoded.sub);
    if (user && user.isActive) {
      setCachedUser(user);
    }
  }

  if (!user || !user.isActive) {
    invalidateUserCache(decoded.sub);
    return null;
  }
  return user;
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
  AUTH_COOKIE_NAME,
  setAuthCookie,
  clearAuthCookie,
  signToken,
  authenticate,
  resolveOptionalUser,
  invalidateUserCache,
  authorize,
};
