import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import Logo from "../components/Logo";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";

export default function Login() {
  const { login, isAuthenticated } = useAuth();
  const { language, toggleLanguage } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const ar = language === "ar";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError(ar ? "أدخل البريد الإلكتروني وكلمة المرور." : "Please enter email and password.");
      return;
    }

    setSubmitting(true);
    try {
      await login(email.trim(), password);
      showToast(ar ? "تم تسجيل الدخول بنجاح" : "Logged in successfully", "success");
      const target = location.state?.from || "/dashboard";
      navigate(target, { replace: true });
    } catch (err) {
      setError(getLocalizedError(err, ar, "فشل تسجيل الدخول.", "Login failed."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page" dir={ar ? "rtl" : "ltr"}>
      <div className="erp-auth-shell">
        <aside className="erp-auth-aside">
          <div>
            <span className="erp-auth-aside-badge">
              <i className="fa-solid fa-shield-halved" aria-hidden="true" />
              <span>{ar ? "ميزان لإدارة الأعمال · 2.0" : "Mizan ERP · v2.0"}</span>
            </span>

            <h2>
              {ar
                ? "برنامج ميزان لإدارة الحسابات والمخازن"
                : "Mizan Enterprise Resource Planning"}
            </h2>
            <p>
              {ar
                ? "تابع فواتير البيع والشراء، المصروفات وأذون الصرف، حركة المخزن، وصافي الحسابات لحظة بلحظة."
                : "Unified management for sales, purchasing, payment vouchers, inventory ledgers, and financial reporting."}
            </p>
          </div>

          <ul className="erp-auth-features">
            <li>
              <i className="fa-solid fa-circle-check" aria-hidden="true" />
              <span>{ar ? "فواتير وأذون صرف A4 جاهزة للطباعة والتصدير" : "A4 Vouchers & Invoices with PDF / Excel export"}</span>
            </li>
            <li>
              <i className="fa-solid fa-circle-check" aria-hidden="true" />
              <span>{ar ? "تظبيط تلقائي للمخزن والحسابات مع كل فاتورة" : "Real-time stock & accounting reconciliation"}</span>
            </li>
            <li>
              <i className="fa-solid fa-circle-check" aria-hidden="true" />
              <span>{ar ? "صلاحيات للمدير والمحاسب والموظفين" : "Role-based access control & audit trail"}</span>
            </li>
          </ul>
        </aside>

        <div className="erp-auth-main">
          <div className="auth-card">
            <div className="auth-top-bar">
              <Logo />
              <button type="button" className="language-toggle" onClick={toggleLanguage}>
                <i className="fa-solid fa-globe" aria-hidden="true" />
                <span>{ar ? "EN" : "AR"}</span>
              </button>
            </div>

            <div className="auth-heading">
              <h1>{ar ? "تسجيل الدخول" : "Sign In"}</h1>
              <p>
                {ar
                  ? "اكتب بيانات حسابك عشان تدخل على لوحة تحكم ميزان."
                  : "Enter your credentials to access Mizan ERP."}
              </p>
            </div>

            {error && (
              <div className="auth-error" role="alert">
                <i className="fa-solid fa-circle-exclamation" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="auth-form">
              <div className="auth-field">
                <label htmlFor="login-email">{ar ? "البريد الإلكتروني" : "Email Address"}</label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  required
                />
              </div>

              <div className="auth-field">
                <label htmlFor="login-password">{ar ? "كلمة المرور" : "Password"}</label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  minLength={6}
                  required
                />
              </div>

              <button type="submit" className="primary-btn auth-submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                    <span>{ar ? "جاري التحقق..." : "Signing in..."}</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-right-to-bracket" aria-hidden="true" />
                    <span>{ar ? "دخول للنظام" : "Sign In"}</span>
                  </>
                )}
              </button>
            </form>

            <div className="auth-footer">
              {ar ? "ليس لديك حساب؟" : "Don't have an account?"}{" "}
              <Link to="/register">{ar ? "إنشاء حساب جديد" : "Create Account"}</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
