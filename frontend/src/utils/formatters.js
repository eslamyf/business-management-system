let lastGeneratedTimestamp = 0;

/**
 * Generates a collision-resistant numeric ID while preserving
 * the timestamp-based numeric format expected across invoices and records.
 */
export function generateNumericId() {
  const now = Date.now();
  lastGeneratedTimestamp = now > lastGeneratedTimestamp ? now : lastGeneratedTimestamp + 1;
  return lastGeneratedTimestamp;
}

/**
 * Generates a collision-resistant prefixed string ID (e.g., RET-..., ADJ-...).
 */
export function generatePrefixedId(prefix) {
  return `${prefix}-${generateNumericId()}`;
}

/**
 * Returns today's local date in YYYY-MM-DD format.
 */
export function getTodayDate() {
  return new Date().toLocaleDateString("en-CA");
}

/**
 * Returns the current local year-month in YYYY-MM format.
 */
export function getCurrentMonth() {
  return getTodayDate().slice(0, 7);
}

function toNumericValue(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "object") {
    if (value.$numberDecimal !== undefined) return Number(value.$numberDecimal) || 0;
    return Number(String(value)) || 0;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Formats an amount with 2 decimal places in EGP (used in invoices & sales/purchases).
 */
export function formatCurrencyEGP(amount) {
  return `${toNumericValue(amount).toLocaleString("en-EG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} EGP`;
}

/**
 * Formats a localized money string (ج.م / EGP).
 */
export function formatLocalizedMoney(value, isArabic, { minDecimals = 0, maxDecimals = 2 } = {}) {
  return `${toNumericValue(value).toLocaleString("en-US", {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  })} ${isArabic ? "ج.م" : "EGP"}`;
}

/**
 * Formats a YYYY-MM-DD date string for display in Arabic or English.
 */
export function formatDisplayDate(value, isArabic) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleDateString(isArabic ? "ar-EG" : "en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Escapes untrusted strings before interpolating into HTML documents (e.g., print invoices).
 */
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) in text cells
 * without altering purely numeric values.
 */
export function sanitizeSpreadsheetText(value) {
  const str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}
