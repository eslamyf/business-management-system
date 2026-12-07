import { useCallback, useEffect, useMemo, useState } from "react";
import API, { TOKEN_STORAGE_KEY } from "./api/axios";
import { AuthContext } from "./context/authContext";

function readToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(readToken);
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(() => Boolean(readToken()));

  const persistToken = useCallback((nextToken) => {
    setToken(nextToken);
    try {
      if (nextToken) {
        localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
      } else {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const logout = useCallback(() => {
    persistToken("");
    setUser(null);
  }, [persistToken]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setToken("");
      setUser(null);
    };

    window.addEventListener("nexora:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("nexora:unauthorized", handleUnauthorized);
  }, []);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      if (!token) {
        if (active) {
          setUser(null);
          setAuthLoading(false);
        }
        return;
      }

      // Skip redundant /auth/me call when user was just populated by login() or register()
      if (user) {
        if (active) setAuthLoading(false);
        return;
      }

      setAuthLoading(true);
      try {
        const { data } = await API.get("/auth/me");
        if (active) {
          setUser(data.user);
        }
      } catch {
        if (active) {
          persistToken("");
          setUser(null);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    }

    verifySession();
    return () => {
      active = false;
    };
  }, [token, user, persistToken]);

  const login = useCallback(
    async (email, password) => {
      const { data } = await API.post("/auth/login", { email, password });
      persistToken(data.token);
      setUser(data.user);
      return data.user;
    },
    [persistToken]
  );

  const register = useCallback(
    async (name, email, password) => {
      const { data } = await API.post("/auth/register", { name, email, password });
      persistToken(data.token);
      setUser(data.user);
      return data.user;
    },
    [persistToken]
  );

  const updateProfile = useCallback(async (payload) => {
    const { data } = await API.put("/auth/profile", payload);
    setUser(data.user);
    return data.user;
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      authLoading,
      isAuthenticated: Boolean(token && user),
      login,
      register,
      logout,
      updateProfile,
    }),
    [user, token, authLoading, login, register, logout, updateProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
