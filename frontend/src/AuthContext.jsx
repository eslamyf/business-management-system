import { useCallback, useEffect, useMemo, useState } from "react";
import API, { clearApiCache, setApiCacheScope } from "./api/axios";
import { AuthContext } from "./context/authContext";
import { logFirstRenderAfterData } from "./utils/perfLogger";

// Deduplicate concurrent session checks (prevents double calls under StrictMode/fast remounts)
let inFlightSessionPromise = null;

function fetchCurrentSession() {
  if (!inFlightSessionPromise) {
    inFlightSessionPromise = API.get("/auth/session")
      .then(({ data }) => data?.user || null)
      .catch(() => null)
      .finally(() => {
        inFlightSessionPromise = null;
      });
  }
  return inFlightSessionPromise;
}

/**
 * AuthProvider using server-managed HttpOnly Secure Cookie sessions.
 * Zero tokens or user credentials are stored in localStorage or sessionStorage.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [previewRole, setPreviewRoleState] = useState("");

  const isRealAdmin = user?.role === "admin";

  const setPreviewRole = useCallback(
    (nextRole) => {
      if (!isRealAdmin) return;
      if (!nextRole || nextRole === "admin") {
        setPreviewRoleState("");
      } else {
        setPreviewRoleState(nextRole);
      }
    },
    [isRealAdmin]
  );

  const effectiveUser = useMemo(() => {
    if (!user) return null;
    if (user.role === "admin" && previewRole && previewRole !== "admin") {
      return {
        ...user,
        role: previewRole,
        permissions: [],
      };
    }
    return user;
  }, [user, previewRole]);

  const logout = useCallback(async () => {
    try {
      await API.post("/auth/logout");
    } catch {
      // Clear local memory state even if network request fails
    }
    clearApiCache();
    setApiCacheScope({});
    setPreviewRoleState("");
    setUser(null);
  }, []);

  useEffect(() => {
    setApiCacheScope({
      userId: user?.id || user?._id || "",
      companyId: user?.companyId || "",
    });
  }, [user]);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearApiCache();
      setApiCacheScope({});
      setUser(null);
    };

    window.addEventListener("nexora:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("nexora:unauthorized", handleUnauthorized);
  }, []);

  useEffect(() => {
    let active = true;

    fetchCurrentSession()
      .then((resolvedUser) => {
        if (active) {
          const readyAt = performance.now();
          setUser(resolvedUser);
          logFirstRenderAfterData("auth/session", readyAt);
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email, password, rememberMe = false) => {
    const { data } = await API.post("/auth/login", { email, password, rememberMe });
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (name, email, password, phone = "", address = "") => {
    const { data } = await API.post("/auth/register", { name, email, password, phone, address });
    setUser(data.user);
    return data.user;
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const { data } = await API.put("/auth/profile", payload);
    setUser(data.user);
    return data.user;
  }, []);

  const value = useMemo(
    () => ({
      user: effectiveUser,
      realUser: user,
      isRealAdmin,
      previewRole,
      setPreviewRole,
      authLoading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      updateProfile,
    }),
    [effectiveUser, user, isRealAdmin, previewRole, setPreviewRole, authLoading, login, register, logout, updateProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
