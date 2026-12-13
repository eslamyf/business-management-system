import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  escapeHtml,
  formatCurrencyEGP,
  formatDisplayDate,
  formatLocalizedMoney,
  generateNumericId,
  generatePrefixedId,
  sanitizeSpreadsheetText,
} from "./formatters.js";

describe("formatters utilities", () => {
  it("generates strictly increasing numeric IDs without same-ms collisions", () => {
    const id1 = generateNumericId();
    const id2 = generateNumericId();
    const id3 = generateNumericId();

    assert.ok(id2 > id1);
    assert.ok(id3 > id2);
  });

  it("generates unique prefixed IDs", () => {
    const a = generatePrefixedId("RET");
    const b = generatePrefixedId("RET");

    assert.ok(a.startsWith("RET-"));
    assert.ok(b.startsWith("RET-"));
    assert.notEqual(a, b);
  });

  it("escapes HTML special characters against XSS", () => {
    const malicious = `<script>alert("xss") & 'test'</script>`;
    const escaped = escapeHtml(malicious);

    assert.equal(
      escaped,
      "&lt;script&gt;alert(&quot;xss&quot;) &amp; &#39;test&#39;&lt;/script&gt;"
    );
  });

  it("neutralizes spreadsheet formula injection in text fields", () => {
    assert.equal(sanitizeSpreadsheetText("=SUM(A1:A5)"), "'=SUM(A1:A5)");
    assert.equal(sanitizeSpreadsheetText("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
    assert.equal(sanitizeSpreadsheetText("@SUM(1+1)"), "'@SUM(1+1)");
    assert.equal(sanitizeSpreadsheetText("Laptop Pro"), "Laptop Pro");
  });

  it("formats EGP currency and localized money cleanly", () => {
    assert.equal(formatCurrencyEGP(1250), "1,250.00 EGP");
    assert.equal(formatCurrencyEGP(0), "0.00 EGP");
    assert.equal(formatLocalizedMoney(500, true), "500 ج.م");
    assert.equal(formatLocalizedMoney(500, false), "500 EGP");
  });

  it("handles empty and invalid display dates gracefully", () => {
    assert.equal(formatDisplayDate("", false), "—");
    assert.equal(formatDisplayDate("invalid-date", false), "invalid-date");
    assert.ok(formatDisplayDate("2026-05-15", false).includes("2026"));
  });
});
