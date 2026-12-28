import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import Logo from "../components/Logo";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import API from "../api/axios";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { canAccessRoute, getDefaultRouteForUser } from "../utils/permissions";
import AppIcon from "../components/AppIcon";

function LoginMotionBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", handleResize);

    const nodeCount = Math.min(54, Math.max(24, Math.floor((width * height) / 28000)));
    const nodes = Array.from({ length: nodeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: (Math.random() - 0.5) * 0.45,
      r: 1.5 + Math.random() * 2.2,
      alpha: 0.35 + Math.random() * 0.55,
    }));

    const orbs = [
      { x: 0.2, y: 0.25, r: 280, color: "rgba(37, 99, 235, 0.24)", speed: 0.0005, phase: 0 },
      { x: 0.8, y: 0.72, r: 320, color: "rgba(14, 165, 233, 0.20)", speed: 0.0004, phase: 2.1 },
      { x: 0.5, y: 0.5, r: 240, color: "rgba(99, 102, 241, 0.16)", speed: 0.0006, phase: 4.2 },
    ];

    let frameId = 0;
    let t = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      // Animated glowing aurora orbs
      for (const orb of orbs) {
        const cx = (orb.x + Math.sin(t * orb.speed + orb.phase) * 0.08) * width;
        const cy = (orb.y + Math.cos(t * orb.speed * 1.2 + orb.phase) * 0.08) * height;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, orb.r);
        grad.addColorStop(0, orb.color);
        grad.addColorStop(1, "rgba(11, 21, 40, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, orb.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Flowing network nodes & lines
      const maxDist = 145;
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        if (!prefersReduced) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 0 || n.x > width) n.vx *= -1;
          if (n.y < 0 || n.y > height) n.vy *= -1;
        }

        for (let j = i + 1; j < nodes.length; j += 1) {
          const m = nodes[j];
          const dx = n.x - m.x;
          const dy = n.y - m.y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxDist) {
            const lineAlpha = (1 - dist / maxDist) * 0.22;
            ctx.strokeStyle = `rgba(96, 165, 250, ${lineAlpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.stroke();
          }
        }

        ctx.fillStyle = `rgba(147, 197, 253, ${n.alpha})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        t += 16;
        frameId = window.requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      window.removeEventListener("resize", handleResize);
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 0,
      }}
    />
  );
}

export default function Login() {
  const { login, isAuthenticated, user } = useAuth();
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

  useEffect(() => {
    try {
      localStorage.removeItem("mizan_saved_accounts");
    } catch {
      // Ignore storage errors
    }
  }, []);

  const closeRecovery = useCallback(() => {
    if (!recoverySubmitting) setShowRecovery(false);
  }, [recoverySubmitting]);

  useEscapeKey(showRecovery, closeRecovery);

  if (isAuthenticated) {
    return <Navigate to={getDefaultRouteForUser(user)} replace />;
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
      const loggedUser = await login(email.trim(), password, rememberMe);
      showToast(ar ? "تم تسجيل الدخول بنجاح" : "Logged in successfully", "success");
      const requestedFrom = location.state?.from;
      const target =
        requestedFrom && canAccessRoute(loggedUser, requestedFrom)
          ? requestedFrom
          : getDefaultRouteForUser(loggedUser);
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
      <LoginMotionBackground />
      <div className="erp-auth-shell">
        <aside className="erp-auth-aside">
          <div>
            <span className="erp-auth-aside-badge">
              <AppIcon name="fa-solid fa-shield-halved" size={15} />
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

          <div
            style={{
              margin: "20px 0",
              borderRadius: "14px",
              overflow: "hidden",
              border: "1px solid rgba(56, 189, 248, 0.18)",
              boxShadow: "0 12px 32px rgba(0, 0, 0, 0.28)",
              background: "#0d1b36",
            }}
          >
            <img
              src="/login-hero.jpg"
              alt={ar ? "رسم توضيحي لنظام ميزان لإدارة الحسابات والمخازن" : "Mizan ERP accounting and inventory illustration"}
              width="1280"
              height="720"
              loading="eager"
              decoding="async"
              style={{
                display: "block",
                width: "100%",
                height: "auto",
                maxHeight: "220px",
                objectFit: "cover",
                objectPosition: "75% center",
              }}
            />
          </div>

          <ul className="erp-auth-features">
            <li>
              <AppIcon name="fa-solid fa-circle-check" size={15} />
              <span>{ar ? "فواتير وأذون صرف بجميع المقاسات جاهزة للطباعة والتصدير" : "Vouchers & invoices in all sizes with PDF / Excel export"}</span>
            </li>
            <li>
              <AppIcon name="fa-solid fa-circle-check" size={15} />
              <span>{ar ? "تظبيط تلقائي للمخزن والحسابات مع كل فاتورة" : "Real-time stock & accounting reconciliation"}</span>
            </li>
            <li>
              <AppIcon name="fa-solid fa-circle-check" size={15} />
              <span>{ar ? "صلاحيات لجميع الأقسام (الإدارة، المحاسبة، المبيعات...)" : "Permissions for all departments (Admin, Accounting, Sales...)"}</span>
            </li>
          </ul>
        </aside>

        <main className="erp-auth-main">
          <div className="auth-card">
            <div className="auth-top-bar">
              <Logo />
              <button type="button" className="language-toggle" onClick={toggleLanguage}>
                <AppIcon name="fa-solid fa-globe" size={15} />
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
                <AppIcon name="fa-solid fa-circle-exclamation" size={15} />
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

              <button type="submit" className="primary-btn auth-submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <AppIcon name="fa-solid fa-spinner fa-spin" size={15} />
                    <span>{ar ? "جاري التحقق..." : "Signing in..."}</span>
                  </>
                ) : (
                  <>
                    <AppIcon name="fa-solid fa-right-to-bracket" size={15} />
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
                    <AppIcon name="fa-solid fa-xmark" size={15} />
                  </button>
                  <div className="auth-recovery-icon">
                    <AppIcon name="fa-solid fa-shield-halved" size={15} />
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
                        <AppIcon name="fa-solid fa-spinner fa-spin" size={15} />
                      ) : (
                        <AppIcon name="fa-solid fa-paper-plane" size={15} />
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
                        {recoverySubmitting ? <AppIcon name="fa-solid fa-spinner fa-spin" size={15} /> : null}
                        <span>{ar ? "تغيير كلمة المرور" : "Reset password"}</span>
                      </button>
                    </div>
                  </form>
                </section>
              </div>
            )}

            <div className="auth-footer">
              {ar
                ? "تُنشأ الحسابات عبر إدارة النظام فقط — تواصل مع المسؤول لإنشاء حسابك."
                : "Accounts are created by system administrators only."}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
