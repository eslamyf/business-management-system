import { escapeHtml, getTodayDate, sanitizeSpreadsheetText } from "./formatters";

/**
 * Lazily loads SheetJS (`xlsx`) only when the user actually exports,
 * keeping ~400 KB out of the initial application bundle.
 */
export async function exportStockMovementsToExcel({
  movements,
  isArabic,
  getMovementLabel,
  getQuantityLabel,
  getReferenceLabel,
}) {
  if (!movements || movements.length === 0) return;

  const XLSX = await import("xlsx");

  const excelData = movements.map((movement) => ({
    [isArabic ? "المنتج" : "Product"]: sanitizeSpreadsheetText(
      movement.productName || "-"
    ),
    [isArabic ? "نوع الحركة" : "Movement"]: sanitizeSpreadsheetText(
      getMovementLabel(movement)
    ),
    [isArabic ? "الكمية" : "Quantity"]: getQuantityLabel(movement),
    [isArabic ? "قبل الحركة" : "Before"]: Number(movement.stockBefore || 0),
    [isArabic ? "بعد الحركة" : "After"]: Number(movement.stockAfter || 0),
    [isArabic ? "المرجع" : "Reference"]: sanitizeSpreadsheetText(
      getReferenceLabel(movement)
    ),
    [isArabic ? "التاريخ" : "Date"]: movement.date || "-",
  }));

  const worksheet = XLSX.utils.json_to_sheet(excelData);
  const workbook = XLSX.utils.book_new();

  worksheet["!views"] = [
    {
      rightToLeft: isArabic,
      showGridLines: false,
    },
  ];

  worksheet["!cols"] = [
    { wch: 25 },
    { wch: 22 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 22 },
    { wch: 18 },
  ];

  XLSX.utils.book_append_sheet(
    workbook,
    worksheet,
    isArabic ? "حركات المخزون" : "Stock Movements"
  );

  XLSX.writeFile(
    workbook,
    `NEXORA-Stock-Movements-${getTodayDate()}.xlsx`
  );
}

/**
 * Generic lazy Excel exporter with spreadsheet formula-injection sanitization.
 */
export async function exportRowsToExcel(rows, fileName = "NEXORA-Report", options = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const { sheetName = "Report", isArabic = true } = options;
  const XLSX = await import("xlsx");

  const sanitized = rows.map((row) => {
    const out = {};
    for (const [k, v] of Object.entries(row)) {
      out[k] = typeof v === "string" ? sanitizeSpreadsheetText(v) : v;
    }
    return out;
  });

  const worksheet = XLSX.utils.json_to_sheet(sanitized);
  worksheet["!views"] = [{ rightToLeft: isArabic }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${fileName}-${getTodayDate()}.xlsx`);
}


/**
 * Exports rows as UTF-8 BOM CSV (so Arabic renders properly in Microsoft Excel).
 */
export function exportRowsToCsv(rows, fileName = "NEXORA-Report") {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escapeCsv = (val) => {
    const str = typeof val === "string" ? sanitizeSpreadsheetText(val) : String(val ?? "");
    return `"${str.replace(/"/g, '""')}"`;
  };
  const lines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(",")),
  ];
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileName}-${getTodayDate()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports rows as formatted JSON file.
 */
export function exportRowsToJson(rows, fileName = "NEXORA-Report") {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const blob = new Blob([JSON.stringify(rows, null, 2)], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileName}-${getTodayDate()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Opens a clean print/PDF table report for any array of rows.
 */
export function printRowsAsPdf(rows, title = "NEXORA Report", isArabic = true) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const thHtml = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("");
  const bodyHtml = rows
    .map(
      (r) =>
        `<tr>${headers.map((h) => `<td>${escapeHtml(r[h] ?? "—")}</td>`).join("")}</tr>`
    )
    .join("");

  const html = `<!doctype html>
<html lang="${isArabic ? "ar" : "en"}" dir="${isArabic ? "rtl" : "ltr"}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: 'Cairo', Tahoma, Arial, sans-serif; color: #0f172a; margin: 24px; }
    h1 { color: #1e3a8a; font-size: 20px; margin-bottom: 4px; }
    .date { color: #64748b; font-size: 12px; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: ${isArabic ? "right" : "left"}; }
    th { background: #1e3a8a; color: #fff; }
    tr:nth-child(even) td { background: #f8fafc; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <div class="date">${isArabic ? "تاريخ الطباعة:" : "Printed:"} ${escapeHtml(getTodayDate())}</div>
  <table><thead><tr>${thHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>
  <script>window.onload = () => window.print();</script>
</body>
</html>`;

  const win = window.open("", "_blank", "width=960,height=700");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
