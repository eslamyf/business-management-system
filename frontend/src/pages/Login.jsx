import { useCallback, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import Logo from "../components/Logo";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import API from "../api/axios";
import { useEscapeKey } from "../hooks/useEscapeKey";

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
  const [rememberMe, setRememberMe] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [recoverySubmitting, setRecoverySubmitting] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("mizan_saved_accounts") || "[]");
    } catch {
      return [];
    }
  });

  const closeRecovery = useCallback(() => {
    if (!recoverySubmitting) setShowRecovery(false);
  }, [recoverySubmitting]);

  useEscapeKey(showRecovery, closeRecovery);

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
      await login(email.trim(), password, rememberMe);
      const accounts = [
        { email: email.trim(), name: email.trim().split("@")[0] },
        ...savedAccounts.filter((item) => item.email !== email.trim()),
      ].slice(0, 5);
      localStorage.setItem("mizan_saved_accounts", JSON.stringify(accounts));
      setSavedAccounts(accounts);
      showToast(ar ? "تم تسجيل الدخول بنجاح" : "Logged in successfully", "success");
      const target = location.state?.from || "/dashboard";
      navigate(target, { replace: true });
    } catch (err) {
      setError(getLocalizedError(err, ar, "فشل تسجيل الدخول.", "Login failed."));
    } finally {
      setSubmitting(false);
    }
  }

  async function sendRecoveryCode() {
    if (!recoveryEmail.trim()) return;
    setRecoverySubmitting(true);
    try {
      await API.post("/auth/forgot-password", { email: recoveryEmail.trim() });
      showToast(ar ? "تم إرسال رمز الاستعادة إلى بريدك الإلكتروني" : "Recovery code sent to your email", "success");
    } catch (err) {
      if (err?.code === "ACCOUNT_NOT_FOUND") {
        showToast(ar ? "لا يوجد حساب مسجل بهذا البريد الإلكتروني" : "No account is registered with this email address", "error");
      } else {
        showToast(getLocalizedError(err, ar), "error");
      }
    } finally {
      setRecoverySubmitting(false);
    }
  }

  async function resetPassword(e) {
    e.preventDefault();
    setRecoverySubmitting(true);
    try {
      await API.post("/auth/reset-password", {
        email: recoveryEmail.trim(),
        code: recoveryCode.trim(),
        password: newPassword,
      });
      showToast(ar ? "تمت استعادة كلمة المرور بنجاح" : "Password reset successfully", "success");
      setShowRecovery(false);
      setRecoveryCode("");
      setNewPassword("");
    } catch (err) {
      showToast(getLocalizedError(err, ar), "error");
    } finally {
      setRecoverySubmitting(false);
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
              <span>{ar ? "فواتير وأذون صرف بجميع المقاسات جاهزة للطباعة والتصدير" : "Vouchers & invoices in all sizes with PDF / Excel export"}</span>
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

              <div className="auth-options" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
                  <span>{ar ? "تذكرني" : "Remember me"}</span>
                </label>
                <button type="button" className="link-btn" onClick={() => { setRecoveryEmail(email); setShowRecovery(true); }}>
                  {ar ? "نسيت كلمة المرور؟" : "Forgot password?"}
                </button>
              </div>

              {savedAccounts.length > 0 && (
                <div className="saved-accounts">
                  <select
                    aria-label={ar ? "حسابات محفوظة" : "Saved accounts"}
                    defaultValue=""
                    onChange={(e) => {
                      const account = savedAccounts.find((item) => item.email === e.target.value);
                      if (account) setEmail(account.email);
                    }}
                  >
                    <option value="" disabled>{ar ? "اختر حساباً محفوظاً" : "Choose a saved account"}</option>
                    {savedAccounts.map((account) => (
                      <option key={account.email} value={account.email}>{account.name} — {account.email}</option>
                    ))}
                  </select>
                  <button type="button" className="secondary-btn" onClick={() => { setEmail(""); setPassword(""); }}>
                    {ar ? "إضافة حساب آخر" : "Add another account"}
                  </button>
                </div>
              )}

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

            {showRecovery && (
              <div className="auth-recovery-backdrop" role="presentation" onMouseDown={(e) => {
                if (e.target === e.currentTarget) closeRecovery();
              }}>
                <section className="auth-recovery-modal" role="dialog" aria-modal="true" aria-labelledby="recovery-title" dir={ar ? "rtl" : "ltr"}>
                  <button type="button" className="auth-recovery-close" aria-label={ar ? "إغلاق" : "Close"} onClick={closeRecovery}>
                    <i className="fa-solid fa-xmark" aria-hidden="true" />
                  </button>
                  <div className="auth-recovery-icon">
                    <i className="fa-solid fa-shield-halved" aria-hidden="true" />
                  </div>
                  <div className="auth-recovery-heading">
                    <h3 id="recovery-title">{ar ? "استعادة كلمة المرور" : "Reset your password"}</h3>
                    <p>{ar ? "أرسل رمز تحقق مؤقت إلى بريدك الإلكتروني، ثم أدخل رمزًا جديدًا." : "Send a temporary verification code to your email, then enter a new password."}</p>
                  </div>
                  <form onSubmit={resetPassword} className="auth-form">
                    <div className="auth-field">
                      <label>{ar ? "البريد الإلكتروني" : "Email address"}</label>
                      <input type="email" autoComplete="email" value={recoveryEmail} onChange={(e) => setRecoveryEmail(e.target.value)} required />
                    </div>
                    <button type="button" className="secondary-btn auth-recovery-send" onClick={sendRecoveryCode} disabled={recoverySubmitting || !recoveryEmail.trim()}>
                      {recoverySubmitting ? (
                        <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                      ) : (
                        <i className="fa-solid fa-paper-plane" aria-hidden="true" />
                      )}
                      <span>{ar ? "إرسال رمز OTP" : "Send OTP code"}</span>
                    </button>
                    <div className="auth-field">
                      <label>{ar ? "رمز التحقق المكوّن من 6 أرقام" : "6-digit verification code"}</label>
                      <input className="auth-otp-input" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value.replace(/\D/g, "").slice(0, 6))} required />
                    </div>
                    <div className="auth-field">
                      <label>{ar ? "كلمة مرور جديدة" : "New password"}</label>
                      <input type="password" autoComplete="new-password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                    </div>
                    <div className="auth-recovery-actions">
                      <button type="button" className="auth-recovery-cancel" onClick={closeRecovery} disabled={recoverySubmitting}>{ar ? "إلغاء" : "Cancel"}</button>
                      <button type="submit" className="primary-btn" disabled={recoverySubmitting || recoveryCode.length !== 6 || newPassword.length < 6}>
                        {recoverySubmitting ? <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /> : null}
                        <span>{ar ? "تغيير كلمة المرور" : "Reset password"}</span>
                      </button>
                    </div>
                  </form>
                </section>
              </div>
            )}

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
