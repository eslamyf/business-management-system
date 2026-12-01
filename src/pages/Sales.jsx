
import { useMemo, useState } from "react";
import { useLanguage } from "../LanguageContext";
import { useData } from "../DataContext.jsx";

export default function Sales() {
  const { language } = useLanguage();
 const {
  customers,
  products,
  sales,
  setSales,
  setProducts,
  setStockMovements,
  transactions,
  setTransactions,
} = useData();
  const ar = language === "ar";
  const today = new Date().toLocaleDateString("en-CA");

  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingSale, setEditingSale] = useState(null);

  const [formData, setFormData] = useState({
    customerId: "",
    productId: "",
    quantity: "1",
    status: "Paid",
  });

  const selectedProduct = products.find(
    (p) => String(p.id) === String(formData.productId)
  );

  const selectedCustomer = customers.find(
    (c) => String(c.id) === String(formData.customerId)
  );

  const quantity = Number(formData.quantity);
  const oldQuantity = Number(editingSale?.quantity || 0);

  const availableStock =
    Number(selectedProduct?.stock || 0) +
    (editingSale &&
    String(editingSale.productId) === String(formData.productId)
      ? oldQuantity
      : 0);

  const unitPrice = Number(selectedProduct?.price || 0);
  const totalAmount = unitPrice * quantity;

  const totalSales = sales.reduce(
    (sum, sale) => sum + Number(sale.amount || 0),
    0
  );

  const todaySales = sales
    .filter((sale) => sale.date === today)
    .reduce((sum, sale) => sum + Number(sale.amount || 0), 0);

  const paidInvoices = sales.filter(
    (sale) => sale.status === "Paid"
  ).length;

  const filteredSales = useMemo(() => {
    return sales.filter((sale) =>
      `${sale.id} ${sale.customer} ${sale.description}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  }, [sales, search]);

  function formatCurrency(amount) {
    return `${Number(amount || 0).toLocaleString("en-EG", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} EGP`;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[char]));
  }

  function handleChange(e) {
    setFormData((current) => ({
      ...current,
      [e.target.name]: e.target.value,
    }));
  }

  function resetForm() {
    setFormData({
      customerId: "",
      productId: "",
      quantity: "1",
      status: "Paid",
    });
    setEditingSale(null);
  }

  function openAddModal() {
    resetForm();
    setShowModal(true);
  }

  function openEditModal(sale) {
    setEditingSale(sale);
    setFormData({
      customerId: String(sale.customerId || ""),
      productId: String(sale.productId || ""),
      quantity: String(sale.quantity || 1),
      status: sale.status || "Paid",
    });
    setShowModal(true);
  }

  function closeModal() {
    resetForm();
    setShowModal(false);
  }

  function handleSubmit(e) {
    e.preventDefault();

    if (!selectedCustomer || !selectedProduct) {
      alert(ar ? "من فضلك اختر العميل والمنتج." : "Select a customer and product.");
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      alert(ar ? "الكمية يجب أن تكون رقمًا صحيحًا أكبر من صفر." : "Quantity must be a whole number greater than zero.");
      return;
    }

    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      alert(ar ? "لا يمكن إنشاء فاتورة بقيمة صفر." : "Invoice total must be greater than zero.");
      return;
    }

    const oldProduct = editingSale
      ? products.find(
          (p) => String(p.id) === String(editingSale.productId)
        )
      : null;

    if (editingSale && !oldProduct) {
      alert(ar ? "المنتج القديم في الفاتورة غير موجود." : "The original product was not found.");
      return;
    }

    const sameProduct =
      editingSale &&
      String(oldProduct.id) === String(selectedProduct.id);

    const oldStockBefore = editingSale
      ? Number(oldProduct.stock || 0)
      : 0;

    const oldStockAfter = editingSale
      ? oldStockBefore + oldQuantity
      : 0;

    const newStockBefore = editingSale
      ? sameProduct
        ? oldStockAfter
        : Number(selectedProduct.stock || 0)
      : Number(selectedProduct.stock || 0);

    if (quantity > newStockBefore) {
      alert(
        ar
          ? `الكمية المطلوبة أكبر من المخزون المتاح (${newStockBefore}).`
          : `Requested quantity exceeds available stock (${newStockBefore}).`
      );
      return;
    }

    const newStockAfter = newStockBefore - quantity;
    const saleId = editingSale ? editingSale.id : Date.now();
    const now = Date.now();

    const updatedSale = {
      ...(editingSale || {}),
      id: saleId,
      customerId: selectedCustomer.id,
      customer: selectedCustomer.name,
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      description: `${selectedProduct.name} × ${quantity}`,
      quantity,
      unitPrice,
      amount: totalAmount,
      status: formData.status,
      date: editingSale ? editingSale.date : today,
    };
        // حساب صافي المبلغ المسجل بالفعل في الخزينة لهذه الفاتورة
    const previousCashAmount = transactions
      .filter(
        (transaction) =>
          String(transaction.referenceId) === String(saleId) &&
          transaction.referenceType === "SALE"
      )
      .reduce((sum, transaction) => {
        const amount = Number(transaction.amount || 0);

        return sum + (
          transaction.type === "IN"
            ? amount
            : transaction.type === "OUT"
              ? -amount
              : 0
        );
      }, 0);

    // الفاتورة المدفوعة فقط تدخل قيمتها الخزينة
    const newCashAmount =
      formData.status === "Paid" ? totalAmount : 0;

    // تسجيل الفرق فقط لتجنب تكرار قيمة الفاتورة
    const cashDifference = newCashAmount - previousCashAmount;

    if (Math.abs(cashDifference) > 0.001) {
      const transactionDate = new Date().toLocaleDateString("en-CA");

      setTransactions((current) => [
        {
          id: `SALE-${saleId}-${now}`,
          referenceId: saleId,
          referenceType: "SALE",
          type: cashDifference > 0 ? "IN" : "OUT",
          category: "SALE_PAYMENT",
          amount: Math.abs(cashDifference),
          description:
            cashDifference > 0
              ? ar
                ? `تحصيل فاتورة بيع #${String(saleId).slice(-6)}`
                : `Payment for sale invoice #${String(saleId).slice(-6)}`
              : ar
                ? `تسوية فاتورة بيع #${String(saleId).slice(-6)}`
                : `Sale invoice adjustment #${String(saleId).slice(-6)}`,
          date: transactionDate,
          createdAt: now,
        },
        ...current,
      ]);
    }

    if (editingSale) {
      setProducts((current) =>
        current.map((product) => {
          if (sameProduct && String(product.id) === String(oldProduct.id)) {
            return { ...product, stock: newStockAfter };
          }

          if (String(product.id) === String(oldProduct.id)) {
            return { ...product, stock: oldStockAfter };
          }

          if (String(product.id) === String(selectedProduct.id)) {
            return { ...product, stock: newStockAfter };
          }

          return product;
        })
      );

      setSales((current) =>
        current.map((sale) =>
          sale.id === editingSale.id ? updatedSale : sale
        )
      );

      const movements = [
        {
          id: `${saleId}-EDIT-IN-${now}`,
          productId: oldProduct.id,
          productName: oldProduct.name,
          type: "IN",
          quantity: oldQuantity,
          stockBefore: oldStockBefore,
          stockAfter: oldStockAfter,
          referenceId: saleId,
          referenceType: "SALE",
          date: today,
          description: ar
            ? `إرجاع كمية الفاتورة القديمة قبل تعديل الفاتورة #${String(saleId).slice(-6)}`
            : `Restore old quantity before editing sale #${String(saleId).slice(-6)}`,
        },
        {
          id: `${saleId}-EDIT-OUT-${now}`,
          productId: selectedProduct.id,
          productName: selectedProduct.name,
          type: "OUT",
          quantity,
          stockBefore: newStockBefore,
          stockAfter: newStockAfter,
          referenceId: saleId,
          referenceType: "SALE",
          date: today,
          description: ar
            ? `الكمية الجديدة بعد تعديل الفاتورة #${String(saleId).slice(-6)}`
            : `New quantity after editing sale #${String(saleId).slice(-6)}`,
        },
      ];

      setStockMovements((current) => [...movements, ...current]);
    } else {
      setSales((current) => [updatedSale, ...current]);

      setProducts((current) =>
        current.map((product) =>
          String(product.id) === String(selectedProduct.id)
            ? { ...product, stock: newStockAfter }
            : product
        )
      );

      setStockMovements((current) => [
        {
          id: `${saleId}-OUT`,
          productId: selectedProduct.id,
          productName: selectedProduct.name,
          type: "OUT",
          quantity,
          stockBefore: newStockBefore,
          stockAfter: newStockAfter,
          referenceId: saleId,
          referenceType: "SALE",
          date: today,
          description: ar
            ? `فاتورة بيع رقم #${String(saleId).slice(-6)}`
            : `Sale invoice #${String(saleId).slice(-6)}`,
        },
        ...current,
      ]);
    }

    closeModal();
  }

  // طباعة الفاتورة بدون فتح نافذة منبثقة جديدة
 
function printInvoice(sale) {
  const printWindow = window.open("", "_blank", "width=1000,height=850");

  if (!printWindow) {
    alert(
      ar
        ? "اسمح بفتح النوافذ المنبثقة حتى تتمكن من طباعة الفاتورة."
        : "Please allow pop-ups to print the invoice."
    );
    return;
  }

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
  const date = sale.date || new Date().toLocaleDateString("en-CA");

  const money = (value) =>
    Number(value || 0).toLocaleString("en-EG", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const t = ar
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

  const safe = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[char])
    );

  const invoiceHtml = `
  <!DOCTYPE html>
  <html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <title>Hyper Elraed - ${safe(invoiceNumber)}</title>

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">

    <style>
      * {
        box-sizing: border-box;
      }

      @page {
        size: A4 portrait;
        margin: 0;
      }

      html, body {
        margin: 0;
        padding: 0;
        font-family: "Cairo", Tahoma, Arial, sans-serif;
        color: #18291c;
        background: #fff;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }

      body {
        direction: ${ar ? "rtl" : "ltr"};
      }

      .invoice {
        position: relative;
        width: 210mm;
        min-height: 297mm;
        margin: auto;
        padding: 8mm 7mm 9mm;
        overflow: hidden;
        background:
          radial-gradient(ellipse at 50% 40%, #fff 50%, #f7faf3 100%);
      }

      .top-decoration {
        height: 3mm;
        background: linear-gradient(
          90deg,
          #174b27 0%,
          #38783c 45%,
          #c9a94c 100%
        );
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

      .brand {
        display: flex;
        align-items: center;
        gap: 4mm;
      }

      .logo {
        width: 30mm;
        height: 30mm;
        object-fit: contain;
      }

      .brand-name {
        color: #326b36;
        font-size: 27pt;
        font-weight: 900;
        line-height: 1.4;
        white-space: nowrap;
      }

      .brand-en {
        color: #b38c32;
        font-size: 16pt;
        font-weight: 900;
        letter-spacing: 1px;
        direction: ltr;
      }

      .brand-slogan {
        color: #315b2e;
        font-size: 11pt;
        font-weight: 800;
        white-space: nowrap;
      }

      .invoice-heading {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 3mm;
        margin: 4mm 0 3mm;
      }

      .heading-line {
        flex: 1;
        height: 1mm;
        background: linear-gradient(90deg, #24582e, #c7a64c);
      }

      .heading-title {
        min-width: 88mm;
        padding: 2mm 8mm;
        color: #fff;
        background: linear-gradient(120deg, #174a25, #438047);
        border-radius: 30mm;
        text-align: center;
      }

      .heading-title h1 {
        margin: 0;
        font-size: 21pt;
        font-weight: 900;
        line-height: 1.4;
      }

      .heading-title span {
        display: block;
        font-size: 13pt;
        font-weight: 800;
        direction: ltr;
      }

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

      .info-item span {
        color: #315d30;
        font-weight: 800;
        white-space: nowrap;
      }

      .info-item strong {
        color: #202820;
        font-weight: 800;
        overflow-wrap: anywhere;
        text-align: start;
      }

      .status {
        display: inline-block;
        padding: 1mm 5mm;
        border-radius: 20mm;
        font-size: 10pt;
        font-weight: 900;
      }

      .paid {
        color: #34732e;
        background: #dceccd;
      }

      .pending {
        color: #946519;
        background: #fff0c9;
      }

      .table-wrap {
        margin-top: 3mm;
        overflow: hidden;
        border: 1px solid #a9c49c;
        border-radius: 2mm;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
      }

      thead {
        color: #fff;
        background: linear-gradient(110deg, #286334, #477e43);
      }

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

      td.product {
        font-weight: 900;
      }

      td.amount {
        direction: ltr;
        white-space: nowrap;
      }

      .bottom-area {
        display: grid;
        grid-template-columns: 1.1fr 1fr;
        gap: 5mm;
        align-items: center;
        margin-top: 7mm;
      }

      .total-card {
        overflow: hidden;
        border: 1px solid #b5cda7;
        border-radius: 3mm;
        background: #eff5e8;
      }

      .total-title {
        padding: 2mm;
        color: #315d30;
        font-size: 13pt;
        font-weight: 900;
        text-align: center;
      }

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

      .thank-you {
        text-align: center;
        color: #275c2e;
      }

      .thank-you h2 {
        margin: 0;
        font-size: 20pt;
        font-weight: 900;
      }

      .thank-you h3 {
        margin: 0;
        color: #477c39;
        font-size: 20pt;
        font-weight: 900;
      }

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

      .signature {
        text-align: center;
        font-size: 12pt;
        font-weight: 800;
      }

      .signature-line {
        margin-top: 5mm;
        padding-bottom: 2mm;
        border-bottom: 1px dotted #354333;
      }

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

      .footer strong {
        font-size: 17pt;
      }

      .footer p {
        margin: 1mm 0 0;
        font-size: 11pt;
      }

      .footer-bottom {
        margin-top: 2mm;
        color: #e7efd9;
        font-size: 10pt;
        font-weight: 700;
      }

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
        .invoice {
          margin: 0;
          width: 210mm;
          height: 297mm;
          min-height: 297mm;
          padding: 8mm 7mm 9mm;
        }

        .print-button {
          display: none !important;
        }

        .header,
        .invoice-info,
        .table-wrap,
        .bottom-area,
        .signatures,
        .footer {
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
          <strong>${safe(date)}</strong>
        </div>

        <div class="info-item">
          <span>${t.invoiceNo}:</span>
          <strong>#${safe(invoiceNumber)}</strong>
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
          <strong>${safe(customerName)}</strong>
        </div>

        <div class="info-item">
          <span>${t.phone}:</span>
          <strong>${safe(customerPhone)}</strong>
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
              <td class="product">${safe(productName)}</td>
              <td>${qty}</td>
              <td class="amount">EGP ${money(price)}</td>
              <td class="amount">EGP ${money(amount)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <section class="bottom-area">
        <div class="total-card">
          <div class="total-title">${t.grandTotal}</div>
          <div class="total-value">EGP ${money(amount)}</div>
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
      ${ar ? "طباعة الفاتورة" : "Print Invoice"}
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

  printWindow.document.open();
  printWindow.document.write(invoiceHtml);
  printWindow.document.close();
}

  return (
    <div className="sales-page">
      <div className="sales-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المبيعات" : "SALES MANAGEMENT"}
          </span>
          <h1 className="sales-title">{ar ? "المبيعات" : "Sales"}</h1>
          <p>
            {ar
              ? "تابع عمليات البيع وإدارة فواتير العملاء من مكان واحد."
              : "Track sales operations and manage customer invoices in one place."}
          </p>
        </div>

        <button className="primary-btn sales-create-btn" onClick={openAddModal}>
          <span>+</span>
          {ar ? "إنشاء عملية بيع" : "Create Sale"}
        </button>
      </div>

      <div className="sales-stats">
        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon blue">↗</div>
          <div>
            <span>{ar ? "إجمالي المبيعات" : "Total Sales"}</span>
            <h2>{formatCurrency(totalSales)}</h2>
            <small>{ar ? "قيمة جميع عمليات البيع" : "Total sales revenue"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon purple">▤</div>
          <div>
            <span>{ar ? "عدد الفواتير" : "Total Invoices"}</span>
            <h2>{sales.length}</h2>
            <small>{ar ? "جميع فواتير البيع" : "All sales invoices"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon green">✓</div>
          <div>
            <span>{ar ? "الفواتير المدفوعة" : "Paid Invoices"}</span>
            <h2>{paidInvoices}</h2>
            <small>{ar ? "فواتير تم سدادها" : "Successfully paid invoices"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon orange">◷</div>
          <div>
            <span>{ar ? "مبيعات اليوم" : "Today's Sales"}</span>
            <h2>{formatCurrency(todaySales)}</h2>
            <small>{ar ? "إجمالي مبيعات اليوم" : "Today's total revenue"}</small>
          </div>
        </div>
      </div>

      <div className="panel sales-table-panel">
        <div className="sales-table-header">
          <div>
            <h3>{ar ? "فواتير المبيعات" : "Sales Invoices"}</h3>
            <p>
              {ar
                ? `لديك ${sales.length} فاتورة مسجلة`
                : `You have ${sales.length} registered invoices`}
            </p>
          </div>

          <div className="sales-search-box">
            <span>⌕</span>
            <input
              type="text"
              placeholder={ar ? "ابحث عن فاتورة أو عميل..." : "Search invoice or customer..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label={ar ? "مسح البحث" : "Clear search"}
              >
                ×
              </button>
            )}
          </div>
        </div>

        <div className="transactions-table-wrap">
          <table className="transactions-table sales-table">
            <thead>
              <tr>
                <th>{ar ? "رقم الفاتورة" : "Invoice ID"}</th>
                <th>{ar ? "العميل" : "Customer"}</th>
                <th>{ar ? "البيان" : "Description"}</th>
                <th>{ar ? "التاريخ" : "Date"}</th>
                <th>{ar ? "المبلغ" : "Amount"}</th>
                <th>{ar ? "الحالة" : "Status"}</th>
                <th>{ar ? "الإجراءات" : "Actions"}</th>
              </tr>
            </thead>

            <tbody>
              {filteredSales.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: "center", padding: "25px" }}>
                    {ar ? "لا توجد فواتير مبيعات." : "No sales invoices found."}
                  </td>
                </tr>
              ) : (
                filteredSales.map((sale) => (
                  <tr key={sale.id}>
                    <td>#{String(sale.id).slice(-6)}</td>
                    <td>{sale.customer}</td>
                    <td>{sale.description}</td>
                    <td>{sale.date}</td>
                    <td>{formatCurrency(sale.amount)}</td>
                    <td>
                      <span
                        className={
                          sale.status === "Paid"
                            ? "status-badge status-paid"
                            : "status-badge status-pending"
                        }
                      >
                        {sale.status === "Paid"
                          ? ar ? "مدفوعة" : "Paid"
                          : ar ? "معلّقة" : "Pending"}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          onClick={() => openEditModal(sale)}
                          style={{
                            border: "1px solid #dbe2ea",
                            background: "#fff",
                            color: "#14213d",
                            padding: "7px 12px",
                            borderRadius: "8px",
                            cursor: "pointer",
                          }}
                        >
                          ✎ {ar ? "تعديل" : "Edit"}
                        </button>

                        <button
                          type="button"
                          onClick={() => printInvoice(sale)}
                          style={{
                            border: "1px solid #17632d",
                            background: "#17632d",
                            color: "#fff",
                            padding: "7px 12px",
                            borderRadius: "8px",
                            cursor: "pointer",
                          }}
                        >
                          🖨 {ar ? "طباعة" : "Print"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="sales-table-footer">
          {ar
            ? `عرض ${filteredSales.length} من ${sales.length} فاتورة`
            : `Showing ${filteredSales.length} of ${sales.length} invoices`}
        </div>
      </div>

      {showModal && (
        <div className="sales-modal-overlay" onClick={closeModal}>
          <div className="sales-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sales-modal-header">
              <div>
                <h2>
                  {editingSale
                    ? ar ? "تعديل فاتورة البيع" : "Edit Sales Invoice"
                    : ar ? "إنشاء فاتورة بيع" : "Create Sales Invoice"}
                </h2>
                <p>
                  {ar
                    ? "اختر العميل والمنتج وحدد الكمية."
                    : "Select a customer and product, then enter quantity."}
                </p>
              </div>

              <button
                type="button"
                className="sales-modal-close"
                onClick={closeModal}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="sales-form-group">
                <label>{ar ? "العميل" : "Customer"}</label>
                <select
                  name="customerId"
                  value={formData.customerId}
                  onChange={handleChange}
                  required
                >
                  <option value="">{ar ? "اختر العميل" : "Select customer"}</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>

                {customers.length === 0 && (
                  <small>{ar ? "لا يوجد عملاء. أضف عميلاً أولاً." : "No customers available. Add a customer first."}</small>
                )}
              </div>

              <div className="sales-form-group">
                <label>{ar ? "المنتج" : "Product"}</label>
                <select
                  name="productId"
                  value={formData.productId}
                  onChange={handleChange}
                  required
                >
                  <option value="">{ar ? "اختر المنتج" : "Select product"}</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — {formatCurrency(product.price)} (
                      {ar ? "المتاح" : "Available"}:{" "}
                      {Number(product.stock || 0) +
                        (editingSale &&
                        String(editingSale.productId) === String(product.id)
                          ? oldQuantity
                          : 0)}
                      )
                    </option>
                  ))}
                </select>

                {products.length === 0 && (
                  <small>{ar ? "لا توجد منتجات. أضف منتجاً أولاً." : "No products available. Add a product first."}</small>
                )}
              </div>

              <div className="sales-form-group">
                <label>{ar ? "الكمية" : "Quantity"}</label>
                <input
                  type="number"
                  name="quantity"
                  value={formData.quantity}
                  onChange={handleChange}
                  min="1"
                  max={selectedProduct ? availableStock : undefined}
                  step="1"
                  required
                />

                {selectedProduct && (
                  <small>
                    {editingSale
                      ? ar
                        ? `المتاح بعد احتساب الفاتورة القديمة: ${availableStock} وحدة`
                        : `Available including old invoice: ${availableStock} units`
                      : ar
                        ? `المتاح في المخزون: ${availableStock} وحدة`
                        : `Available in stock: ${availableStock} units`}
                  </small>
                )}
              </div>

              <div className="sales-form-group">
                <label>{ar ? "حالة الفاتورة" : "Invoice Status"}</label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                >
                  <option value="Paid">{ar ? "مدفوعة" : "Paid"}</option>
                  <option value="Pending">{ar ? "معلّقة" : "Pending"}</option>
                </select>
              </div>

              <div className="sales-form-group">
                <label>{ar ? "الإجمالي المتوقع" : "Estimated Total"}</label>
                <div>
                  <strong>{formatCurrency(totalAmount)}</strong>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                  marginTop: "18px",
                }}
              >
                <button
                  type="button"
                  onClick={closeModal}
                  style={{
                    border: "1px solid #dbe2ea",
                    background: "#fff",
                    color: "#14213d",
                    padding: "9px 16px",
                    borderRadius: "8px",
                    cursor: "pointer",
                  }}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>

                <button type="submit" className="primary-btn">
                  {editingSale
                    ? ar ? "حفظ التعديلات" : "Save Changes"
                    : ar ? "حفظ الفاتورة" : "Save Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
