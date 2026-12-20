import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import Logo from "../components/Logo";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { getDefaultRouteForUser } from "../utils/permissions";

export default function Register() {
  const { register, isAuthenticated, user } = useAuth();
  const { language, toggleLanguage } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const ar = language === "ar";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (isAuthenticated) {
    return <Navigate to={getDefaultRouteForUser(user)} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!name.trim() || !email.trim() || !password) {
      setError(ar ? "يرجى استكمال جميع الحقول المطلوبة." : "Please fill in all required fields.");
      return;
    }

    if (password.length < 6) {
      setError(ar ? "كلمة المرور يجب ألا تقل عن 6 أحرف." : "Password must be at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError(ar ? "كلمتا المرور غير متطابقتين." : "Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const createdUser = await register(
        name.trim(),
        email.trim(),
        password,
        phone.trim(),
        address.trim()
      );
      showToast(ar ? "تم إنشاء حساب العميل بنجاح" : "Customer account created successfully", "success");
      navigate(getDefaultRouteForUser(createdUser), { replace: true });
    } catch (err) {
      setError(getLocalizedError(err, ar, "تعذر إنشاء الحساب.", "Registration failed."));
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
              <i className="fa-solid fa-building-columns" aria-hidden="true" />
              <span>{ar ? "ميزان لإدارة الأعمال · 2.0" : "Mizan ERP · v2.0"}</span>
            </span>

            <h2>
              {ar
                ? "ابدأ نظّم شغلك وحساباتك في مكان واحد"
                : "Organize Your Finance & Inventory"}
            </h2>
            <p>
              {ar
                ? "اعمل حساب لشركتك في دقايق وتابع البيع والشراء والمرتجعات وحركة المخزن من لوحة واحدة."
                : "Set up your workspace in minutes and monitor sales, purchases, returns, and warehouse movements from one system."}
            </p>
          </div>

          <ul className="erp-auth-features">
            <li>
              <i className="fa-solid fa-circle-check" aria-hidden="true" />
              <span>{ar ? "رسومات بيانية لمتابعة البيع أسبوعياً وشهرياً" : "Weekly & monthly analytical charts"}</span>
            </li>
            <li>
              <i className="fa-solid fa-circle-check" aria-hidden="true" />
              <span>{ar ? "تصدير سريع لـ Excel وطباعة PDF" : "Instant Excel export & PDF print previews"}</span>
            </li>
            <li>
              <i className="fa-solid fa-circle-check" aria-hidden="true" />
              <span>{ar ? "شغال عربي وإنجليزي بالكامل" : "Full Arabic RTL & English LTR support"}</span>
            </li>
          </ul>
        </aside>

        <main className="erp-auth-main">
          <div className="auth-card">
            <div className="auth-top-bar">
              <Logo />
              <button type="button" className="language-toggle" onClick={toggleLanguage}>
                <i className="fa-solid fa-globe" aria-hidden="true" />
                <span>{ar ? "EN" : "AR"}</span>
              </button>
            </div>

            <div className="auth-heading">
              <h1>{ar ? "إنشاء حساب عميل جديد" : "Create Customer Account"}</h1>
              <p>
                {ar
                  ? "أنشئ حسابك كعميل لمتابعة فواتيرك وكشف حسابك وطلب الأصناف مباشرة."
                  : "Create your customer portal account to browse items, place orders, and track your invoices."}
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
                <label htmlFor="reg-name">{ar ? "الاسم بالكامل" : "Full Name"}</label>
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={ar ? "أدخل اسمك" : "Enter your name"}
                  maxLength={120}
                  required
                />
              </div>

              <div className="auth-field">
                <label htmlFor="reg-email">{ar ? "البريد الإلكتروني" : "Email Address"}</label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  required
                />
              </div>

              <div className="auth-field">
                <label htmlFor="reg-phone">{ar ? "رقم الهاتف (اختياري)" : "Phone Number (Optional)"}</label>
                <input
                  id="reg-phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010xxxxxxxx"
                  maxLength={30}
                />
              </div>

              <div className="auth-field">
                <label htmlFor="reg-address">{ar ? "عنوان التوصيل (اختياري)" : "Delivery Address (Optional)"}</label>
                <input
                  id="reg-address"
                  type="text"
                  autoComplete="street-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={ar ? "المدينة، الشارع..." : "City, Street..."}
                  maxLength={300}
                />
              </div>

              <div className="auth-field">
                <label htmlFor="reg-password">{ar ? "كلمة المرور" : "Password"}</label>
                <input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  minLength={6}
                  required
                />
              </div>

              <div className="auth-field">
                <label htmlFor="reg-confirm">{ar ? "تأكيد كلمة المرور" : "Confirm Password"}</label>
                <input
                  id="reg-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  minLength={6}
                  required
                />
              </div>

              <button type="submit" className="primary-btn auth-submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
                    <span>{ar ? "جاري إنشاء الحساب..." : "Creating account..."}</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-user-plus" aria-hidden="true" />
                    <span>{ar ? "إنشاء الحساب" : "Create Account"}</span>
                  </>
                )}
              </button>
            </form>

            <div className="auth-footer">
              {ar ? "لديك حساب بالفعل؟" : "Already have an account?"}{" "}
              <Link to="/login">{ar ? "تسجيل الدخول" : "Sign In"}</Link>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
