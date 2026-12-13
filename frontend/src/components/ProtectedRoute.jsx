import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";

export default function ProtectedRoute({ children, allowedRoles }) {
  const { isAuthenticated, authLoading, user } = useAuth();
  const { language } = useLanguage();
  const location = useLocation();
  const ar = language === "ar";

  if (authLoading) {
    return (
      <div className="fullpage-loader" role="status" aria-live="polite">
        <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
        <span>{ar ? "جاري التحقق من الجلسة..." : "Verifying session..."}</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
