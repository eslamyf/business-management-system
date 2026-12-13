import { useCallback, useMemo, useState } from "react";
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
  customerId: "",
  productId: "",
  quantity: "1",
  status: "Paid",
  attachments: [],
};

export default function Sales() {
  const { language } = useLanguage();
  const { user } = useAuth();
  const { customers, products, sales, createSale, updateSale, deleteSale } = useData();
  const { showToast, confirm } = useToast();
  const ar = language === "ar";
  const canDelete = user?.role === "admin" || user?.role === "manager";
  const today = useMemo(() => getTodayDate(), []);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editingSale, setEditingSale] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [attachmentBusy, setAttachmentBusy] = useState(false);

  const selectedProduct = useMemo(
    () => products.find((p) => String(p.id) === String(formData.productId)),
    [products, formData.productId]
  );

  const quantity = Number(formData.quantity);
  const oldQuantity = Number(editingSale?.quantity || 0);

  const availableStock =
    Number(selectedProduct?.stock || 0) +
    (editingSale && String(editingSale.productId) === String(formData.productId)
      ? oldQuantity
      : 0);

  const unitPrice = Number(selectedProduct?.price || 0);
  const totalAmount = unitPrice * quantity;
  const money = useCallback(
    (val) => formatLocalizedMoney(val, ar, { minDecimals: 2, maxDecimals: 2 }),
    [ar]
  );

  const breakdown = useMemo(() => {
    const stats = {
      paid: { count: 0, sum: 0 },
      pending: { count: 0, sum: 0 },
      today: { count: 0, sum: 0 },
      total: { count: sales.length, sum: 0 },
    };

    for (const sale of sales) {
      const amount = Number(sale.amount || 0);
      stats.total.sum += amount;
      if (sale.status === "Paid") {
        stats.paid.count += 1;
        stats.paid.sum += amount;
      } else {
        stats.pending.count += 1;
        stats.pending.sum += amount;
      }
      if (sale.date === today) {
        stats.today.count += 1;
        stats.today.sum += amount;
      }
    }

    return stats;
  }, [sales, today]);

  const filteredSales = useMemo(() => {
    const query = search.trim().toLowerCase();

    return sales.filter((sale) => {
      const matchesStatus =
        statusFilter === "ALL" || sale.status === statusFilter;

      const d = sale.date || "";
      const matchesFrom = !dateFrom || d >= dateFrom;
      const matchesTo = !dateTo || d <= dateTo;

      const matchesSearch =
        !query ||
        `${sale.id} ${sale.customer || ""} ${sale.productName || ""} ${sale.description || ""}`
          .toLowerCase()
          .includes(query);

      return matchesStatus && matchesFrom && matchesTo && matchesSearch;
    });
  }, [sales, search, statusFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filteredSales.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedSales = useMemo(
    () => filteredSales.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredSales, safePage]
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

  async function handleAttachments(e) {
    const files = Array.from(e.target.files || []).slice(0, 5);
    setAttachmentBusy(true);
    try {
      const attachments = [];
      for (const file of files) {
        if (!["image/jpeg", "image/png", "application/pdf"].includes(file.type) || file.size > 5 * 1024 * 1024) {
          showToast(ar ? "يسمح بـ JPEG و JPG و PNG و PDF بحد أقصى 5 ميجا" : "Only JPEG, JPG, PNG and PDF up to 5 MB", "error");
          continue;
        }
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        attachments.push({ name: file.name, mimeType: file.type, size: file.size, data });
      }
      setFormData((current) => ({ ...current, attachments }));
    } finally {
      setAttachmentBusy(false);
    }
  }

  const resetForm = useCallback(() => {
    setFormData(INITIAL_FORM);
    setEditingSale(null);
  }, []);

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

  const closeModal = useCallback(() => {
    resetForm();
    setShowModal(false);
  }, [resetForm]);

  useEscapeKey(showModal, closeModal);

  function openPreview(sale) {
    const product = products.find((item) => String(item.id) === String(sale.productId));
    const customer = customers.find((item) => String(item.id) === String(sale.customerId));
    const productName = sale.productName || product?.name || sale.description || "—";
    const qty = Number(sale.quantity || 1);
    const price = Number(sale.unitPrice || product?.price || 0);
    const amount = Number(sale.amount || qty * price);
    const docNum = String(sale.id).slice(-8).toUpperCase();

    setPreviewDoc({
      kind: "sale",
      titleAr: "فاتورة بيع",
      titleEn: "Sales Invoice",
      number: docNum,
      date: sale.date || today,
      statusLabel: sale.status === "Paid" ? (ar ? "نقدي" : "Cash") : (ar ? "آجلة" : "Pending"),
      partyLabelAr: "العميل",
      partyLabelEn: "Customer",
      partyName: sale.customer || customer?.name || "—",
      partyMeta: customer?.phone ? `${ar ? "الهاتف:" : "Phone:"} ${customer.phone}` : "",
      columns: [
        { key: "line", labelAr: "السطر", labelEn: "#" },
        { key: "code", labelAr: "كود الصنف", labelEn: "SKU" },
        { key: "item", labelAr: "الصنف / البيان", labelEn: "Item" },
        { key: "qty", labelAr: "الكمية", labelEn: "Qty" },
        { key: "price", labelAr: "سعر الوحدة", labelEn: "Unit Price" },
        { key: "total", labelAr: "الإجمالي", labelEn: "Total" },
      ],
      rows: [
        {
          line: 1,
          code: String(sale.productId || "").slice(-6).toUpperCase() || "PRD",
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
      const rows = filteredSales.map((s) => ({
        [ar ? "رقم الفاتورة" : "Invoice #"]: String(s.id).slice(-8).toUpperCase(),
        [ar ? "العميل" : "Customer"]: s.customer,
        [ar ? "البيان" : "Description"]: s.productName || s.description,
        [ar ? "الكمية" : "Quantity"]: Number(s.quantity || 0),
        [ar ? "التاريخ" : "Date"]: s.date,
        [ar ? "المبلغ" : "Amount"]: Number(s.amount || 0),
        [ar ? "الحالة" : "Status"]: s.status,
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Sales");
      XLSX.writeFile(wb, `Mizan-Sales-${getTodayDate()}.xlsx`);
      showToast(ar ? "تم تصدير فواتير البيع بنجاح" : "Sales exported to Excel", "success");
    } catch {
      showToast(ar ? "مش قادرين نصدر الملف دلوقتي" : "Failed to export Excel", "error");
    }
  }

  async function handleDelete(sale) {
    const confirmed = await confirm({
      title: ar ? "مسح فاتورة البيع" : "Delete Sales Invoice",
      message: ar
        ? `متأكد إنك عايز تمسح الفاتورة #${String(sale.id).slice(-6)}؟ الكمية هترجع المخزن تلقائي.`
        : `Delete invoice #${String(sale.id).slice(-6)}? Stock will be restored automatically.`,
      confirmText: ar ? "امسح الفاتورة" : "Delete",
      cancelText: ar ? "إلغاء" : "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteSale(sale.id);
      showToast(ar ? "تم مسح الفاتورة بنجاح" : "Sale invoice deleted", "success");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "معرفناش نمسح الفاتورة.", "Failed to delete invoice."), "error");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!formData.customerId || !formData.productId) {
      showToast(ar ? "لو سمحت اختار العميل والصنف." : "Select a customer and product.", "error");
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      showToast(
        ar ? "الكمية لازم تكون رقم صحيح أكبر من صفر." : "Quantity must be a whole number greater than zero.",
        "error"
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customerId: formData.customerId,
        productId: formData.productId,
        quantity,
        status: formData.status,
        attachments: formData.attachments,
      };

      if (editingSale) {
        await updateSale(editingSale.id, payload);
        showToast(ar ? "تم تعديل الفاتورة بنجاح" : "Sales invoice updated", "success");
      } else {
        await createSale(payload);
        showToast(ar ? "تم تسجيل فاتورة البيع بنجاح" : "Sales invoice created", "success");
      }

      closeModal();
    } catch (err) {
      showToast(getLocalizedError(err, ar, "معرفناش نحفظ الفاتورة.", "Failed to save invoice."), "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="sales-page">
      <div className="erp-module-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المبيعات" : "SALES MANAGEMENT"}
          </span>
          <h1>{ar ? "فواتير البيع" : "Sales Invoices"}</h1>
          <p>
            {ar
              ? "تابع فواتير العملاء وحالات التحصيل واطبعها بجميع المقاسات."
              : "Issue and track customer invoices, payment status, and A4 print previews."}
          </p>
        </div>

        <button
          type="button"
          className="erp-btn-primary"
          onClick={openAddModal}
        >
          <i className="fa-solid fa-plus" aria-hidden="true" />
          <span>{ar ? "فاتورة بيع جديدة" : "New Sales Invoice"}</span>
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
          <span className="erp-summary-title">{ar ? "مبيعات النهاردة" : "Today's Sales"}</span>
          <strong className="erp-summary-count">{breakdown.today.count}</strong>
          <span className="erp-summary-sub">{ar ? "بإجمالي" : "Total Value"}</span>
          <strong className="erp-summary-value">{money(breakdown.today.sum)}</strong>
        </div>

        <div className="erp-summary-box">
          <span className="erp-summary-title">{ar ? "إجمالي المبيعات" : "All Sales"}</span>
          <strong className="erp-summary-count">{breakdown.total.count}</strong>
          <span className="erp-summary-sub">{ar ? "بإجمالي" : "Total Value"}</span>
          <strong className="erp-summary-value">{money(breakdown.total.sum)}</strong>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="erp-filter-card">
        <div className="erp-filter-field">
          <label htmlFor="sales-search">{ar ? "بحث" : "Search"}</label>
          <input
            id="sales-search"
            type="text"
            placeholder={ar ? "دوّر برقم الفاتورة، العميل، أو الصنف..." : "Invoice #, customer, item..."}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="erp-filter-field">
          <label htmlFor="sales-status">{ar ? "حالة السداد" : "Status"}</label>
          <select
            id="sales-status"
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
          <label htmlFor="sales-from">{ar ? "من تاريخ" : "From Date"}</label>
          <input
            id="sales-from"
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="erp-filter-field">
          <label htmlFor="sales-to">{ar ? "إلى تاريخ" : "To Date"}</label>
          <input
            id="sales-to"
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <button type="button" className="erp-btn-secondary" onClick={resetFilters}>
          <i className="fa-solid fa-rotate-left" aria-hidden="true" />
          <span>{ar ? "إعادة ضبط" : "Reset"}</span>
        </button>
      </section>

      {/* Table Card */}
      <div className="erp-table-card">
        <div className="erp-table-toolbar">
          <div className="erp-toolbar-group">
            <button type="button" className="erp-btn-export" onClick={handleExportList}>
              <i className="fa-solid fa-file-excel" aria-hidden="true" />
              <span>{ar ? "تصدير" : "Export"}</span>
            </button>
            <span className="erp-count-chip">
              {filteredSales.length} {ar ? "فاتورة" : "Invoices"}
            </span>
          </div>

          <div className="erp-toolbar-group">
            <button type="button" className="erp-btn-primary" onClick={openAddModal}>
              <i className="fa-solid fa-plus" aria-hidden="true" />
              <span>{ar ? "إضافة" : "Add"}</span>
            </button>
          </div>
        </div>

        <div className="transactions-table-wrap">
          <table className="transactions-table sales-table">
            <thead>
              <tr>
                <th>{ar ? "رقم الفاتورة" : "Invoice #"}</th>
                <th>{ar ? "العميل" : "Customer"}</th>
                <th>{ar ? "الصنف / البيان" : "Description"}</th>
                <th>{ar ? "الكمية" : "Qty"}</th>
                <th>{ar ? "التاريخ" : "Date"}</th>
                <th>{ar ? "المبلغ" : "Amount"}</th>
                <th>{ar ? "الحالة" : "Status"}</th>
                <th>{ar ? "الإجراءات" : "Actions"}</th>
              </tr>
            </thead>

            <tbody>
              {paginatedSales.length === 0 ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: "center", padding: "28px" }}>
                    {ar ? "مفيش فواتير بيع مطابقة للبحث." : "No matching sales invoices found."}
                  </td>
                </tr>
              ) : (
                paginatedSales.map((sale) => (
                  <tr key={sale.id}>
                    <td>
                      <strong>#{String(sale.id).slice(-6).toUpperCase()}</strong>
                    </td>
                    <td>{sale.customer}</td>
                    <td>{sale.productName || sale.description}</td>
                    <td>{sale.quantity || 1}</td>
                    <td>{sale.date}</td>
                    <td>
                      <strong>{money(sale.amount)}</strong>
                    </td>
                    <td>
                      <span
                        className={
                          sale.status === "Paid"
                            ? "status-badge status-paid"
                            : "status-badge status-pending"
                        }
                      >
                        {sale.status === "Paid"
                          ? ar ? "نقدي" : "Cash"
                          : ar ? "آجلة" : "Pending"}
                      </span>
                    </td>
                    <td>
                      <div className="table-actions-row">
                        <button
                          type="button"
                          className="table-action-btn print"
                          onClick={() => openPreview(sale)}
                        >
                          <i className="fa-solid fa-print" aria-hidden="true" />
                          <span>{ar ? "طباعة" : "Print"}</span>
                        </button>

                        <button
                          type="button"
                          className="table-action-btn"
                          onClick={() => openEditModal(sale)}
                        >
                          <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                          <span>{ar ? "تعديل" : "Edit"}</span>
                        </button>

                        {canDelete && (
                          <button
                            type="button"
                            className="table-action-btn danger"
                            onClick={() => handleDelete(sale)}
                            aria-label={ar ? "حذف" : "Delete"}
                          >
                            <i className="fa-solid fa-trash" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="sales-table-footer table-footer-split" style={{ padding: "12px 16px" }}>
          <span>
            {ar
              ? `ظاهر ${paginatedSales.length} من إجمالي ${filteredSales.length} فاتورة`
              : `Showing ${paginatedSales.length} of ${filteredSales.length} invoices`}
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
          className="sales-modal-overlay"
          onClick={closeModal}
          role="dialog"
          aria-modal="true"
          aria-label={
            editingSale
              ? ar ? "تعديل فاتورة البيع" : "Edit Sales Invoice"
              : ar ? "إنشاء فاتورة بيع" : "Create Sales Invoice"
          }
        >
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
                    ? "اختار العميل والصنف واكتب الكمية."
                    : "Select a customer and product, then enter quantity."}
                </p>
              </div>

              <button
                type="button"
                className="sales-modal-close"
                onClick={closeModal}
                aria-label={ar ? "إغلاق" : "Close"}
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
                  <option value="">{ar ? "اختار العميل" : "Select customer"}</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>

                {customers.length === 0 && (
                  <small>
                    {ar
                      ? "مفيش عملاء لسه. ضيف عميل الأول."
                      : "No customers available. Add a customer first."}
                  </small>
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
                  <option value="">{ar ? "اختار الصنف" : "Select product"}</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — {money(product.price)} (
                      {ar ? "الموجود" : "Available"}:{" "}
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
                  <small>
                    {ar
                      ? "مفيش أصناف لسه. ضيف صنف الأول."
                      : "No products available. Add a product first."}
                  </small>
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
                        ? `المتاح بعد حساب الفاتورة القديمة: ${availableStock} قطعة`
                        : `Available including old invoice: ${availableStock} units`
                      : ar
                        ? `الموجود في المخزن: ${availableStock} قطعة`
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
                  <option value="Paid">{ar ? "نقدي" : "Cash"}</option>
                  <option value="Pending">{ar ? "آجلة" : "Pending"}</option>
                </select>
              </div>

              <div className="sales-form-group">
                <label>{ar ? "الإجمالي المتوقع" : "Estimated Total"}</label>
                <div>
                  <strong>{money(totalAmount)}</strong>
                </div>
              </div>

              <div className="sales-form-group">
                <label>{ar ? "المرفقات (JPEG / JPG / PNG / PDF)" : "Attachments (JPEG / JPG / PNG / PDF)"}</label>
                <input type="file" accept=".jpeg,.jpg,.png,.pdf" multiple onChange={handleAttachments} disabled={attachmentBusy} />
                <small>{ar ? "حد أقصى 5 ميجا لكل ملف" : "Maximum 5 MB per file"}</small>
              </div>

              <div className="sales-modal-actions">
                <button
                  type="button"
                  className="sales-cancel-btn"
                  onClick={closeModal}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>

                <button type="submit" className="primary-btn" disabled={submitting}>
                  {submitting
                    ? ar ? "جاري الحفظ..." : "Saving..."
                    : editingSale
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
