import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Pagination from "../components/Pagination";
import PrintPreviewModal from "../components/PrintPreviewModal";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { formatLocalizedMoney, getTodayDate } from "../utils/formatters";

const PAGE_SIZE = 10;

const INITIAL_FORM = {
  supplier: "",
  productId: "",
  quantity: "1",
  unitPrice: "",
  status: "Paid",
};

function Purchases() {
  const { language } = useLanguage();
  const { user } = useAuth();
  const { showToast, confirm } = useToast();
  const ar = language === "ar";
  const canDelete = user?.role === "admin" || user?.role === "manager";

  const {
    products,
    purchases,
    createPurchase,
    updatePurchase,
    deletePurchase,
  } = useData();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [showProductResults, setShowProductResults] = useState(false);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [previewDoc, setPreviewDoc] = useState(null);

  const blurTimeoutRef = useRef(null);
  const today = useMemo(() => getTodayDate(), []);

  useEffect(() => {
    return () => {
      if (blurTimeoutRef.current) {
        window.clearTimeout(blurTimeoutRef.current);
      }
    };
  }, []);

  const selectedProduct = useMemo(
    () => products.find((product) => String(product.id) === String(formData.productId)),
    [products, formData.productId]
  );

  const filteredModalProducts = useMemo(() => {
    const query = productSearch.trim().toLowerCase();
    if (!query) return [];
    return products.filter((product) =>
      String(product.name || "").toLowerCase().includes(query)
    );
  }, [products, productSearch]);

  const quantity = Number(formData.quantity);
  const unitPrice = Number(formData.unitPrice);
  const purchaseAmount = quantity * unitPrice;
  const money = useCallback(
    (val) => formatLocalizedMoney(val, ar, { minDecimals: 2, maxDecimals: 2 }),
    [ar]
  );

  const breakdown = useMemo(() => {
    const stats = {
      paid: { count: 0, sum: 0 },
      pending: { count: 0, sum: 0 },
      today: { count: 0, sum: 0 },
      total: { count: purchases.length, sum: 0 },
    };

    for (const purchase of purchases) {
      const amount = Number(purchase.amount || 0);
      stats.total.sum += amount;
      if (purchase.status === "Paid") {
        stats.paid.count += 1;
        stats.paid.sum += amount;
      } else {
        stats.pending.count += 1;
        stats.pending.sum += amount;
      }
      if (purchase.date === today) {
        stats.today.count += 1;
        stats.today.sum += amount;
      }
    }

    return stats;
  }, [purchases, today]);

  const filteredPurchases = useMemo(() => {
    const query = search.trim().toLowerCase();

    return purchases.filter((purchase) => {
      const matchesStatus =
        statusFilter === "ALL" || purchase.status === statusFilter;

      const d = purchase.date || "";
      const matchesFrom = !dateFrom || d >= dateFrom;
      const matchesTo = !dateTo || d <= dateTo;

      const matchesSearch =
        !query ||
        `${purchase.id} ${purchase.supplier || ""} ${purchase.description || ""} ${purchase.productName || ""}`
          .toLowerCase()
          .includes(query);

      return matchesStatus && matchesFrom && matchesTo && matchesSearch;
    });
  }, [purchases, search, statusFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filteredPurchases.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedPurchases = useMemo(
    () => filteredPurchases.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredPurchases, safePage]
  );

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((current) => ({ ...current, [name]: value }));
  }

  function handleProductSearch(value) {
    setProductSearch(value);
    setShowProductResults(true);
    setFormData((current) => ({ ...current, productId: "", unitPrice: "" }));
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

  const resetForm = useCallback(() => {
    setFormData(INITIAL_FORM);
    setProductSearch("");
    setShowProductResults(false);
    setEditingPurchase(null);
  }, []);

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

  const closeModal = useCallback(() => {
    setShowModal(false);
    resetForm();
  }, [resetForm]);

  useEscapeKey(showModal, closeModal);

  function openPreview(purchase) {
    const product = products.find((p) => String(p.id || p._id) === String(purchase.productId));
    const productName = purchase.productName || product?.name || purchase.description || "—";
    const qty = Number(purchase.quantity || 1);
    const price = Number(purchase.unitPrice || 0);
    const amount = Number(purchase.amount || qty * price);
    const rawNum = purchase.invoiceNumber || purchase.id || purchase._id || "0000";
    const docNum = String(rawNum).slice(-8).toUpperCase();

    setPreviewDoc({
      kind: "purchase",
      titleAr: "فاتورة شراء",
      titleEn: "Purchase Invoice",
      number: docNum,
      date: purchase.date || today,
      statusLabel: purchase.status === "Paid" ? (ar ? "نقدي" : "Cash") : (ar ? "آجلة" : "Pending"),
      partyLabelAr: "المورد",
      partyLabelEn: "Supplier",
      partyName: purchase.supplier || "—",
      columns: [
        { key: "line", labelAr: "السطر", labelEn: "#" },
        { key: "code", labelAr: "كود الصنف", labelEn: "SKU" },
        { key: "item", labelAr: "الصنف", labelEn: "Item" },
        { key: "qty", labelAr: "الكمية", labelEn: "Qty" },
        { key: "price", labelAr: "سعر الشراء", labelEn: "Unit Cost" },
        { key: "total", labelAr: "الإجمالي", labelEn: "Total" },
      ],
      rows: [
        {
          line: 1,
          code: String(purchase.productId || "").slice(-6).toUpperCase() || "PRD",
          item: productName,
          qty,
          price: price.toFixed(2),
          total: amount.toFixed(2),
        },
      ],
      totalAmount: amount,
    });
  }

  async function handleExportList() {
    try {
      const XLSX = await import("xlsx");
      const rows = filteredPurchases.map((p) => ({
        [ar ? "رقم الفاتورة" : "Invoice #"]: String(p.id).slice(-8).toUpperCase(),
        [ar ? "المورد" : "Supplier"]: p.supplier,
        [ar ? "المنتج" : "Product"]: p.productName || p.description,
        [ar ? "الكمية" : "Quantity"]: Number(p.quantity || 0),
        [ar ? "التاريخ" : "Date"]: p.date,
        [ar ? "المبلغ" : "Amount"]: Number(p.amount || 0),
        [ar ? "الحالة" : "Status"]: p.status,
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Purchases");
      XLSX.writeFile(wb, `Mizan-Purchases-${getTodayDate()}.xlsx`);
      showToast(ar ? "تم تصدير فواتير الشراء بنجاح" : "Purchases exported to Excel", "success");
    } catch {
      showToast(ar ? "مش قادرين نصدر الملف دلوقتي" : "Failed to export Excel", "error");
    }
  }

  async function handleDelete(purchase) {
    const confirmed = await confirm({
      title: ar ? "مسح فاتورة الشراء" : "Delete Purchase Invoice",
      message: ar
        ? `متأكد إنك عايز تمسح فاتورة الشراء #${String(purchase.id).slice(-6)}؟ المخزن هيتظبط تلقائي.`
        : `Delete purchase invoice #${String(purchase.id).slice(-6)}? Stock will be adjusted automatically.`,
      confirmText: ar ? "امسح الفاتورة" : "Delete",
      cancelText: ar ? "إلغاء" : "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await deletePurchase(purchase.id);
      showToast(ar ? "تم مسح فاتورة الشراء بنجاح" : "Purchase invoice deleted", "success");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "معرفناش نمسح الفاتورة.", "Failed to delete purchase."), "error");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!formData.productId) {
      showToast(ar ? "لو سمحت اختار صنف من القايمة." : "Please select a product from the list.", "error");
      return;
    }

    if (
      !formData.supplier.trim() ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0
    ) {
      showToast(ar ? "اتأكد من البيانات اللي دخلتها." : "Please enter valid purchase details.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        supplier: formData.supplier.trim(),
        productId: formData.productId,
        quantity,
        unitPrice,
        status: formData.status,
      };

      if (editingPurchase) {
        await updatePurchase(editingPurchase.id, payload);
        showToast(ar ? "تم تعديل فاتورة الشراء بنجاح" : "Purchase invoice updated", "success");
      } else {
        await createPurchase(payload);
        showToast(ar ? "تم تسجيل فاتورة الشراء بنجاح" : "Purchase invoice created", "success");
      }
      closeModal();
    } catch (err) {
      showToast(getLocalizedError(err, ar, "معرفناش نحفظ فاتورة الشراء.", "Failed to save purchase."), "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="purchases-page">
      <div className="erp-module-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المشتريات والموردين" : "PURCHASES & SUPPLY"}
          </span>
          <h1>{ar ? "فواتير الشراء" : "Purchase Invoices"}</h1>
          <p>
            {ar
              ? "سجّل فواتير الموردين، حدّث المخزن تلقائي، واطبعها بجميع المقاسات."
              : "Record supplier invoices, auto-update stock, and print A4 purchase slips."}
          </p>
        </div>

        <button
          type="button"
          className="erp-btn-primary"
          onClick={openAddModal}
        >
          <AppIcon name="fa-solid fa-plus" size={15} />
          <span>{ar ? "فاتورة شراء جديدة" : "New Purchase"}</span>
        </button>
      </div>

      {/* 4-Column Breakdown Strip */}
      <section className="erp-summary-strip">
        <div className="erp-summary-box">
          <span className="erp-summary-title">{ar ? "فواتير نقدية" : "Cash Invoices"}</span>
          <strong className="erp-summary-count">{breakdown.paid.count}</strong>
          <span className="erp-summary-sub">{ar ? "بإجمالي" : "Total Value"}</span>
          <strong className="erp-summary-value">{money(breakdown.paid.sum)}</strong>
        </div>

        <div className="erp-summary-box amber">
          <span className="erp-summary-title">{ar ? "فواتير آجلة" : "Pending Invoices"}</span>
          <strong className="erp-summary-count">{breakdown.pending.count}</strong>
          <span className="erp-summary-sub">{ar ? "بإجمالي" : "Total Value"}</span>
          <strong className="erp-summary-value">{money(breakdown.pending.sum)}</strong>
        </div>

        <div className="erp-summary-box slate">
          <span className="erp-summary-title">{ar ? "مشتريات النهاردة" : "Today's Purchases"}</span>
          <strong className="erp-summary-count">{breakdown.today.count}</strong>
          <span className="erp-summary-sub">{ar ? "بإجمالي" : "Total Value"}</span>
          <strong className="erp-summary-value">{money(breakdown.today.sum)}</strong>
        </div>

        <div className="erp-summary-box">
          <span className="erp-summary-title">{ar ? "إجمالي المشتريات" : "All Purchases"}</span>
          <strong className="erp-summary-count">{breakdown.total.count}</strong>
          <span className="erp-summary-sub">{ar ? "بإجمالي" : "Total Value"}</span>
          <strong className="erp-summary-value">{money(breakdown.total.sum)}</strong>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="erp-filter-card">
        <div className="erp-filter-field">
          <label htmlFor="pur-search">{ar ? "بحث" : "Search"}</label>
          <input
            id="pur-search"
            type="text"
            placeholder={ar ? "دوّر برقم الفاتورة، المورد، أو الصنف..." : "Invoice #, supplier, item..."}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="erp-filter-field">
          <label htmlFor="pur-status">{ar ? "حالة السداد" : "Status"}</label>
          <select
            id="pur-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">{ar ? "الكل" : "All Statuses"}</option>
            <option value="Paid">{ar ? "نقدي" : "Cash"}</option>
            <option value="Pending">{ar ? "آجلة" : "Pending"}</option>
          </select>
        </div>

        <div className="erp-filter-field">
          <label htmlFor="pur-from">{ar ? "من تاريخ" : "From Date"}</label>
          <input
            id="pur-from"
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="erp-filter-field">
          <label htmlFor="pur-to">{ar ? "إلى تاريخ" : "To Date"}</label>
          <input
            id="pur-to"
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <button type="button" className="erp-btn-secondary" onClick={resetFilters}>
          <AppIcon name="fa-solid fa-rotate-left" size={15} />
          <span>{ar ? "إعادة ضبط" : "Reset"}</span>
        </button>
      </section>

      {/* Table Card */}
      <div className="erp-table-card">
        <div className="erp-table-toolbar">
          <div className="erp-toolbar-group">
            <button type="button" className="erp-btn-export" onClick={handleExportList}>
              <AppIcon name="fa-solid fa-file-excel" size={15} />
              <span>{ar ? "تصدير" : "Export"}</span>
            </button>
            <span className="erp-count-chip">
              {filteredPurchases.length} {ar ? "فاتورة" : "Invoices"}
            </span>
          </div>

          <div className="erp-toolbar-group">
            <button type="button" className="erp-btn-primary" onClick={openAddModal}>
              <AppIcon name="fa-solid fa-plus" size={15} />
              <span>{ar ? "إضافة" : "Add"}</span>
            </button>
          </div>
        </div>

        <div className="transactions-table-wrap">
          <table className="transactions-table purchases-table">
            <thead>
              <tr>
                <th>{ar ? "رقم الفاتورة" : "Invoice #"}</th>
                <th>{ar ? "المورد" : "Supplier"}</th>
                <th>{ar ? "المنتج" : "Product"}</th>
                <th>{ar ? "الكمية" : "Qty"}</th>
                <th>{ar ? "التاريخ" : "Date"}</th>
                <th>{ar ? "المبلغ" : "Amount"}</th>
                <th>{ar ? "الحالة" : "Status"}</th>
                <th>{ar ? "الإجراءات" : "Actions"}</th>
              </tr>
            </thead>

            <tbody>
              {paginatedPurchases.length > 0 ? (
                paginatedPurchases.map((purchase) => (
                  <tr key={purchase.id}>
                    <td>
                      <strong className="purchases-invoice-id">
                        #{String(purchase.id).slice(-6).toUpperCase()}
                      </strong>
                    </td>

                    <td>
                      <strong>{purchase.supplier}</strong>
                    </td>

                    <td>{purchase.productName || purchase.description}</td>
                    <td>{purchase.quantity || "-"}</td>
                    <td>{purchase.date}</td>

                    <td className="purchases-amount">
                      {money(purchase.amount)}
                    </td>

                    <td>
                      <span
                        className={`status-badge ${
                          purchase.status === "Paid" ? "completed" : "pending"
                        }`}
                      >
                        {purchase.status === "Paid"
                          ? ar ? "نقدي" : "Cash"
                          : ar ? "آجلة" : "Pending"}
                      </span>
                    </td>

                    <td>
                      <div className="table-actions-row">
                        <button
                          type="button"
                          className="table-action-btn print"
                          onClick={() => openPreview(purchase)}
                        >
                          <AppIcon name="fa-solid fa-print" size={15} />
                          <span>{ar ? "طباعة" : "Print"}</span>
                        </button>

                        <button
                          type="button"
                          className="table-action-btn"
                          onClick={() => openEditModal(purchase)}
                        >
                          <AppIcon name="fa-solid fa-pen-to-square" size={15} />
                          <span>{ar ? "تعديل" : "Edit"}</span>
                        </button>

                        {canDelete && (
                          <button
                            type="button"
                            className="table-action-btn danger"
                            onClick={() => handleDelete(purchase)}
                            aria-label={ar ? "حذف" : "Delete"}
                          >
                            <AppIcon name="fa-solid fa-trash" size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="purchases-empty">
                    <strong>
                      {ar ? "مفيش فواتير شراء مطابقة" : "No matching purchase invoices"}
                    </strong>
                    <small>
                      {ar
                        ? "ضيف أول فاتورة شراء وهتظهر هنا علطول."
                        : "Create your first purchase invoice and it will appear here."}
                    </small>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="purchases-table-footer table-footer-split" style={{ padding: "12px 16px" }}>
          <span>
            {ar
              ? `ظاهر ${paginatedPurchases.length} من إجمالي ${filteredPurchases.length} فاتورة`
              : `Showing ${paginatedPurchases.length} of ${filteredPurchases.length} invoices`}
          </span>
          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
            isArabic={ar}
          />
        </div>
      </div>

      {showModal && (
        <div
          className="purchases-modal-overlay"
          onClick={closeModal}
          role="dialog"
          aria-modal="true"
          aria-label={
            editingPurchase
              ? ar ? "تعديل فاتورة المشتريات" : "Edit Purchase Invoice"
              : ar ? "إضافة فاتورة مشتريات" : "Create Purchase Invoice"
          }
        >
          <div className="purchases-modal" onClick={(e) => e.stopPropagation()}>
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
                aria-label={ar ? "إغلاق" : "Close"}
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
                  maxLength={120}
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
                      if (blurTimeoutRef.current) {
                        window.clearTimeout(blurTimeoutRef.current);
                      }
                      blurTimeoutRef.current = window.setTimeout(
                        () => setShowProductResults(false),
                        150
                      );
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
                        border: "1px solid #d0d8e0",
                        borderRadius: "6px",
                        boxShadow: "0 8px 24px rgba(15, 23, 42, 0.12)",
                      }}
                    >
                      {filteredModalProducts.length > 0 ? (
                        filteredModalProducts.map((product) => (
                          <button
                            key={product.id}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => chooseProduct(product)}
                            style={{
                              display: "block",
                              width: "100%",
                              padding: "10px 14px",
                              border: 0,
                              borderBottom: "1px solid #eef1f5",
                              background: "#fff",
                              color: "#182322",
                              textAlign: ar ? "right" : "left",
                              cursor: "pointer",
                            }}
                          >
                            {product.name}
                          </button>
                        ))
                      ) : (
                        <div style={{ padding: "12px", color: "#64748b" }}>
                          {ar ? "لا توجد منتجات مطابقة" : "No matching products"}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {formData.productId && selectedProduct && (
                  <small style={{ color: "#1769ff" }}>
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
                  {ar ? "سعر شراء القطعة (ج.م)" : "Unit Purchase Price (EGP)"}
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
                  value={money(purchaseAmount)}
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
                  <option value="Paid">{ar ? "نقدي" : "Cash"}</option>
                  <option value="Pending">{ar ? "آجلة" : "Pending"}</option>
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
                  disabled={products.length === 0 || submitting}
                >
                  {submitting
                    ? ar ? "جاري الحفظ..." : "Saving..."
                    : editingPurchase
                      ? ar ? "حفظ التعديلات" : "Save Changes"
                      : ar ? "حفظ الفاتورة" : "Save Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PrintPreviewModal documentData={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}

export default Purchases;
