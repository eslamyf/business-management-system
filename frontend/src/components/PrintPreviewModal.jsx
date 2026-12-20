import { useCallback, useEffect, useState } from "react";
import { MessageCircle, Printer, X } from "lucide-react";
import { useAuth } from "../context/authContext";
import { useData } from "../context/dataContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { escapeHtml, formatLocalizedMoney } from "../utils/formatters";

/**
 * Enterprise A4 Print & Document Preview Modal
 * Supports Sales Invoices, Purchase Invoices, and Expense Payment Vouchers.
 *
 * documentData shape:
 * {
 *   kind: "sale" | "purchase" | "voucher",
 *   titleAr: string,
 *   titleEn: string,
 *   number: string,
 *   date: string,
 *   statusLabel: string,
 *   partyLabelAr: string,
 *   partyLabelEn: string,
 *   partyName: string,
 *   partyMeta?: string,
 *   columns: Array<{ key: string, labelAr: string, labelEn: string }>,
 *   rows: Array<Record<string, string | number>>,
 *   totalAmount: number,
 *   notes?: string,
 * }
 */
export default function PrintPreviewModal({ documentData, onClose }) {
  const { language } = useLanguage();
  const { user } = useAuth();
  const { settings } = useData();
  const { showToast } = useToast();
  const ar = language === "ar";

  const [zoom, setZoom] = useState(100);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const siteUrl = typeof window !== "undefined" ? window.location.origin : "";
  const safeNumber =
    documentData?.number && !String(documentData.number).toUpperCase().includes("UNDEFINED") && String(documentData.number).toUpperCase() !== "NDEFINED"
      ? String(documentData.number)
      : "—";

  useEffect(() => {
    if (!documentData || !siteUrl) return undefined;
    let active = true;
    import("qrcode")
      .then((QRCode) =>
        QRCode.toDataURL(siteUrl, {
          width: 120,
          margin: 1,
          color: { dark: "#0f172a", light: "#ffffff" },
        })
      )
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [documentData, siteUrl]);

  const companyAr = settings?.companyName || "شركة ميزان للأعمال";
  const companyEn = settings?.companyNameEn || "MIZAN BUSINESS EST.";
  const slogan = settings?.slogan || (ar ? "دقة .. التزام .. وضوح في الحسابات" : "Precision & Financial Clarity");
  const currencyLabel = ar
    ? (settings?.currency === "EGP" || !settings?.currency ? "ج.م" : settings.currency)
    : (settings?.currency || "EGP");

  const handlePrint = useCallback(() => {
    if (!documentData) return;

    const dir = ar ? "rtl" : "ltr";
    const docTitle = ar ? documentData.titleAr : documentData.titleEn;

    const headerCells = documentData.columns
      .map((col) => `<th>${escapeHtml(ar ? col.labelAr : col.labelEn)}</th>`)
      .join("");

    const bodyRows = documentData.rows
      .map(
        (row) =>
          `<tr>${documentData.columns
            .map((col) => `<td>${escapeHtml(String(row[col.key] ?? "—"))}</td>`)
            .join("")}</tr>`
      )
      .join("");

    const totalFormatted = formatLocalizedMoney(documentData.totalAmount, ar);

    const html = `<!DOCTYPE html>
<html lang="${ar ? "ar" : "en"}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(docTitle)} - ${escapeHtml(documentData.number)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    @page { size: auto; margin: 12mm; }
    body {
      margin: 0;
      font-family: "Cairo", Tahoma, Arial, sans-serif;
      color: #182322;
      background: #fff;
      direction: ${dir};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet { padding: 8px; }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #d7e0e5;
      padding-bottom: 14px;
      margin-bottom: 16px;
      gap: 16px;
    }
    .comp { font-size: 12px; line-height: 1.7; }
    .comp strong { display: block; font-size: 15px; }
    .comp.en { direction: ltr; text-align: right; }
    .emblem {
      text-align: center;
      font-weight: 800;
      color: #1769ff;
      font-size: 13px;
    }
    .meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 14px;
      font-size: 13px;
    }
    .meta h2 { margin: 0; font-size: 17px; }
    .party {
      display: flex;
      justify-content: space-between;
      background: #f6f8fa;
      border: 1px solid #e3e8ee;
      border-radius: 4px;
      padding: 8px 12px;
      margin-bottom: 14px;
      font-size: 12.5px;
    }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 11px; margin-bottom: 18px; }
    th {
      background: #f1f4f6;
      border: 1px solid #dce3e8;
      padding: 6px 6px;
      font-weight: 800;
      word-break: break-word;
    }
    td {
      border: 1px solid #e4e9ee;
      padding: 6px 6px;
      text-align: center;
      word-break: break-word;
    }
    tfoot td {
      background: #f4f6f8;
      font-weight: 800;
      font-size: 12.5px;
    }
    .qr-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-top: 18px;
      padding: 10px 12px;
      border: 1px solid #e3e8ee;
      border-radius: 6px;
      background: #fafbfc;
      font-size: 11px;
    }
    .qr-footer img { display: block; width: 78px; height: 78px; }
    .signs {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
      margin-top: 32px;
      padding-top: 14px;
      border-top: 1px dashed #cfd8df;
      text-align: center;
      font-size: 12px;
    }
    .signs strong { display: block; margin-bottom: 8px; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div class="comp">
        <strong>${escapeHtml(companyAr)}</strong>
        <div>${escapeHtml(slogan)}</div>
      </div>
      <div class="emblem">MIZAN ERP</div>
      <div class="comp en">
        <strong>${escapeHtml(companyEn)}</strong>
        <div>${escapeHtml(settings?.currency || "EGP")}</div>
      </div>
    </div>
    <div class="meta">
      <div><strong>${ar ? "التاريخ:" : "Date:"}</strong> ${escapeHtml(documentData.date)}</div>
      <h2>${escapeHtml(docTitle)} ${ar ? "رقم:" : "#"} ${escapeHtml(safeNumber)}</h2>
      <div><strong>${ar ? "الحالة:" : "Status:"}</strong> ${escapeHtml(documentData.statusLabel)}</div>
    </div>
    <div class="party">
      <div><strong>${escapeHtml(ar ? documentData.partyLabelAr : documentData.partyLabelEn)}:</strong> ${escapeHtml(documentData.partyName)}</div>
      ${documentData.partyMeta ? `<div>${escapeHtml(documentData.partyMeta)}</div>` : ""}
    </div>
    <table>
      <thead><tr>${headerCells}</tr></thead>
      <tbody>${bodyRows}</tbody>
      <tfoot>
        <tr>
          <td colspan="${Math.max(1, documentData.columns.length - 1)}">${ar ? "الإجمالي النهائي" : "Grand Total"}</td>
          <td>${escapeHtml(totalFormatted)}</td>
        </tr>
      </tfoot>
    </table>
    <div class="signs">
      <div><strong>${ar ? "إعداد" : "Prepared By"}</strong><span>${escapeHtml(user?.name || "—")}</span></div>
      <div><strong>${ar ? "المحاسب" : "Accountant"}</strong><span>—</span></div>
      <div><strong>${ar ? "المستلم" : "Recipient"}</strong><span>—</span></div>
      <div><strong>${ar ? "المدير" : "General Manager"}</strong><span>—</span></div>
    </div>
    ${
      qrDataUrl
        ? `<div class="qr-footer">
      <div>
        <strong>${ar ? "امسح الرمز لفتح الموقع الحالي" : "Scan to open current website"}</strong>
        <div style="direction:ltr;text-align:${ar ? "right" : "left"};color:#475569;margin-top:2px;">${escapeHtml(siteUrl)}</div>
      </div>
      <img src="${qrDataUrl}" alt="QR" />
    </div>`
        : ""
    }
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`;

    const win = window.open("", "_blank", "width=920,height=780");
    if (!win) {
      showToast(
        ar ? "لو سمحت اسمح بفتح النوافذ المنبثقة عشان تقدر تطبع." : "Allow pop-ups to print this document.",
        "error"
      );
      return;
    }
    try {
      win.opener = null;
    } catch {
      // ignore
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }, [documentData, ar, companyAr, companyEn, slogan, settings?.currency, user?.name, showToast, qrDataUrl, safeNumber, siteUrl]);

  const handleExportExcel = useCallback(async () => {
    if (!documentData) return;
    try {
      const XLSX = await import("xlsx");
      const sheetRows = documentData.rows.map((row) => {
        const mapped = {};
        for (const col of documentData.columns) {
          mapped[ar ? col.labelAr : col.labelEn] = row[col.key] ?? "";
        }
        return mapped;
      });
      const ws = XLSX.utils.json_to_sheet(sheetRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Document");
      XLSX.writeFile(wb, `Mizan-${documentData.kind}-${documentData.number}.xlsx`);
      showToast(ar ? "تم تصدير ملف Excel بنجاح" : "Excel exported successfully", "success");
    } catch {
      showToast(ar ? "مش قادرين نصدر الملف دلوقتي" : "Failed to export Excel", "error");
    }
  }, [documentData, ar, showToast]);

  const handleShareWhatsApp = useCallback(() => {
    if (!documentData) return;
    const title = ar ? documentData.titleAr : documentData.titleEn;
    const totalStr = formatLocalizedMoney(documentData.totalAmount, ar);
    const lines = [
      `${companyAr} (${companyEn})`,
      `${title} #${documentData.number}`,
      `${ar ? "التاريخ" : "Date"}: ${documentData.date}`,
      `${ar ? documentData.partyLabelAr : documentData.partyLabelEn}: ${documentData.partyName}`,
      `${ar ? "الإجمالي" : "Total"}: ${totalStr}`,
    ];
    const url = `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }, [documentData, ar, companyAr, companyEn]);

  useEffect(() => {
    if (!documentData) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key.toLowerCase() === "p" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handlePrint();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [documentData, onClose, handlePrint]);

  if (!documentData) return null;

  const docTitle = ar ? documentData.titleAr : documentData.titleEn;
  const totalFormatted = formatLocalizedMoney(documentData.totalAmount, ar);

  return (
    <div
      className="erp-preview-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={docTitle}
      dir={ar ? "rtl" : "ltr"}
    >
      {/* Top Dark Slate Header */}
      <div className="erp-preview-topbar">
        <div className="erp-preview-controls">
          <button type="button" className="erp-preview-btn-dark" onClick={onClose}>
            <X size={18} aria-hidden="true" />
            <span>{ar ? "إغلاق" : "Close"}</span>
            <kbd>Esc</kbd>
          </button>

          <div className="erp-preview-zoom">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(60, z - 10))}
              aria-label={ar ? "تصغير" : "Zoom out"}
            >
              -
            </button>
            <span>{zoom}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(140, z + 10))}
              aria-label={ar ? "تكبير" : "Zoom in"}
            >
              +
            </button>
          </div>
        </div>

        <div className="erp-preview-title">
          <div>
            <strong>
              {docTitle} | {ar ? "ميزان" : "Mizan ERP"}
            </strong>
            <small>{companyAr}</small>
          </div>
        </div>
      </div>

      {/* Centered A4 Paper Sheet */}
      <div className="erp-preview-stage" onClick={onClose}>
        <div
          className="erp-a4-sheet"
          style={{ transform: `scale(${zoom / 100})` }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="erp-sheet-header">
            <div className="erp-sheet-company-ar">
              <strong>{companyAr}</strong>
              <div>{slogan}</div>
              <div>
                {ar ? "العملة:" : "Currency:"} {currencyLabel}
              </div>
            </div>

            <div className="erp-sheet-emblem">
              <svg viewBox="0 0 60 60" width="44" height="44" aria-hidden="true">
                <rect x="4" y="4" width="52" height="52" rx="12" fill="#1769ff" />
                <path
                  d="M16 42 V20 L30 33 L44 20 V42"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="4.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M16 14 H44"
                  fill="none"
                  stroke="#bfdbfe"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </svg>
              <span>MIZAN</span>
            </div>

            <div className="erp-sheet-company-en">
              <strong>{companyEn}</strong>
              <div>Mizan Business Management</div>
              <div>Doc #{documentData.number}</div>
            </div>
          </div>

          <div className="erp-sheet-doc-meta">
            <div className="erp-sheet-doc-dates">
              <div>
                <strong>{ar ? "التاريخ:" : "Date:"}</strong> {documentData.date}
              </div>
              <div>
                <strong>{ar ? "الحالة:" : "Status:"}</strong> {documentData.statusLabel}
              </div>
            </div>

            <div className="erp-sheet-doc-title">
              {docTitle} {ar ? "رقم:" : "#"} {safeNumber}
            </div>

            {qrDataUrl ? (
              <div style={{ textAlign: "center", minWidth: "90px" }}>
                <img
                  src={qrDataUrl}
                  alt={ar ? "باركود الموقع الحالي" : "Current site QR code"}
                  width="76"
                  height="76"
                  style={{ display: "block", margin: "0 auto", borderRadius: "4px", border: "1px solid #e2e8f0" }}
                />
                <div style={{ fontSize: "9px", color: "#64748b", marginTop: "2px", direction: "ltr" }}>
                  {ar ? "امسح للموقع" : "Scan URL"}
                </div>
              </div>
            ) : (
              <div style={{ minWidth: "90px" }} />
            )}
          </div>

          <div className="erp-sheet-party-row">
            <div>
              <strong>{ar ? documentData.partyLabelAr : documentData.partyLabelEn}: </strong>
              <span>{documentData.partyName}</span>
            </div>
            {documentData.partyMeta && (
              <div>
                <strong>{ar ? "تفاصيل إضافية:" : "Reference:"} </strong>
                <span>{documentData.partyMeta}</span>
              </div>
            )}
          </div>

          <table className="erp-sheet-table">
            <thead>
              <tr>
                {documentData.columns.map((col) => (
                  <th key={col.key}>{ar ? col.labelAr : col.labelEn}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {documentData.rows.map((row, idx) => (
                <tr key={idx}>
                  {documentData.columns.map((col) => (
                    <td key={col.key}>{row[col.key] ?? "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={Math.max(1, documentData.columns.length - 1)}>
                  {ar ? "الإجمالي النهائي" : "Grand Total"}
                </td>
                <td>{totalFormatted}</td>
              </tr>
            </tfoot>
          </table>

          {documentData.notes && (
            <div
              style={{
                fontSize: "12px",
                color: "#4e5d5b",
                background: "#f8fafb",
                border: "1px solid #e3e8ee",
                borderRadius: "4px",
                padding: "8px 12px",
                marginBottom: "18px",
              }}
            >
              <strong>{ar ? "ملاحظات:" : "Notes:"} </strong>
              {documentData.notes}
            </div>
          )}

          <div className="erp-sheet-signatures">
            <div>
              <strong>{ar ? "إعداد" : "Prepared By"}</strong>
              <span>{user?.name || "—"}</span>
            </div>
            <div>
              <strong>{ar ? "المحاسب" : "Accountant"}</strong>
              <span>—</span>
            </div>
            <div>
              <strong>{ar ? "المستلم" : "Recipient"}</strong>
              <span>—</span>
            </div>
            <div>
              <strong>{ar ? "المدير" : "General Manager"}</strong>
              <span>—</span>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Bottom Action Dock */}
      <div className="erp-preview-dock">
        <button type="button" className="erp-dock-btn primary" onClick={handlePrint}>
          <Printer size={16} aria-hidden="true" />
          <span>{ar ? "طباعة" : "Print"}</span>
          <kbd style={{ background: "rgba(255,255,255,0.2)", padding: "1px 5px", borderRadius: "3px", fontSize: "10px" }}>
            P
          </kbd>
        </button>

        <button type="button" className="erp-dock-btn" onClick={handlePrint}>
          <span>PDF</span>
          <span className="erp-dock-tag pdf">PDF</span>
        </button>

        <button type="button" className="erp-dock-btn" onClick={handleExportExcel}>
          <span>Excel</span>
          <span className="erp-dock-tag xls">X</span>
        </button>

        <button type="button" className="erp-dock-btn" onClick={handleShareWhatsApp}>
          <MessageCircle size={16} aria-hidden="true" />
          <span>WhatsApp</span>
        </button>
      </div>
    </div>
  );
}
