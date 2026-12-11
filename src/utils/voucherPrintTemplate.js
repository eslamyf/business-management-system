import { escapeHtml } from "./formatters";

const VOUCHER_TITLE = {
  PAYMENT: { ar: "سند صرف", en: "Payment Voucher" },
  RECEIPT: { ar: "سند قبض", en: "Receipt Voucher" },
  TRANSFER: { ar: "سند تحويل داخلي", en: "Internal Transfer Voucher" },
};

const METHOD_LABEL = {
  CASH: "نقدًا / Cash",
  CHECK: "شيك / Check",
  BANK_TRANSFER: "تحويل بنكي / Bank Transfer",
  VISA: "فيزا / Visa POS",
  INSTAPAY: "InstaPay",
  WALLET: "محفظة إلكترونية / E-Wallet",
  FAWRY: "فوري / Fawry",
};

export function openVoucherPrintWindow(voucher, company = {}) {
  const titleObj = VOUCHER_TITLE[voucher.voucherType] || VOUCHER_TITLE.PAYMENT;
  const isPayment = voucher.voucherType !== "RECEIPT";
  const treasuryName =
    voucher.treasuryAccountId?.nameAr ||
    voucher.treasuryAccountId?.nameEn ||
    "الخزينة / البنك";

  const rowsHtml = (voucher.lines || [])
    .map((line, idx) => {
      const amt = Number(line.amount || 0).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      return `
        <tr>
          <td>${idx + 1}</td>
          <td>${escapeHtml(line.accountCode)}</td>
          <td>${escapeHtml(line.accountNameAr)} ${line.accountNameEn ? `<br/><small>${escapeHtml(line.accountNameEn)}</small>` : ""}</td>
          <td>${escapeHtml(line.description || voucher.description || "—")}</td>
          <td>${isPayment ? amt : "0.00"}</td>
          <td>${isPayment ? "0.00" : amt}</td>
        </tr>
      `;
    })
    .join("");

  const totalFmt = Number(voucher.totalAmount || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(titleObj.ar)} - ${escapeHtml(voucher.voucherNumber)}</title>
  <style>
    body { font-family: 'Cairo', Tahoma, Arial, sans-serif; color: #0f172a; margin: 24px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 16px; }
    .company-ar { font-size: 20px; font-weight: 700; color: #1e3a8a; }
    .company-en { font-size: 14px; font-weight: 600; color: #334155; }
    .meta { font-size: 12px; color: #475569; line-height: 1.6; }
    .title-bar { text-align: center; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 10px; margin-bottom: 16px; }
    .title-bar h1 { margin: 0; font-size: 20px; color: #1e3a8a; }
    .title-bar p { margin: 2px 0 0; font-size: 13px; color: #334155; }
    .info-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; font-size: 13px; margin-bottom: 16px; background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: right; }
    th { background: #1e3a8a; color: #fff; }
    tfoot td { font-weight: 700; background: #f1f5f9; }
    .tafqeet { background: #f8fafc; border: 1px dashed #94a3b8; border-radius: 8px; padding: 10px 14px; margin-bottom: 18px; font-size: 13px; }
    .signatures { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 28px; text-align: center; font-size: 13px; }
    .sig-box { border-top: 1px solid #64748b; padding-top: 8px; }
    .bank-footer { margin-top: 16px; font-size: 12px; color: #475569; border-top: 1px solid #e2e8f0; padding-top: 10px; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
    .actions { margin-top: 18px; text-align: center; }
    .actions button { padding: 8px 18px; background: #1e3a8a; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-family: inherit; }
    @media print { .actions { display: none; } body { margin: 0; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="company-ar">${escapeHtml(company.nameAr || "NEXORA")}</div>
      <div class="meta">
        الرقم الضريبي: ${escapeHtml(company.taxRegistrationNumber || "—")} | السجل التجاري: ${escapeHtml(company.commercialRegister || "—")}<br/>
        ${escapeHtml(company.phone || "")} ${company.email ? `· ${escapeHtml(company.email)}` : ""}
      </div>
    </div>
    <div style="text-align: left;" dir="ltr">
      <div class="company-en">${escapeHtml(company.nameEn || "NEXORA ERP")}</div>
      <div class="meta">
        Tax ID: ${escapeHtml(company.taxRegistrationNumber || "—")}<br/>
        Currency: ${escapeHtml(voucher.currency || "EGP")}
      </div>
    </div>
  </div>

  <div class="title-bar">
    <h1>${escapeHtml(titleObj.ar)} — ${escapeHtml(titleObj.en)}</h1>
    <p>رقم السند / Voucher #: <strong>${escapeHtml(voucher.voucherNumber)}</strong></p>
  </div>

  <div class="info-grid">
    <div><strong>التاريخ / Date:</strong> ${escapeHtml(String(voucher.voucherDate || "").slice(0, 10))}</div>
    <div><strong>طريقة الدفع / Method:</strong> ${escapeHtml(METHOD_LABEL[voucher.paymentMethod] || voucher.paymentMethod)}</div>
    <div><strong>الصندوق / البنك:</strong> ${escapeHtml(treasuryName)}</div>
    <div><strong>المستفيد / الطرف:</strong> ${escapeHtml(voucher.beneficiaryName || "—")}</div>
    <div><strong>رقم الشيك / المرجع:</strong> ${escapeHtml(voucher.checkNumber || voucher.bankReference || "—")}</div>
    <div><strong>تاريخ الاستحقاق:</strong> ${escapeHtml(voucher.checkDueDate ? String(voucher.checkDueDate).slice(0, 10) : "—")}</div>
  </div>

  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>رقم الحساب / Code</th>
        <th>اسم الحساب / Account</th>
        <th>البيان / Description</th>
        <th>مدين / Debit</th>
        <th>دائن / Credit</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      <tr>
        <td>${(voucher.lines || []).length + 1}</td>
        <td>—</td>
        <td>${escapeHtml(treasuryName)}</td>
        <td>${escapeHtml(voucher.description || titleObj.ar)}</td>
        <td>${isPayment ? "0.00" : totalFmt}</td>
        <td>${isPayment ? totalFmt : "0.00"}</td>
      </tr>
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4">الإجمالي / Total (${escapeHtml(voucher.currency || "EGP")})</td>
        <td>${totalFmt}</td>
        <td>${totalFmt}</td>
      </tr>
    </tfoot>
  </table>

  <div class="tafqeet">
    <div><strong>المبلغ بالحروف:</strong> ${escapeHtml(voucher.amountInWordsAr || "")}</div>
    <div dir="ltr" style="margin-top:4px; color:#475569;"><strong>In Words:</strong> ${escapeHtml(voucher.amountInWordsEn || "")}</div>
  </div>

  <div class="signatures">
    <div class="sig-box">المحاسب / Accountant</div>
    <div class="sig-box">المستلم / Receiver</div>
    <div class="sig-box">المدير العام / General Manager</div>
  </div>

  <div class="bank-footer">
    <div><strong>بنك المستفيد:</strong> ${escapeHtml(voucher.beneficiaryBankName || "—")}</div>
    <div><strong>IBAN:</strong> ${escapeHtml(voucher.beneficiaryIban || "—")}</div>
    <div><strong>أُعدّ بواسطة:</strong> ${escapeHtml(voucher.createdByName || "System")}</div>
  </div>

  <div class="actions">
    <button onclick="window.print()">طباعة / حفظ PDF</button>
  </div>
</body>
</html>`;

  const win = window.open("", "_blank", "width=920,height=720");
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
