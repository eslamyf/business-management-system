import { Component } from "react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error("NEXORA UI Error:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      const isArabic = document.documentElement.lang === "ar";

      return (
        <div
          role="alert"
          style={{
            padding: "40px 24px",
            textAlign: "center",
            background: "#fff",
            borderRadius: "16px",
            border: "1px solid #e2e8f0",
            margin: "24px auto",
            maxWidth: "520px",
          }}
        >
          <h2 style={{ margin: "0 0 10px", color: "#14213d" }}>
            {isArabic ? "حدث خطأ غير متوقع" : "Something went wrong"}
          </h2>
          <p style={{ margin: "0 0 20px", color: "#64748b" }}>
            {isArabic
              ? "تعذر عرض هذه الصفحة بشكل صحيح. يمكنك المحاولة مرة أخرى."
              : "This view could not be rendered. You can try again safely."}
          </p>
          <button
            type="button"
            className="primary-btn"
            onClick={this.handleReset}
          >
            {isArabic ? "إعادة المحاولة" : "Try Again"}
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
