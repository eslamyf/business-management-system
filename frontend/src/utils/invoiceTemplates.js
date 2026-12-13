import { escapeHtml, getTodayDate } from "./formatters";

function formatInvoiceMoney(value) {
  return Number(value || 0).toLocaleString("en-EG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function openPrintWindow(html, width, height) {
  const printWindow = window.open("", "_blank", `width=${width},height=${height}`);

  if (!printWindow) {
    return false;
  }

  // Prevent reverse-tabnabbing on the newly opened print window
  try {
    printWindow.opener = null;
  } catch {
    // Ignore in environments where opener is read-only
  }

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
}

export function printSalesInvoice({ sale, products = [], customers = [], isArabic }) {
  const invoiceNumber = String(sale.id).slice(-6);

  const product = products.find(
    (item) => String(item.id) === String(sale.productId)
  );

  const customer = customers.find(
    (item) => String(item.id) === String(sale.customerId)
  );

  const productName =
    sale.productName || product?.name || sale.description || "-";

  const customerName = sale.customer || customer?.name || "-";
  const customerPhone = customer?.phone || customer?.phoneNumber || "-";

  const qty = Number(sale.quantity || 0);
  const price = Number(sale.unitPrice || 0);
  const amount = Number(sale.amount || qty * price);
  const paid = sale.status === "Paid";
  const date = sale.date || getTodayDate();

  const t = isArabic
    ? {
        invoice: "فاتورة مبيعات",
        sales: "SALES INVOICE",
        date: "التاريخ",
        invoiceNo: "رقم الفاتورة",
        customer: "اسم العميل",
        phone: "رقم الهاتف",
        status: "حالة الفاتورة",
        paid: "مدفوعة",
        pending: "معلقة",
        number: "م",
        product: "اسم المنتج",
        quantity: "الكمية",
        unitPrice: "سعر الوحدة",
        total: "الإجمالي",
        grandTotal: "صافي الإجمالي",
        payment: "حالة السداد:",
        paidMessage: "تم السداد",
        pendingMessage: "لم يتم السداد بعد",
        customerSign: "توقيع العميل",
        managerSign: "توقيع المسؤول",
        thanks: "شكراً لاختياركم",
        brand: "هايبر الرائد",
        slogan: "جودة .. توفير .. دائماً",
        bottom: "معكم دائماً ...",
      }
    : {
        invoice: "SALES INVOICE",
        sales: "SALES INVOICE",
        date: "Date",
        invoiceNo: "Invoice No.",
        customer: "Customer Name",
        phone: "Phone",
        status: "Invoice Status",
        paid: "PAID",
        pending: "PENDING",
        number: "#",
        product: "Product Name",
        quantity: "Quantity",
        unitPrice: "Unit Price",
        total: "Total",
        grandTotal: "Grand Total",
        payment: "Payment Status:",
        paidMessage: "Paid",
        pendingMessage: "Not paid yet",
        customerSign: "Customer Signature",
        managerSign: "Manager Signature",
        thanks: "THANK YOU FOR CHOOSING",
        brand: "HYPER ELRAED",
        slogan: "Quality .. Savings .. Always",
        bottom: "Always with you ...",
      };

  const invoiceHtml = `
  <!DOCTYPE html>
  <html lang="${isArabic ? "ar" : "en"}" dir="${isArabic ? "rtl" : "ltr"}">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <title>Hyper Elraed - ${escapeHtml(invoiceNumber)}</title>

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">

    <style>
      * { box-sizing: border-box; }
      @page { size: A4 portrait; margin: 0; }
      html, body {
        margin: 0;
        padding: 0;
        font-family: "Cairo", Tahoma, Arial, sans-serif;
        color: #18291c;
        background: #fff;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body { direction: ${isArabic ? "rtl" : "ltr"}; }
      .invoice {
        position: relative;
        width: 210mm;
        min-height: 297mm;
        margin: auto;
        padding: 8mm 7mm 9mm;
        overflow: hidden;
        background: radial-gradient(ellipse at 50% 40%, #fff 50%, #f7faf3 100%);
      }
      .top-decoration {
        height: 3mm;
        background: linear-gradient(90deg, #174b27 0%, #38783c 45%, #c9a94c 100%);
        margin-bottom: 4mm;
      }
      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 5mm;
        min-height: 35mm;
        padding: 1mm 2mm 4mm;
        border-bottom: 1px solid #c5d4bd;
      }
      .brand { display: flex; align-items: center; gap: 4mm; }
      .logo { width: 30mm; height: 30mm; object-fit: contain; }
      .brand-name { color: #326b36; font-size: 27pt; font-weight: 900; line-height: 1.4; white-space: nowrap; }
      .brand-en { color: #b38c32; font-size: 16pt; font-weight: 900; letter-spacing: 1px; direction: ltr; }
      .brand-slogan { color: #315b2e; font-size: 11pt; font-weight: 800; white-space: nowrap; }
      .invoice-heading { display: flex; align-items: center; justify-content: center; gap: 3mm; margin: 4mm 0 3mm; }
      .heading-line { flex: 1; height: 1mm; background: linear-gradient(90deg, #24582e, #c7a64c); }
      .heading-title {
        min-width: 88mm;
        padding: 2mm 8mm;
        color: #fff;
        background: linear-gradient(120deg, #174a25, #438047);
        border-radius: 30mm;
        text-align: center;
      }
      .heading-title h1 { margin: 0; font-size: 21pt; font-weight: 900; line-height: 1.4; }
      .heading-title span { display: block; font-size: 13pt; font-weight: 800; direction: ltr; }
      .invoice-info {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 2mm 5mm;
        margin: 3mm 0 5mm;
        padding: 4mm;
        background: #f0f6e9;
        border: 1px solid #c1d4ad;
        border-radius: 3mm;
      }
      .info-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 3mm;
        min-height: 9mm;
        font-size: 11pt;
      }
      .info-item span { color: #315d30; font-weight: 800; white-space: nowrap; }
      .info-item strong { color: #202820; font-weight: 800; overflow-wrap: anywhere; text-align: start; }
      .status { display: inline-block; padding: 1mm 5mm; border-radius: 20mm; font-size: 10pt; font-weight: 900; }
      .paid { color: #34732e; background: #dceccd; }
      .pending { color: #946519; background: #fff0c9; }
      .table-wrap { margin-top: 3mm; overflow: hidden; border: 1px solid #a9c49c; border-radius: 2mm; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      thead { color: #fff; background: linear-gradient(110deg, #286334, #477e43); }
      th {
        padding: 3mm 2mm;
        border-inline-end: 1px solid rgba(255,255,255,.35);
        font-size: 11pt;
        font-weight: 900;
        text-align: center;
      }
      td {
        padding: 4mm 2mm;
        border: 1px solid #d3ddce;
        font-size: 11pt;
        text-align: center;
        overflow-wrap: anywhere;
      }
      td.product { font-weight: 900; }
      td.amount { direction: ltr; white-space: nowrap; }
      .bottom-area {
        display: grid;
        grid-template-columns: 1.1fr 1fr;
        gap: 5mm;
        align-items: center;
        margin-top: 7mm;
      }
      .total-card { overflow: hidden; border: 1px solid #b5cda7; border-radius: 3mm; background: #eff5e8; }
      .total-title { padding: 2mm; color: #315d30; font-size: 13pt; font-weight: 900; text-align: center; }
      .total-value {
        padding: 3mm 2mm;
        color: #fff;
        background: linear-gradient(110deg, #286334, #477e43);
        font-size: 22pt;
        font-weight: 900;
        text-align: center;
        direction: ltr;
      }
      .payment {
        display: flex;
        justify-content: space-around;
        align-items: center;
        gap: 2mm;
        padding: 3mm 2mm;
        color: #397438;
        font-size: 12pt;
        font-weight: 900;
      }
      .thank-you { text-align: center; color: #275c2e; }
      .thank-you h2 { margin: 0; font-size: 20pt; font-weight: 900; }
      .thank-you h3 { margin: 0; color: #477c39; font-size: 20pt; font-weight: 900; }
      .gold-wave {
        width: 75%;
        height: 3mm;
        margin: 2mm auto;
        border-bottom: 2mm solid #c1a044;
        border-radius: 50%;
        transform: rotate(-3deg);
      }
      .signatures {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 20mm;
        margin-top: 8mm;
        padding: 3mm 2mm 5mm;
        border-top: 1px solid #b9c9b2;
      }
      .signature { text-align: center; font-size: 12pt; font-weight: 800; }
      .signature-line { margin-top: 5mm; padding-bottom: 2mm; border-bottom: 1px dotted #354333; }
      .footer {
        position: relative;
        margin-top: 5mm;
        padding: 7mm 5mm 4mm;
        color: #fff;
        background: linear-gradient(115deg, #174923, #39773c);
        text-align: center;
        border-radius: 2mm 2mm 0 0;
      }
      .footer::before {
        content: "";
        position: absolute;
        top: -3mm;
        left: 0;
        width: 100%;
        height: 4mm;
        background: linear-gradient(90deg, #c4a34a, #fff0b5, #2e6c35);
        border-radius: 50% 50% 0 0;
      }
      .footer strong { font-size: 17pt; }
      .footer p { margin: 1mm 0 0; font-size: 11pt; }
      .footer-bottom { margin-top: 2mm; color: #e7efd9; font-size: 10pt; font-weight: 700; }
      .print-button {
        display: block;
        margin: 8mm auto;
        padding: 12px 35px;
        color: white;
        background: #286334;
        border: 0;
        border-radius: 8px;
        font-family: inherit;
        font-size: 15px;
        font-weight: 800;
        cursor: pointer;
      }
      @media print {
        .invoice { margin: 0; width: 210mm; height: 297mm; min-height: 297mm; padding: 8mm 7mm 9mm; }
        .print-button { display: none !important; }
        .header, .invoice-info, .table-wrap, .bottom-area, .signatures, .footer {
          break-inside: avoid;
          page-break-inside: avoid;
        }
      }
    </style>
  </head>

  <body>
    <main class="invoice">
      <div class="top-decoration"></div>

      <header class="header">
        <div class="brand">
          <img class="logo" src="/elraed-logo.png" alt="Hyper Elraed">
          <div>
            <div class="brand-name">هايبر الرائد</div>
            <div class="brand-en">HYPER ELRAED</div>
          </div>
        </div>
        <div class="brand-slogan">${t.slogan}</div>
      </header>

      <section class="invoice-heading">
        <div class="heading-line"></div>
        <div class="heading-title">
          <h1>${t.invoice}</h1>
          <span>${t.sales}</span>
        </div>
        <div class="heading-line"></div>
      </section>

      <section class="invoice-info">
        <div class="info-item">
          <span>▣ ${t.date}:</span>
          <strong>${escapeHtml(date)}</strong>
        </div>
        <div class="info-item">
          <span>${t.invoiceNo}:</span>
          <strong>#${escapeHtml(invoiceNumber)}</strong>
        </div>
        <div class="info-item">
          <span>● ${t.status}:</span>
          <strong>
            <span class="status ${paid ? "paid" : "pending"}">
              ${paid ? t.paid : t.pending}
            </span>
          </strong>
        </div>
        <div class="info-item">
          <span>● ${t.customer}:</span>
          <strong>${escapeHtml(customerName)}</strong>
        </div>
        <div class="info-item">
          <span>${t.phone}:</span>
          <strong>${escapeHtml(customerPhone)}</strong>
        </div>
      </section>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:8%">${t.number}</th>
              <th style="width:27%">${t.product}</th>
              <th style="width:15%">${t.quantity}</th>
              <th style="width:25%">${t.unitPrice}</th>
              <th style="width:25%">${t.total}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td>
              <td class="product">${escapeHtml(productName)}</td>
              <td>${qty}</td>
              <td class="amount">EGP ${formatInvoiceMoney(price)}</td>
              <td class="amount">EGP ${formatInvoiceMoney(amount)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <section class="bottom-area">
        <div class="total-card">
          <div class="total-title">${t.grandTotal}</div>
          <div class="total-value">EGP ${formatInvoiceMoney(amount)}</div>
          <div class="payment">
            <span>${t.payment}</span>
            <span>${paid ? "✓ " + t.paidMessage : t.pendingMessage}</span>
          </div>
        </div>
        <div class="thank-you">
          <h2>${t.thanks}</h2>
          <h3>${t.brand}</h3>
          <div class="gold-wave"></div>
        </div>
      </section>

      <section class="signatures">
        <div class="signature">
          ${t.managerSign}
          <div class="signature-line">................................</div>
        </div>
        <div class="signature">
          ${t.customerSign}
          <div class="signature-line">................................</div>
        </div>
      </section>

      <footer class="footer">
        <strong>${t.bottom}</strong>
        <p>${t.slogan}</p>
        <div class="footer-bottom">HYPER ELRAED</div>
      </footer>
    </main>

    <button class="print-button" onclick="window.print()">
      ${isArabic ? "طباعة الفاتورة" : "Print Invoice"}
    </button>

    <script>
      window.addEventListener("load", async () => {
        if (document.fonts?.ready) {
          await document.fonts.ready;
        }
        await Promise.all(
          Array.from(document.images).map((img) => {
            if (img.complete) return Promise.resolve();
            return new Promise((resolve) => {
              img.onload = resolve;
              img.onerror = resolve;
            });
          })
        );
        window.focus();
        window.print();
      });
    </script>
  </body>
  </html>
  `;

  return openPrintWindow(invoiceHtml, 1000, 850);
}

export function printPurchaseInvoice({ purchase, products = [], isArabic }) {
  const invoiceNumber = String(purchase.id).slice(-6);
  const product = products.find(
    (item) => String(item.id) === String(purchase.productId)
  );

  const productName =
    purchase.productName || product?.name || purchase.description || "-";

  const supplierName = purchase.supplier || "-";
  const qty = Number(purchase.quantity || 0);
  const price = Number(purchase.unitPrice || 0);
  const amount = Number(purchase.amount || qty * price);
  const paid = purchase.status === "Paid";
  const date = purchase.date || getTodayDate();

  const t = isArabic
    ? {
        invoice: "فاتورة مشتريات",
        official: "مستند مشتريات رسمي",
        invoiceNo: "رقم الفاتورة",
        date: "تاريخ الإصدار",
        supplier: "بيانات المورد",
        supplierName: "اسم المورد",
        invoiceData: "بيانات الفاتورة",
        status: "حالة الفاتورة",
        paid: "مدفوعة",
        pending: "معلقة",
        details: "تفاصيل المنتجات",
        number: "م",
        product: "اسم المنتج",
        quantity: "الكمية",
        unitPrice: "سعر الوحدة",
        total: "الإجمالي",
        summary: "الملخص المالي",
        subtotal: "المجموع الفرعي",
        grandTotal: "صافي الإجمالي",
        currency: "جنيه مصري",
        payment: "حالة السداد والملاحظات",
        paidMessage: "تم سداد قيمة الفاتورة بالكامل",
        pendingMessage: "لم يتم سداد الفاتورة حتى الآن",
        thanks: "شكراً لتعاملكم مع هايبر الرائد",
        thanksText: "نحرص دائماً على تنظيم مشترياتنا والتعامل مع موردينا بكل تقدير",
        document: "فاتورة مشتريات صادرة من نظام هايبر الرائد",
        print: "طباعة الفاتورة",
      }
    : {
        invoice: "PURCHASE INVOICE",
        official: "OFFICIAL PURCHASE DOCUMENT",
        invoiceNo: "Invoice Number",
        date: "Issue Date",
        supplier: "SUPPLIER INFORMATION",
        supplierName: "Supplier Name",
        invoiceData: "INVOICE INFORMATION",
        status: "Invoice Status",
        paid: "PAID",
        pending: "PENDING",
        details: "PRODUCT DETAILS",
        number: "#",
        product: "Product Name",
        quantity: "Quantity",
        unitPrice: "Unit Price",
        total: "Total",
        summary: "FINANCIAL SUMMARY",
        subtotal: "Subtotal",
        grandTotal: "Grand Total",
        currency: "Egyptian Pound",
        payment: "PAYMENT STATUS & NOTES",
        paidMessage: "Invoice has been paid in full",
        pendingMessage: "Payment is still pending",
        thanks: "THANK YOU FOR YOUR BUSINESS",
        thanksText: "We appreciate our suppliers and value our business relationship.",
        document: "Purchase invoice generated by Hyper Elraed",
        print: "Print Invoice",
      };

  const invoiceHtml = `
    <!DOCTYPE html>
    <html lang="${isArabic ? "ar" : "en"}" dir="${isArabic ? "rtl" : "ltr"}">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>HYPER ELRAED - ${escapeHtml(invoiceNumber)}</title>

      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">

      <style>
        * { box-sizing: border-box; }
        @page { size: A4 portrait; margin: 7mm; }
        html, body {
          margin: 0;
          padding: 0;
          font-family: "Cairo", Tahoma, Arial, sans-serif;
          color: #1c3325;
          background: #edf1eb;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        body { padding: 22px; }
        .sheet {
          position: relative;
          width: 100%;
          max-width: 900px;
          min-height: 900px;
          margin: 0 auto;
          padding: 34px 38px 24px;
          overflow: hidden;
          background: #fff;
          border: 1px solid #e5e9df;
          box-shadow: 0 12px 45px rgba(25, 55, 35, .10);
        }
        .gold-line {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 7px;
          background: linear-gradient(90deg, #b58b42, #e6d39c, #245b38);
        }
        .watermark {
          position: absolute;
          top: 43%;
          left: 50%;
          width: 300px;
          height: 300px;
          object-fit: contain;
          opacity: .035;
          transform: translate(-50%, -50%);
          pointer-events: none;
        }
        .content { position: relative; z-index: 1; }
        .header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          padding-bottom: 20px;
          border-bottom: 2px solid #285a39;
        }
        .brand { display: flex; align-items: center; gap: 14px; }
        .logo { width: 82px; height: 82px; object-fit: contain; }
        .brand h1 { margin: 0; color: #204f31; font-size: 29px; font-weight: 900; line-height: 1.5; }
        .brand p { margin: 0; color: #b58b42; font-size: 13px; font-weight: 900; letter-spacing: 3px; direction: ltr; }
        .header-side { text-align: left; direction: ltr; color: #89978d; font-size: 10px; letter-spacing: 2px; line-height: 2; }
        .header-side strong { display: block; color: #285a39; font-size: 12px; letter-spacing: 1px; }
        .heading { display: flex; align-items: center; justify-content: space-between; gap: 15px; margin: 22px 0 20px; }
        .heading h2 { margin: 0; color: #204f31; font-size: 27px; font-weight: 900; }
        .heading p { margin: 3px 0 0; color: #89978d; font-size: 11px; }
        .invoice-chip {
          padding: 9px 15px;
          color: #fff;
          background: #244f32;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 900;
          direction: ltr;
          white-space: nowrap;
        }
        .date-chip {
          display: inline-block;
          margin-top: 7px;
          padding: 5px 12px;
          color: #80632d;
          background: #fbf6e9;
          border: 1px solid #eadbb8;
          border-radius: 20px;
          font-size: 11px;
          font-weight: 800;
          direction: ltr;
        }
        .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
        .info-card {
          padding: 15px 17px;
          background: #f8faf7;
          border: 1px solid #e0e8df;
          border-top: 3px solid #b58b42;
          border-radius: 10px;
        }
        .card-title {
          margin: 0 0 12px;
          padding-bottom: 8px;
          color: #285a39;
          border-bottom: 1px dashed #d6dfd5;
          font-size: 13px;
          font-weight: 900;
        }
        .info-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-top: 7px;
          font-size: 11px;
        }
        .info-row span { color: #7c897f; }
        .info-row strong { color: #253d2d; font-weight: 800; text-align: end; }
        .status { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 10px; font-weight: 900; }
        .status.paid { color: #17613a; background: #e2f1e6; }
        .status.pending { color: #946416; background: #fff0d2; }
        .section-heading {
          display: flex;
          align-items: center;
          gap: 9px;
          margin: 23px 0 11px;
          color: #204f31;
          font-size: 15px;
          font-weight: 900;
        }
        .section-heading::before { content: ""; width: 4px; height: 18px; background: #b58b42; border-radius: 5px; }
        .table-wrap { overflow: hidden; border: 1px solid #dce6da; border-radius: 10px; }
        table { width: 100%; border-collapse: collapse; }
        thead { color: #fff; background: #244f32; }
        th { padding: 12px 10px; font-size: 11px; font-weight: 800; text-align: center; }
        td { padding: 15px 10px; color: #34443a; border-bottom: 1px solid #e8eee6; font-size: 11px; text-align: center; }
        td.product, td.total { color: #204f31; font-weight: 900; }
        .bottom-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 17px; align-items: stretch; }
        .payment-card {
          padding: 15px;
          background: #f8faf7;
          border: 1px solid #dfe7de;
          border-inline-start: 4px solid #b58b42;
          border-radius: 10px;
        }
        .payment-card h3 { margin: 0 0 10px; color: #285a39; font-size: 13px; }
        .payment-card p { margin: 0; color: #68766d; font-size: 11px; line-height: 1.9; }
        .summary { overflow: hidden; border: 1px solid #dce6da; border-radius: 10px; }
        .summary-title { padding: 10px 14px; color: #285a39; background: #f1f6ef; font-size: 12px; font-weight: 900; }
        .summary-row { display: flex; justify-content: space-between; gap: 10px; padding: 10px 14px; color: #657268; font-size: 11px; }
        .summary-total {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 17px 14px;
          color: #fff;
          background: linear-gradient(115deg, #19452b, #39754a);
        }
        .summary-total span { font-size: 12px; font-weight: 800; }
        .summary-total strong { font-size: 19px; font-weight: 900; direction: ltr; white-space: nowrap; }
        .currency-note { padding: 7px 12px; color: #8a968d; background: #fff; font-size: 9px; }
        .official { display: flex; justify-content: center; margin-top: 14px; }
        .official span {
          padding: 6px 15px;
          color: #81652f;
          border: 1px dashed #c6a45d;
          border-radius: 7px;
          font-size: 10px;
          font-weight: 800;
        }
        .footer {
          margin-top: 18px;
          padding: 16px;
          color: #fff;
          background: #204b30;
          border-radius: 10px;
          text-align: center;
        }
        .footer h3 { margin: 0 0 5px; color: #e6c879; font-size: 16px; font-weight: 900; }
        .footer p { margin: 0; color: #e3ece4; font-size: 10px; }
        .footer-bottom {
          display: flex;
          justify-content: space-between;
          gap: 10px;
          margin-top: 12px;
          padding-top: 8px;
          color: #89958b;
          border-top: 1px solid #e2e9e0;
          font-size: 9px;
        }
        .print-button {
          display: block;
          margin: 18px auto 0;
          padding: 11px 30px;
          color: #fff;
          background: #245b38;
          border: 0;
          border-radius: 8px;
          font-family: inherit;
          font-weight: 800;
          cursor: pointer;
        }
        @media print {
          html, body { width: 100%; height: auto; padding: 0; margin: 0; background: #fff; }
          .sheet {
            width: 100%;
            max-width: none;
            min-height: 0;
            margin: 0;
            padding: 4mm 5mm;
            border: 0;
            box-shadow: none;
            overflow: visible;
          }
          .print-button { display: none !important; }
          .header, .heading, .info-grid, .section-heading, .table-wrap,
          .bottom-grid, .official, .footer, .footer-bottom {
            break-inside: avoid;
            page-break-inside: avoid;
          }
        }
        @media screen {
          .sheet { min-height: 1100px; }
        }
      </style>
    </head>

    <body>
      <main class="sheet">
        <div class="gold-line"></div>
        <img class="watermark" src="/elraed-logo.png" alt="" />

        <div class="content">
          <header class="header">
            <div class="brand">
              <img class="logo" src="/elraed-logo.png" alt="Hyper Elraed" />
              <div>
                <h1>هايبر الرائد</h1>
                <p>HYPER ELRAED</p>
              </div>
            </div>
            <div class="header-side">
              HYPER ELRAED
              <strong>OFFICIAL PURCHASE INVOICE</strong>
            </div>
          </header>

          <section class="heading">
            <div>
              <h2>${t.invoice}</h2>
              <p>${t.official}</p>
              <span class="date-chip">${escapeHtml(date)}</span>
            </div>
            <div class="invoice-chip">
              INVOICE #${escapeHtml(invoiceNumber)}
            </div>
          </section>

          <section class="info-grid">
            <div class="info-card">
              <h3 class="card-title">${t.supplier}</h3>
              <div class="info-row">
                <span>${t.supplierName}</span>
                <strong>${escapeHtml(supplierName)}</strong>
              </div>
            </div>
            <div class="info-card">
              <h3 class="card-title">${t.invoiceData}</h3>
              <div class="info-row">
                <span>${t.invoiceNo}</span>
                <strong>#${escapeHtml(invoiceNumber)}</strong>
              </div>
              <div class="info-row">
                <span>${t.date}</span>
                <strong>${escapeHtml(date)}</strong>
              </div>
              <div class="info-row">
                <span>${t.status}</span>
                <strong>
                  <span class="status ${paid ? "paid" : "pending"}">
                    ${paid ? t.paid : t.pending}
                  </span>
                </strong>
              </div>
            </div>
          </section>

          <h2 class="section-heading">${t.details}</h2>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>${t.number}</th>
                  <th>${t.product}</th>
                  <th>${t.quantity}</th>
                  <th>${t.unitPrice}</th>
                  <th>${t.total}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>01</td>
                  <td class="product">${escapeHtml(productName)}</td>
                  <td>${qty}</td>
                  <td>${formatInvoiceMoney(price)} EGP</td>
                  <td class="total">${formatInvoiceMoney(amount)} EGP</td>
                </tr>
              </tbody>
            </table>
          </div>

          <section class="bottom-grid">
            <div class="payment-card">
              <h3>${t.payment}</h3>
              <p>${paid ? t.paidMessage : t.pendingMessage}</p>
            </div>
            <div class="summary">
              <div class="summary-title">${t.summary}</div>
              <div class="summary-row">
                <span>${t.subtotal}</span>
                <strong>${formatInvoiceMoney(amount)} EGP</strong>
              </div>
              <div class="summary-total">
                <span>${t.grandTotal}</span>
                <strong>${formatInvoiceMoney(amount)} EGP</strong>
              </div>
              <div class="currency-note">${t.currency}</div>
            </div>
          </section>

          <div class="official">
            <span>✦ ${isArabic ? "مستند مشتريات رسمي — هايبر الرائد" : "OFFICIAL PURCHASE DOCUMENT — HYPER ELRAED"} ✦</span>
          </div>

          <footer class="footer">
            <h3>${t.thanks}</h3>
            <p>${t.thanksText}</p>
          </footer>

          <div class="footer-bottom">
            <span>HYPER ELRAED</span>
            <span>${t.document}</span>
          </div>
        </div>
      </main>

      <button class="print-button" onclick="window.print()">
        ${t.print}
      </button>

      <script>
        window.addEventListener("load", async function () {
          if (document.fonts && document.fonts.ready) {
            await document.fonts.ready;
          }
          await Promise.all(
            Array.from(document.images).map((img) => {
              if (img.complete) return Promise.resolve();
              return new Promise((resolve) => {
                img.onload = resolve;
                img.onerror = resolve;
              });
            })
          );
          window.focus();
          window.print();
        });
      </script>
    </body>
    </html>
  `;

  return openPrintWindow(invoiceHtml, 1100, 900);
}
