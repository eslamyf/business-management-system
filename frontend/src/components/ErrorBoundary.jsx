import { Component } from "react";
import { AlertTriangle, Home, RefreshCw, RotateCw } from "lucide-react";
import { isChunkLoadError, reloadOnceForNewBuild } from "../utils/lazyWithRetry";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      isChunkError: false,
      errorMessage: "",
      retryCount: 0,
    };
  }

  static getDerivedStateFromError(error) {
    const chunkError = isChunkLoadError(error);
    return {
      hasError: true,
      isChunkError: chunkError,
      errorMessage: typeof error?.message === "string" ? error.message.slice(0, 180) : "",
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Mizan UI Error:", error, errorInfo);
    if (isChunkLoadError(error)) {
      reloadOnceForNewBuild();
    }
  }

  handleRetry = () => {
    if (this.state.isChunkError || this.state.retryCount >= 1) {
      window.location.reload();
      return;
    }
    this.setState((prev) => ({
      hasError: false,
      isChunkError: false,
      errorMessage: "",
      retryCount: prev.retryCount + 1,
    }));
  };

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    window.location.assign("/dashboard");
  };

  render() {
    if (this.state.hasError) {
      const isArabic = document.documentElement.lang === "ar";
      const { isChunkError, errorMessage, retryCount } = this.state;

      return (
        <div
          role="alert"
          style={{
            padding: "40px 24px",
            textAlign: "center",
            background: "#fff",
            borderRadius: "16px",
            border: "1px solid #e2e8f0",
            margin: "32px auto",
            maxWidth: "520px",
            boxShadow: "0 12px 30px rgba(15, 23, 42, 0.08)",
          }}
        >
          <div
            style={{
              width: "52px",
              height: "52px",
              margin: "0 auto 14px",
              borderRadius: "14px",
              background: isChunkError ? "#eff6ff" : "#fef2f2",
              color: isChunkError ? "#2563eb" : "#dc2626",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "22px",
            }}
            aria-hidden="true"
          >
            {isChunkError ? <RefreshCw size={22} /> : <AlertTriangle size={22} />}
          </div>

          <h2 style={{ margin: "0 0 10px", color: "#0f172a", fontSize: "20px" }}>
            {isChunkError
              ? isArabic
                ? "تم تحديث النظام"
                : "New version available"
              : isArabic
              ? "حدث خطأ غير متوقع"
              : "Something went wrong"}
          </h2>

          <p style={{ margin: "0 0 20px", color: "#475569", lineHeight: 1.7, fontSize: "14px" }}>
            {isChunkError
              ? isArabic
                ? "يتم الآن تحميل أحدث إصدار من الصفحة. إذا لم تتحدث تلقائياً اضغط تحديث الصفحة."
                : "A newer version of the app was deployed. Please refresh the page to continue."
              : isArabic
              ? "تعذر عرض هذه الصفحة بشكل صحيح. يمكنك إعادة المحاولة أو تحديث الصفحة."
              : "This view could not be rendered. You can try again or refresh the page."}
          </p>

          <div
            style={{
              display: "flex",
              gap: "10px",
              justifyContent: "center",
              flexWrap: "wrap",
            }}
          >
            {isChunkError || retryCount >= 1 ? (
              <button
                type="button"
                className="primary-btn"
                onClick={this.handleReload}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <RotateCw size={15} aria-hidden="true" />
                {isArabic ? "تحديث الصفحة" : "Refresh Page"}
              </button>
            ) : (
              <button
                type="button"
                className="primary-btn"
                onClick={this.handleRetry}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <RotateCw size={15} aria-hidden="true" />
                {isArabic ? "إعادة المحاولة" : "Try Again"}
              </button>
            )}

            {!isChunkError && (
              <button
                type="button"
                className="secondary-btn"
                onClick={this.handleGoHome}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <Home size={15} aria-hidden="true" />
                {isArabic ? "العودة للرئيسية" : "Back to Dashboard"}
              </button>
            )}
          </div>

          {!isChunkError && errorMessage && (
            <details
              open
              style={{
                marginTop: "18px",
                textAlign: isArabic ? "right" : "left",
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "10px",
                padding: "10px 12px",
                fontSize: "12px",
                color: "#64748b",
              }}
            >
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                {isArabic ? "تفاصيل تقنية" : "Technical details"}
              </summary>
              <code
                dir="ltr"
                style={{
                  display: "block",
                  marginTop: "8px",
                  wordBreak: "break-word",
                  color: "#334155",
                }}
              >
                {errorMessage}
              </code>
            </details>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}
