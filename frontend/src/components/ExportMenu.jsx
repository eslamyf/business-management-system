import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import {
  exportRowsToCsv,
  exportRowsToExcel,
  exportRowsToJson,
  printRowsAsPdf,
} from "../utils/exportExcel";

/**
 * Reusable Multi-Format Export Dropdown (Excel .xlsx, CSV UTF-8, JSON, Print/PDF).
 */
export default function ExportMenu({ rows = [], fileName = "NEXORA-Report", title = "NEXORA Report" }) {
  const { language } = useLanguage();
  const { info } = useToast();
  const isArabic = language === "ar";
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const hasRows = Array.isArray(rows) && rows.length > 0;

  const handleToggle = () => {
    if (!hasRows) {
      info(isArabic ? "لا توجد بيانات للتصدير في هذا التبويب حاليًا." : "No data to export in this tab yet.");
      return;
    }
    setOpen((p) => !p);
  };

  return (
    <div className="export-menu-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className="export-menu-trigger"
        onClick={handleToggle}
        aria-expanded={open}
        aria-haspopup="menu"
        title={isArabic ? "تصدير البيانات (Excel / CSV / JSON / PDF)" : "Export data (Excel / CSV / JSON / PDF)"}
      >
        <i className="fa-solid fa-download" aria-hidden="true" />
        <span>{isArabic ? "تصدير" : "Export"}</span>
        <i className={`fa-solid fa-chevron-${open ? "up" : "down"}`} style={{ fontSize: "0.7rem" }} aria-hidden="true" />
      </button>

      {open && hasRows && (
        <div className="export-menu-dropdown" role="menu">
          <button
            type="button"
            className="export-menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              exportRowsToExcel(rows, fileName, { sheetName: title, isArabic });
            }}
          >
            <i className="fa-solid fa-file-excel" style={{ color: "#15803d" }} aria-hidden="true" />
            <span>{isArabic ? "تصدير Excel (.xlsx)" : "Export Excel (.xlsx)"}</span>
          </button>

          <button
            type="button"
            className="export-menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              exportRowsToCsv(rows, fileName);
            }}
          >
            <i className="fa-solid fa-file-csv" style={{ color: "#0369a1" }} aria-hidden="true" />
            <span>{isArabic ? "تصدير CSV (عربي)" : "Export CSV (UTF-8)"}</span>
          </button>

          <button
            type="button"
            className="export-menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              exportRowsToJson(rows, fileName);
            }}
          >
            <i className="fa-solid fa-file-code" style={{ color: "#7c3aed" }} aria-hidden="true" />
            <span>{isArabic ? "تصدير JSON" : "Export JSON"}</span>
          </button>

          <button
            type="button"
            className="export-menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              printRowsAsPdf(rows, title, isArabic);
            }}
          >
            <i className="fa-solid fa-file-pdf" style={{ color: "#b91c1c" }} aria-hidden="true" />
            <span>{isArabic ? "طباعة / حفظ PDF" : "Print / Save PDF"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
