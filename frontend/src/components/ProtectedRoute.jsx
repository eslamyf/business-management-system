import { Navigate, useLocation } from "react-router-dom";
import PageSkeleton from "./PageSkeleton";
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
      <PageSkeleton
        variant="auth"
        label={ar ? "جاري التحقق من الجلسة..." : "Verifying session..."}
      />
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
