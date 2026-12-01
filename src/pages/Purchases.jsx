
import { useMemo, useState } from "react";
import { useLanguage } from "../LanguageContext";
import { useData } from "../DataContext.jsx";

function Purchases() {
  const { language } = useLanguage();
  const ar = language === "ar";

  const {
    products,
    setProducts,
    purchases,
    setPurchases,
    setStockMovements,
  } = useData();

  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [productSearch, setProductSearch] = useState("");
  const [showProductResults, setShowProductResults] = useState(false);

  const [formData, setFormData] = useState({
    supplier: "",
    productId: "",
    quantity: "1",
    unitPrice: "",
    status: "Paid",
  });

  const today = new Date().toLocaleDateString("en-CA");

  const selectedProduct = products.find(
    (product) => String(product.id) === String(formData.productId)
  );

  const quantity = Number(formData.quantity);
  const unitPrice = Number(formData.unitPrice);
  const purchaseAmount = quantity * unitPrice;

  const totalPurchases = purchases.reduce(
    (sum, purchase) => sum + Number(purchase.amount || 0),
    0
  );

  const todayPurchases = purchases
    .filter((purchase) => purchase.date === today)
    .reduce((sum, purchase) => sum + Number(purchase.amount || 0), 0);

  const paidInvoices = purchases.filter(
    (purchase) => purchase.status === "Paid"
  ).length;

  const filteredPurchases = useMemo(() => {
    return purchases.filter((purchase) =>
      `${purchase.id} ${purchase.supplier || ""} ${purchase.description || ""} ${purchase.productName || ""}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  }, [purchases, search]);

  function formatCurrency(amount) {
    return `${Number(amount || 0).toLocaleString("en-EG", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} EGP`;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[char])
    );
  }

  function handleChange(e) {
    const { name, value } = e.target;

    setFormData((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function handleProductSearch(value) {
    setProductSearch(value);
    setShowProductResults(true);

    setFormData((current) => ({
      ...current,
      productId: "",
      unitPrice: "",
    }));
  }

  function chooseProduct(product) {
    setFormData((current) => ({
      ...current,
      productId: String(product.id),
      unitPrice: String(product.purchasePrice || product.price || ""),
    }));

    setProductSearch(product.name);
    setShowProductResults(false);
  }

  function resetForm() {
    setFormData({
      supplier: "",
      productId: "",
      quantity: "1",
      unitPrice: "",
      status: "Paid",
    });

    setProductSearch("");
    setShowProductResults(false);
    setEditingPurchase(null);
  }

  function openAddModal() {
    resetForm();
    setShowModal(true);
  }

  function openEditModal(purchase) {
    setEditingPurchase(purchase);

    setFormData({
      supplier: purchase.supplier || "",
      productId: String(purchase.productId || ""),
      quantity: String(purchase.quantity || 1),
      unitPrice: String(purchase.unitPrice || ""),
      status: purchase.status || "Paid",
    });

    setProductSearch(purchase.productName || "");
    setShowProductResults(false);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    resetForm();
  }

  function handleSubmit(e) {
    e.preventDefault();

    if (!selectedProduct) {
      alert(ar ? "من فضلك اختر منتجًا." : "Please select a product.");
      return;
    }

    if (
      !formData.supplier.trim() ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0 ||
      !Number.isFinite(purchaseAmount)
    ) {
      alert(
        ar
          ? "من فضلك أدخل بيانات صحيحة."
          : "Please enter valid purchase details."
      );
      return;
    }

    const purchaseId = editingPurchase
      ? editingPurchase.id
      : Date.now();

    const purchaseDate = editingPurchase
      ? editingPurchase.date
      : today;

    const updatedPurchase = {
      id: purchaseId,
      supplier: formData.supplier.trim(),
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      description: `${selectedProduct.name} - ${quantity} ${ar ? "قطعة" : "units"}`,
      quantity,
      unitPrice,
      amount: purchaseAmount,
      status: formData.status,
      date: purchaseDate,
    };

    if (editingPurchase) {
      const oldProductId = editingPurchase.productId;
      const oldQuantity = Number(editingPurchase.quantity || 0);
      const oldWasPaid = editingPurchase.status === "Paid";
      const newIsPaid = formData.status === "Paid";

      const oldProduct = products.find(
        (product) => String(product.id) === String(oldProductId)
      );

      if (oldWasPaid && !oldProduct) {
        alert(
          ar
            ? "تعذر العثور على المنتج القديم لهذه الفاتورة."
            : "The original product for this invoice could not be found."
        );
        return;
      }

      setProducts((current) =>
        current.map((product) => {
          let stockChange = 0;

          if (
            oldWasPaid &&
            String(product.id) === String(oldProductId)
          ) {
            stockChange -= oldQuantity;
          }

          if (
            newIsPaid &&
            String(product.id) === String(selectedProduct.id)
          ) {
            stockChange += quantity;
          }

          if (stockChange === 0) return product;

          return {
            ...product,
            stock: Math.max(0, Number(product.stock || 0) + stockChange),
          };
        })
      );

      setPurchases((current) =>
        current.map((purchase) =>
          purchase.id === editingPurchase.id
            ? updatedPurchase
            : purchase
        )
      );

      const newMovements = [];
      const movementTime = Date.now();

      if (oldWasPaid) {
        newMovements.push({
          id: `${purchaseId}-EDIT-OUT-${movementTime}`,
          productId: oldProduct.id,
          productName: oldProduct.name,
          type: "OUT",
          quantity: oldQuantity,
          referenceId: purchaseId,
          referenceType: "PURCHASE",
          date: today,
          description: ar
            ? `عكس الفاتورة القديمة رقم #${String(purchaseId).slice(-6)}`
            : `Reversal of purchase invoice #${String(purchaseId).slice(-6)}`,
        });
      }

      if (newIsPaid) {
        newMovements.push({
          id: `${purchaseId}-EDIT-IN-${movementTime}`,
          productId: selectedProduct.id,
          productName: selectedProduct.name,
          type: "IN",
          quantity,
          referenceId: purchaseId,
          referenceType: "PURCHASE",
          date: today,
          description: ar
            ? `تحديث فاتورة المشتريات رقم #${String(purchaseId).slice(-6)}`
            : `Updated purchase invoice #${String(purchaseId).slice(-6)}`,
        });
      }

      if (newMovements.length > 0) {
        setStockMovements((current) => [
          ...newMovements,
          ...current,
        ]);
      }
    } else {
      setPurchases((current) => [
        updatedPurchase,
        ...current,
      ]);

      if (formData.status === "Paid") {
        const stockBefore = Number(selectedProduct.stock || 0);
        const stockAfter = stockBefore + quantity;

        setProducts((current) =>
          current.map((product) =>
            String(product.id) === String(selectedProduct.id)
              ? { ...product, stock: stockAfter }
              : product
          )
        );

        setStockMovements((current) => [
          {
            id: `${purchaseId}-IN`,
            productId: selectedProduct.id,
            productName: selectedProduct.name,
            type: "IN",
            quantity,
            stockBefore,
            stockAfter,
            referenceId: purchaseId,
            referenceType: "PURCHASE",
            date: today,
            description: ar
              ? `فاتورة مشتريات رقم #${String(purchaseId).slice(-6)}`
              : `Purchase invoice #${String(purchaseId).slice(-6)}`,
          },
          ...current,
        ]);
      }
    }

    closeModal();
  }

  // طباعة فاتورة المشتريات بالتصميم الأخضر
  function printPurchaseInvoice(purchase) {
    const printWindow = window.open("", "_blank", "width=1100,height=900");

    if (!printWindow) {
      alert(
        ar
          ? "اسمح بفتح النوافذ المنبثقة حتى تتمكن من طباعة الفاتورة."
          : "Please allow pop-ups to print the invoice."
      );
      return;
    }

    const invoiceNumber = String(purchase.id).slice(-6);
    const product = products.find(
      (item) => String(item.id) === String(purchase.productId)
    );

    const productName =
      purchase.productName ||
      product?.name ||
      purchase.description ||
      "-";

    const supplierName = purchase.supplier || "-";
    const qty = Number(purchase.quantity || 0);
    const price = Number(purchase.unitPrice || 0);
    const amount = Number(purchase.amount || qty * price);
    const paid = purchase.status === "Paid";
    const date = purchase.date || today;

    const money = (value) =>
      Number(value || 0).toLocaleString("en-EG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    const t = ar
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
      <html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>HYPER ELRAED - ${escapeHtml(invoiceNumber)}</title>

        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">

        <style>
          * { box-sizing: border-box; }

          @page {
            size: A4 portrait;
            margin: 7mm;
          }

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

          .brand {
            display: flex;
            align-items: center;
            gap: 14px;
          }

          .logo {
            width: 82px;
            height: 82px;
            object-fit: contain;
          }

          .brand h1 {
            margin: 0;
            color: #204f31;
            font-size: 29px;
            font-weight: 900;
            line-height: 1.5;
          }

          .brand p {
            margin: 0;
            color: #b58b42;
            font-size: 13px;
            font-weight: 900;
            letter-spacing: 3px;
            direction: ltr;
          }

          .header-side {
            text-align: left;
            direction: ltr;
            color: #89978d;
            font-size: 10px;
            letter-spacing: 2px;
            line-height: 2;
          }

          .header-side strong {
            display: block;
            color: #285a39;
            font-size: 12px;
            letter-spacing: 1px;
          }

          .heading {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 15px;
            margin: 22px 0 20px;
          }

          .heading h2 {
            margin: 0;
            color: #204f31;
            font-size: 27px;
            font-weight: 900;
          }

          .heading p {
            margin: 3px 0 0;
            color: #89978d;
            font-size: 11px;
          }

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

          .info-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 14px;
          }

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

          .info-row strong {
            color: #253d2d;
            font-weight: 800;
            text-align: end;
          }

          .status {
            display: inline-block;
            padding: 4px 12px;
            border-radius: 20px;
            font-size: 10px;
            font-weight: 900;
          }

          .status.paid {
            color: #17613a;
            background: #e2f1e6;
          }

          .status.pending {
            color: #946416;
            background: #fff0d2;
          }

          .section-heading {
            display: flex;
            align-items: center;
            gap: 9px;
            margin: 23px 0 11px;
            color: #204f31;
            font-size: 15px;
            font-weight: 900;
          }

          .section-heading::before {
            content: "";
            width: 4px;
            height: 18px;
            background: #b58b42;
            border-radius: 5px;
          }

          .table-wrap {
            overflow: hidden;
            border: 1px solid #dce6da;
            border-radius: 10px;
          }

          table {
            width: 100%;
            border-collapse: collapse;
          }

          thead {
            color: #fff;
            background: #244f32;
          }

          th {
            padding: 12px 10px;
            font-size: 11px;
            font-weight: 800;
            text-align: center;
          }

          td {
            padding: 15px 10px;
            color: #34443a;
            border-bottom: 1px solid #e8eee6;
            font-size: 11px;
            text-align: center;
          }

          td.product {
            color: #204f31;
            font-weight: 900;
          }

          td.total {
            color: #204f31;
            font-weight: 900;
          }

          .bottom-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 14px;
            margin-top: 17px;
            align-items: stretch;
          }

          .payment-card {
            padding: 15px;
            background: #f8faf7;
            border: 1px solid #dfe7de;
            border-inline-start: 4px solid #b58b42;
            border-radius: 10px;
          }

          .payment-card h3 {
            margin: 0 0 10px;
            color: #285a39;
            font-size: 13px;
          }

          .payment-card p {
            margin: 0;
            color: #68766d;
            font-size: 11px;
            line-height: 1.9;
          }

          .summary {
            overflow: hidden;
            border: 1px solid #dce6da;
            border-radius: 10px;
          }

          .summary-title {
            padding: 10px 14px;
            color: #285a39;
            background: #f1f6ef;
            font-size: 12px;
            font-weight: 900;
          }

          .summary-row {
            display: flex;
            justify-content: space-between;
            gap: 10px;
            padding: 10px 14px;
            color: #657268;
            font-size: 11px;
          }

          .summary-total {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 17px 14px;
            color: #fff;
            background: linear-gradient(115deg, #19452b, #39754a);
          }

          .summary-total span {
            font-size: 12px;
            font-weight: 800;
          }

          .summary-total strong {
            font-size: 19px;
            font-weight: 900;
            direction: ltr;
            white-space: nowrap;
          }

          .currency-note {
            padding: 7px 12px;
            color: #8a968d;
            background: #fff;
            font-size: 9px;
          }

          .official {
            display: flex;
            justify-content: center;
            margin-top: 14px;
          }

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

          .footer h3 {
            margin: 0 0 5px;
            color: #e6c879;
            font-size: 16px;
            font-weight: 900;
          }

          .footer p {
            margin: 0;
            color: #e3ece4;
            font-size: 10px;
          }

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
            html, body {
              width: 100%;
              height: auto;
              padding: 0;
              margin: 0;
              background: #fff;
            }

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

            .header,
            .heading,
            .info-grid,
            .section-heading,
            .table-wrap,
            .bottom-grid,
            .official,
            .footer,
            .footer-bottom {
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
                    <td>${money(price)} EGP</td>
                    <td class="total">${money(amount)} EGP</td>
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
                  <strong>${money(amount)} EGP</strong>
                </div>
                <div class="summary-total">
                  <span>${t.grandTotal}</span>
                  <strong>${money(amount)} EGP</strong>
                </div>
                <div class="currency-note">${t.currency}</div>
              </div>
            </section>

            <div class="official">
              <span>✦ ${ar ? "مستند مشتريات رسمي — هايبر الرائد" : "OFFICIAL PURCHASE DOCUMENT — HYPER ELRAED"} ✦</span>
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

    printWindow.document.open();
    printWindow.document.write(invoiceHtml);
    printWindow.document.close();
  }

  return (
    <div className="purchases-page">
      <div className="purchases-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المشتريات" : "PURCHASES MANAGEMENT"}
          </span>

          <h1 className="purchases-title">
            {ar ? "المشتريات" : "Purchases"}
          </h1>

          <p>
            {ar
              ? "تابع مشترياتك وإدارة فواتير الموردين من مكان واحد."
              : "Track purchases and manage supplier invoices in one place."}
          </p>
        </div>

        <button
          className="primary-btn purchases-create-btn"
          onClick={openAddModal}
        >
          <span>+</span>
          {ar ? "إضافة عملية شراء" : "Create Purchase"}
        </button>
      </div>

      <div className="purchases-stats">
        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon blue">↘</div>
          <div>
            <span>{ar ? "إجمالي المشتريات" : "Total Purchases"}</span>
            <h2>{formatCurrency(totalPurchases)}</h2>
            <small>{ar ? "قيمة جميع المشتريات" : "Total purchase value"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon purple">▤</div>
          <div>
            <span>{ar ? "عدد الفواتير" : "Total Invoices"}</span>
            <h2>{purchases.length}</h2>
            <small>{ar ? "جميع فواتير الشراء" : "All purchase invoices"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon green">✓</div>
          <div>
            <span>{ar ? "الفواتير المدفوعة" : "Paid Invoices"}</span>
            <h2>{paidInvoices}</h2>
            <small>{ar ? "فواتير تم سدادها" : "Successfully paid invoices"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon orange">◷</div>
          <div>
            <span>{ar ? "مشتريات اليوم" : "Today's Purchases"}</span>
            <h2>{formatCurrency(todayPurchases)}</h2>
            <small>{ar ? "إجمالي مشتريات اليوم" : "Today's total purchases"}</small>
          </div>
        </div>
      </div>

      <div className="panel purchases-table-panel">
        <div className="purchases-table-header">
          <div>
            <h3>{ar ? "فواتير المشتريات" : "Purchase Invoices"}</h3>
            <p>
              {ar
                ? `لديك ${purchases.length} فاتورة مسجلة`
                : `You have ${purchases.length} registered invoices`}
            </p>
          </div>

          <div className="purchases-search-box">
            <span>⌕</span>

            <input
              type="text"
              placeholder={
                ar
                  ? "ابحث عن فاتورة أو مورد..."
                  : "Search invoice or supplier..."
              }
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
          <table className="transactions-table purchases-table">
            <thead>
              <tr>
                <th>{ar ? "رقم الفاتورة" : "Invoice ID"}</th>
                <th>{ar ? "المورد" : "Supplier"}</th>
                <th>{ar ? "المنتج" : "Product"}</th>
                <th>{ar ? "الكمية" : "Quantity"}</th>
                <th>{ar ? "التاريخ" : "Date"}</th>
                <th>{ar ? "المبلغ" : "Amount"}</th>
                <th>{ar ? "الحالة" : "Status"}</th>
                <th>{ar ? "الإجراءات" : "Actions"}</th>
              </tr>
            </thead>

            <tbody>
              {filteredPurchases.length > 0 ? (
                filteredPurchases.map((purchase) => (
                  <tr key={purchase.id}>
                    <td>
                      <strong className="purchases-invoice-id">
                        #{String(purchase.id).slice(-6)}
                      </strong>
                    </td>

                    <td>
                      <div className="purchases-supplier-cell">
                        <div className="purchases-supplier-avatar">
                          {(purchase.supplier || "?").charAt(0).toUpperCase()}
                        </div>
                        <strong>{purchase.supplier}</strong>
                      </div>
                    </td>

                    <td>{purchase.productName || purchase.description}</td>
                    <td>{purchase.quantity || "-"}</td>
                    <td>{purchase.date}</td>

                    <td className="purchases-amount">
                      {formatCurrency(purchase.amount)}
                    </td>

                    <td>
                      <span
                        className={`status-badge ${
                          purchase.status === "Paid"
                            ? "completed"
                            : "pending"
                        }`}
                      >
                        {purchase.status === "Paid"
                          ? ar ? "مدفوعة" : "Paid"
                          : ar ? "معلّقة" : "Pending"}
                      </span>
                    </td>

                    <td>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="purchases-cancel-btn"
                          onClick={() => openEditModal(purchase)}
                        >
                          ✎ {ar ? "تعديل" : "Edit"}
                        </button>

                        <button
                          type="button"
                          onClick={() => printPurchaseInvoice(purchase)}
                          style={{
                            border: "1px solid #245b38",
                            background: "#245b38",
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
              ) : (
                <tr>
                  <td colSpan="8" className="purchases-empty">
                    <span>▤</span>

                    <strong>
                      {search
                        ? ar ? "لا توجد نتائج" : "No results found"
                        : ar ? "لا توجد مشتريات حتى الآن" : "No purchases yet"}
                    </strong>

                    <small>
                      {search
                        ? ar
                          ? "جرّب البحث بكلمة مختلفة."
                          : "Try searching with a different keyword."
                        : ar
                          ? "أضف أول فاتورة مشتريات وستظهر هنا."
                          : "Create your first purchase invoice and it will appear here."}
                    </small>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="purchases-table-footer">
          {ar
            ? `عرض ${filteredPurchases.length} من ${purchases.length} فاتورة`
            : `Showing ${filteredPurchases.length} of ${purchases.length} invoices`}
        </div>
      </div>

      {showModal && (
        <div
          className="purchases-modal-overlay"
          onClick={closeModal}
        >
          <div
            className="purchases-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="purchases-modal-header">
              <div>
                <h2>
                  {editingPurchase
                    ? ar ? "تعديل فاتورة المشتريات" : "Edit Purchase Invoice"
                    : ar ? "إضافة فاتورة مشتريات" : "Create Purchase Invoice"}
                </h2>
                <p>
                  {editingPurchase
                    ? ar
                      ? "عدّل بيانات الفاتورة ثم احفظ التغييرات."
                      : "Update the invoice details and save your changes."
                    : ar
                      ? "أدخل تفاصيل عملية الشراء الجديدة."
                      : "Enter the details of the new purchase."}
                </p>
              </div>

              <button
                type="button"
                className="purchases-modal-close"
                onClick={closeModal}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="purchases-form-group">
                <label>{ar ? "اسم المورد" : "Supplier Name"}</label>
                <input
                  name="supplier"
                  value={formData.supplier}
                  onChange={handleChange}
                  placeholder={ar ? "أدخل اسم المورد" : "Enter supplier name"}
                  required
                />
              </div>

              <div className="purchases-form-group">
                <label>{ar ? "المنتج" : "Product"}</label>

                <div style={{ position: "relative" }}>
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => handleProductSearch(e.target.value)}
                    onFocus={() => setShowProductResults(true)}
                    onBlur={() => {
                      window.setTimeout(() => setShowProductResults(false), 150);
                    }}
                    placeholder={
                      ar
                        ? "اكتب اسم المنتج للبحث..."
                        : "Type product name to search..."
                    }
                    autoComplete="off"
                    required={!formData.productId}
                  />

                  {showProductResults && productSearch.trim() && (
                    <div
                      style={{
                        position: "absolute",
                        top: "100%",
                        insetInline: 0,
                        zIndex: 1000,
                        maxHeight: "190px",
                        overflowY: "auto",
                        background: "#fff",
                        border: "1px solid #dbe2ea",
                        borderRadius: "10px",
                        boxShadow: "0 8px 24px rgba(15, 23, 42, 0.12)",
                      }}
                    >
                      {products
                        .filter((product) =>
                          String(product.name || "")
                            .toLowerCase()
                            .includes(productSearch.trim().toLowerCase())
                        )
                        .map((product) => (
                          <button
                            key={product.id}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => chooseProduct(product)}
                            style={{
                              display: "block",
                              width: "100%",
                              padding: "11px 14px",
                              border: 0,
                              borderBottom: "1px solid #eef1f5",
                              background: "#fff",
                              color: "#14213d",
                              textAlign: ar ? "right" : "left",
                              cursor: "pointer",
                            }}
                          >
                            {product.name}
                          </button>
                        ))}

                      {products.filter((product) =>
                        String(product.name || "")
                          .toLowerCase()
                          .includes(productSearch.trim().toLowerCase())
                      ).length === 0 && (
                        <div style={{ padding: "12px", color: "#64748b" }}>
                          {ar ? "لا توجد منتجات مطابقة" : "No matching products"}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {formData.productId && selectedProduct && (
                  <small style={{ color: "#16834a" }}>
                    {ar ? "تم اختيار: " : "Selected: "}
                    {selectedProduct.name}
                  </small>
                )}

                {products.length === 0 && (
                  <small>
                    {ar
                      ? "لا توجد منتجات. أضف منتجات أولاً من صفحة المنتجات."
                      : "No products available. Add products from the Products page first."}
                  </small>
                )}
              </div>

              <div className="purchases-form-group">
                <label>{ar ? "الكمية" : "Quantity"}</label>
                <input
                  type="number"
                  name="quantity"
                  value={formData.quantity}
                  onChange={handleChange}
                  min="1"
                  step="1"
                  required
                />
              </div>

              <div className="purchases-form-group">
                <label>
                  {ar ? "سعر شراء الوحدة (EGP)" : "Unit Purchase Price (EGP)"}
                </label>
                <input
                  type="number"
                  name="unitPrice"
                  value={formData.unitPrice}
                  onChange={handleChange}
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  required
                />
              </div>

              <div className="purchases-form-group">
                <label>{ar ? "إجمالي الفاتورة" : "Invoice Total"}</label>
                <input
                  type="text"
                  value={formatCurrency(purchaseAmount)}
                  readOnly
                />
              </div>

              <div className="purchases-form-group">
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

              <div className="purchases-modal-actions">
                <button
                  type="button"
                  className="purchases-cancel-btn"
                  onClick={closeModal}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>

                <button
                  type="submit"
                  className="primary-btn"
                  disabled={products.length === 0}
                >
                  {editingPurchase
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

export default Purchases;
