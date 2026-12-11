import { escapeHtml } from "./formatters";

const DOC_TITLES = {
  TAX_INVOICE: { ar: "فاتورة مبيعات ضريبية", en: "Tax Sales Invoice" },
  SERVICE_INVOICE: { ar: "فاتورة خدمات ضريبية", en: "Service Tax Invoice" },
  POS_RECEIPT: { ar: "إيصال نقطة بيع (POS)", en: "POS Sales Receipt" },
  QUOTATION: { ar: "عرض سعر", en: "Sales Quotation" },
  SALES_ORDER: { ar: "أمر بيع", en: "Sales Order" },
  CREDIT_NOTE: { ar: "إشعار دائن (مرتجع مبيعات)", en: "Credit Note" },
  DEBIT_NOTE: { ar: "إشعار مدين", en: "Debit Note" },
};

function fmt(val) {
  return Number(val || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function openTaxInvoicePrintWindow(doc, company = {}) {
  const titleObj = DOC_TITLES[doc.documentType] || DOC_TITLES.TAX_INVOICE;

  const linesHtml = (doc.lines || [])
    .map(
      (l, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${escapeHtml(l.itemCode || "—")}</td>
        <td>${escapeHtml(l.description)}</td>
        <td>${escapeHtml(l.unitNameAr || l.unitCode || "قطعة")}</td>
        <td>${escapeHtml(l.quantity)}</td>
        <td>${escapeHtml(l.bonusQuantity || 0)}</td>
        <td>${fmt(l.unitPrice)}</td>
        <td>${fmt(l.grossAmount)}</td>
        <td>${fmt(l.discountAmount)}</td>
        <td>${fmt(l.vatAmount)} (${escapeHtml(l.vatRate)}%)</td>
        <td style="font-weight:700">${fmt(l.lineTotal)}</td>
      </tr>
    `
    )
    .join("");

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(titleObj.ar)} - ${escapeHtml(doc.invoiceNumber)}</title>
  <style>
    body { font-family: 'Cairo', Tahoma, Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 13px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 14px; }
    .brand-ar { font-size: 20px; font-weight: 700; color: #1e3a8a; }
    .brand-en { font-size: 14px; font-weight: 600; color: #334155; }
    .title-bar { text-align: center; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 10px; margin-bottom: 14px; }
    .title-bar h1 { margin: 0; font-size: 19px; color: #1e3a8a; }
    .meta-strip { display: flex; justify-content: space-around; background: #1e3a8a; color: #fff; padding: 8px 12px; border-radius: 6px; margin-bottom: 14px; font-weight: 600; }
    .customer-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-bottom: 14px; line-height: 1.7; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: right; }
    th { background: #1e3a8a; color: #fff; }
    .totals-box { display: grid; grid-template-columns: 1.5fr 1fr; gap: 14px; margin-bottom: 14px; }
    .tafqeet { background: #f8fafc; border: 1px dashed #94a3b8; border-radius: 8px; padding: 12px; line-height: 1.8; }
    .summary-table td { padding: 6px 10px; }
    .grand-row { background: #eff6ff; font-weight: 700; font-size: 14px; color: #1e3a8a; }
    .eta-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 12px; font-size: 12px; color: #475569; display: flex; justify-content: space-between; align-items: center; }
    .actions { text-align: center; margin-top: 16px; }
    .actions button { padding: 8px 20px; background: #1e3a8a; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-family: inherit; }
    @media print { .actions { display: none; } body { margin: 0; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand-ar">${escapeHtml(company.nameAr || "NEXORA")}</div>
      <div>الرقم الضريبي: ${escapeHtml(company.taxRegistrationNumber || "—")} | سجل تجاري: ${escapeHtml(company.commercialRegister || "—")}</div>
      <div>${escapeHtml(company.phone || "")} ${company.email ? `· ${escapeHtml(company.email)}` : ""}</div>
    </div>
    <div dir="ltr" style="text-align:left;">
      <div class="brand-en">${escapeHtml(company.nameEn || "NEXORA ERP")}</div>
      <div>ETA E-Invoicing Ready</div>
      <div>Currency: ${escapeHtml(doc.currency || "EGP")}</div>
    </div>
  </div>

  <div class="title-bar">
    <h1>${escapeHtml(titleObj.ar)} — ${escapeHtml(titleObj.en)}</h1>
  </div>

  <div class="meta-strip">
    <span>الرقم الضريبي: ${escapeHtml(company.taxRegistrationNumber || "—")}</span>
    <span>رقم المستند: ${escapeHtml(doc.invoiceNumber)}</span>
    <span>طريقة الدفع: ${escapeHtml(doc.paymentType)}</span>
  </div>

  <div class="customer-grid">
    <div>
      <div><strong>اسم العميل:</strong> ${escapeHtml(doc.customerName)}</div>
      <div><strong>نوع العميل:</strong> ${escapeHtml(doc.customerType)}</div>
      <div><strong>الرقم الضريبي:</strong> ${escapeHtml(doc.customerTaxNumber || "—")}</div>
    </div>
    <div>
      <div><strong>الرقم القومي:</strong> ${escapeHtml(doc.customerNationalId || "—")}</div>
      <div><strong>العنوان:</strong> ${escapeHtml(doc.customerAddress || "—")}</div>
      <div><strong>المندوب:</strong> ${escapeHtml(doc.salesRepName || "—")}</div>
    </div>
    <div>
      <div><strong>التاريخ:</strong> ${escapeHtml(String(doc.invoiceDate || "").slice(0, 10))}</div>
      <div><strong>تاريخ الاستحقاق:</strong> ${escapeHtml(String(doc.dueDate || doc.invoiceDate || "").slice(0, 10))}</div>
      <div><strong>مرجع المتجر / ملاحظات:</strong> ${escapeHtml(doc.ecommerceOrderRef || doc.notes || "—")}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>الكود</th>
        <th>البيان / الصنف</th>
        <th>الوحدة</th>
        <th>الكمية</th>
        <th>بونص</th>
        <th>السعر</th>
        <th>الإجمالي</th>
        <th>الخصم</th>
        <th>الضريبة</th>
        <th>الصافي</th>
      </tr>
    </thead>
    <tbody>${linesHtml}</tbody>
  </table>

  <div class="totals-box">
    <div class="tafqeet">
      <div><strong>الإجمالي بالحروف (عربي):</strong><br/>${escapeHtml(doc.amountInWordsAr || "")}</div>
      <div dir="ltr" style="margin-top:8px; color:#475569;"><strong>In Words (EN):</strong><br/>${escapeHtml(doc.amountInWordsEn || "")}</div>
      <div style="margin-top:8px;"><strong>عدد الأصناف:</strong> ${(doc.lines || []).length} | <strong>أُعدّ بواسطة:</strong> ${escapeHtml(doc.createdByName || "System")}</div>
    </div>
    <table class="summary-table" style="margin:0;">
      <tr><td>المجموع / Subtotal</td><td>${fmt(doc.subtotal)}</td></tr>
      <tr><td>الخصم / Discount</td><td>${fmt(doc.discountTotal)}</td></tr>
      <tr><td>الخاضع للضريبة / Taxable</td><td>${fmt(doc.taxableTotal)}</td></tr>
      <tr><td>ضريبة القيمة المضافة / VAT</td><td>${fmt(doc.vatTotal)}</td></tr>
      <tr class="grand-row"><td>الإجمالي النهائي / Grand Total</td><td>${fmt(doc.grandTotal)} ${escapeHtml(doc.currency || "EGP")}</td></tr>
    </table>
  </div>

  <div class="eta-box">
    <div><strong>حالة الفاتورة الإلكترونية (ETA):</strong> ${escapeHtml(doc.etaStatus || "NOT_SUBMITTED")}</div>
    <div><strong>ETA UUID:</strong> ${escapeHtml(doc.etaUuid || "Pending Submission")}</div>
  </div>

  <div class="actions">
    <button onclick="window.print()">طباعة / حفظ PDF</button>
  </div>
</body>
</html>`;

  const win = window.open("", "_blank", "width=980,height=760");
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
