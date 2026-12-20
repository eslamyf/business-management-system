import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AppIcon from "./components/AppIcon";
import { ToastContext } from "./context/toastContext";
import { useLanguage } from "./context/languageContext";
import { generateNumericId } from "./utils/formatters";

export function ToastProvider({ children }) {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const resolverRef = useRef(null);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = "info") => {
      const id = generateNumericId();
      setToasts((current) => [...current, { id, message, type }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4000);
    },
    [dismissToast]
  );

  const closeDialog = useCallback((result) => {
    setDialog(null);
    if (resolverRef.current) {
      resolverRef.current(result);
      resolverRef.current = null;
    }
  }, []);

  const confirm = useCallback((options) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setDialog({
        title: options?.title || "",
        message: options?.message || "",
        confirmText: options?.confirmText || "",
        cancelText: options?.cancelText || "",
        tone: options?.tone || "danger",
      });
    });
  }, []);

  useEffect(() => {
    if (!dialog) return undefined;

    function handleKeyDown(e) {
      if (e.key === "Escape") {
        closeDialog(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dialog, closeDialog]);

  const success = useCallback((message) => showToast(message, "success"), [showToast]);
  const error = useCallback((message) => showToast(message, "error"), [showToast]);
  const info = useCallback((message) => showToast(message, "info"), [showToast]);
  const warning = useCallback((message) => showToast(message, "info"), [showToast]);

  const value = useMemo(
    () => ({ showToast, success, error, info, warning, dismissToast, confirm }),
    [showToast, success, error, info, warning, dismissToast, confirm]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Modern Toast Notifications */}
      {toasts.length > 0 && (
        <div
          className="toast-container"
          dir={isArabic ? "rtl" : "ltr"}
          role="region"
          aria-live="polite"
        >
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast-item toast-${toast.type}`} role="status">
              <AppIcon
                name={
                  toast.type === "success"
                    ? "fa-solid fa-circle-check"
                    : toast.type === "error"
                      ? "fa-solid fa-circle-exclamation"
                      : "fa-solid fa-circle-info"
                }
                size={15}
              />
              <span>{toast.message}</span>
              <button
                type="button"
                className="toast-close"
                onClick={() => dismissToast(toast.id)}
                aria-label={isArabic ? "إغلاق" : "Dismiss"}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Modern Confirm Modal */}
      {dialog && (
        <div
          className="modern-confirm-overlay"
          dir={isArabic ? "rtl" : "ltr"}
          onClick={() => closeDialog(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
        >
          <div
            className="modern-confirm-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`modern-confirm-icon ${dialog.tone}`}>
              <i
                className={
                  dialog.tone === "danger"
                    ? "fa-solid fa-trash-can"
                    : "fa-solid fa-circle-question"
                }
                aria-hidden="true"
              />
            </div>

            <h3 id="confirm-dialog-title">
              {dialog.title || (isArabic ? "تأكيد الإجراء" : "Confirm Action")}
            </h3>
            <p>{dialog.message}</p>

            <div className="modern-confirm-actions">
              <button
                type="button"
                className="modern-confirm-cancel"
                onClick={() => closeDialog(false)}
              >
                {dialog.cancelText || (isArabic ? "إلغاء" : "Cancel")}
              </button>
              <button
                type="button"
                className={`modern-confirm-submit ${dialog.tone}`}
                onClick={() => closeDialog(true)}
                autoFocus
              >
                {dialog.confirmText || (isArabic ? "تأكيد" : "Confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}
