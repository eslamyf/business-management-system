import { Navigate, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { canAccessRoute, getDefaultRouteForUser, hasUserPermission } from "../utils/permissions";

export default function ProtectedRoute({ children, allowedRoles, anyPermissions }) {
  const { isAuthenticated, authLoading, user } = useAuth();
  const { language } = useLanguage();
  const location = useLocation();
  const ar = language === "ar";

  if (authLoading) {
    return (
      <div className="fullpage-loader" role="status" aria-live="polite">
        <Loader2 size={20} className="spin" style={{ animation: "spin 0.9s linear infinite" }} aria-hidden="true" />
        <span>{ar ? "جاري التحقق من الجلسة..." : "Verifying session..."}</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  const fallbackPath = getDefaultRouteForUser(user);

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return <Navigate to={fallbackPath} replace />;
  }

  if (anyPermissions && !hasUserPermission(user, ...anyPermissions)) {
    return <Navigate to={fallbackPath} replace />;
  }

  if (!canAccessRoute(user, location.pathname)) {
    return <Navigate to={fallbackPath} replace />;
  }

  return children;
}
