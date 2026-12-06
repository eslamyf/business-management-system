import { useCallback, useMemo, useState } from "react";
import Pagination from "../components/Pagination";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { formatCurrencyEGP, getTodayDate } from "../utils/formatters";
import { printSalesInvoice } from "../utils/invoiceTemplates";

const PAGE_SIZE = 10;

const INITIAL_FORM = {
  customerId: "",
  productId: "",
  quantity: "1",
  status: "Paid",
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
  const [page, setPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [editingSale, setEditingSale] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState(INITIAL_FORM);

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

  const { totalSales, todaySales, paidInvoices } = useMemo(() => {
    let total = 0;
    let todayTotal = 0;
    let paidCount = 0;

    for (const sale of sales) {
      const amount = Number(sale.amount || 0);
      total += amount;
      if (sale.date === today) todayTotal += amount;
      if (sale.status === "Paid") paidCount += 1;
    }

    return { totalSales: total, todaySales: todayTotal, paidInvoices: paidCount };
  }, [sales, today]);

  const filteredSales = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return sales;

    return sales.filter((sale) =>
      `${sale.id} ${sale.customer || ""} ${sale.description || ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [sales, search]);

  const totalPages = Math.max(1, Math.ceil(filteredSales.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedSales = useMemo(
    () => filteredSales.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredSales, safePage]
  );

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((current) => ({ ...current, [name]: value }));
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

  async function handleDelete(sale) {
    const confirmed = await confirm({
      title: ar ? "حذف فاتورة البيع" : "Delete Sales Invoice",
      message: ar
        ? `هل تريد حذف الفاتورة #${String(sale.id).slice(-6)}؟ سيتم استرجاع الكمية للمخزون تلقائيًا.`
        : `Delete invoice #${String(sale.id).slice(-6)}? Stock will be restored automatically.`,
      confirmText: ar ? "حذف الفاتورة" : "Delete",
      cancelText: ar ? "إلغاء" : "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteSale(sale.id);
      showToast(ar ? "تم حذف الفاتورة بنجاح" : "Sale invoice deleted", "success");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حذف الفاتورة.", "Failed to delete invoice."), "error");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!formData.customerId || !formData.productId) {
      showToast(ar ? "من فضلك اختر العميل والمنتج." : "Select a customer and product.", "error");
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      showToast(
        ar ? "الكمية يجب أن تكون رقمًا صحيحًا أكبر من صفر." : "Quantity must be a whole number greater than zero.",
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
      };

      if (editingSale) {
        await updateSale(editingSale.id, payload);
        showToast(ar ? "تم تحديث الفاتورة بنجاح" : "Sales invoice updated", "success");
      } else {
        await createSale(payload);
        showToast(ar ? "تم إنشاء فاتورة البيع بنجاح" : "Sales invoice created", "success");
      }

      closeModal();
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حفظ الفاتورة.", "Failed to save invoice."), "error");
    } finally {
      setSubmitting(false);
    }
  }

  function handlePrintInvoice(sale) {
    const opened = printSalesInvoice({ sale, products, customers, isArabic: ar });
    if (!opened) {
      showToast(
        ar
          ? "يرجى السماح بفتح النوافذ المنبثقة لطباعة الفاتورة."
          : "Please allow pop-ups to print the invoice.",
        "error"
      );
    }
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

        <button
          type="button"
          className="primary-btn sales-create-btn"
          onClick={openAddModal}
        >
          <i className="fa-solid fa-plus" aria-hidden="true" />
          {ar ? "إنشاء عملية بيع" : "Create Sale"}
        </button>
      </div>

      <div className="sales-stats">
        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon blue"><i className="fa-solid fa-arrow-trend-up" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "إجمالي المبيعات" : "Total Sales"}</span>
            <h2>{formatCurrencyEGP(totalSales)}</h2>
            <small>{ar ? "قيمة جميع عمليات البيع" : "Total sales revenue"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon purple"><i className="fa-solid fa-file-invoice" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "عدد الفواتير" : "Total Invoices"}</span>
            <h2>{sales.length}</h2>
            <small>{ar ? "جميع فواتير البيع" : "All sales invoices"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon green"><i className="fa-solid fa-circle-check" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "الفواتير المدفوعة" : "Paid Invoices"}</span>
            <h2>{paidInvoices}</h2>
            <small>{ar ? "فواتير تم سدادها" : "Successfully paid invoices"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon orange"><i className="fa-solid fa-clock" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "مبيعات اليوم" : "Today's Sales"}</span>
            <h2>{formatCurrencyEGP(todaySales)}</h2>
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
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <input
              type="text"
              placeholder={
                ar ? "ابحث عن فاتورة أو عميل..." : "Search invoice or customer..."
              }
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />

            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                aria-label={ar ? "مسح البحث" : "Clear search"}
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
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
              {paginatedSales.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: "center", padding: "25px" }}>
                    {ar ? "لا توجد فواتير مبيعات." : "No sales invoices found."}
                  </td>
                </tr>
              ) : (
                paginatedSales.map((sale) => (
                  <tr key={sale.id}>
                    <td>#{String(sale.id).slice(-6)}</td>
                    <td>{sale.customer}</td>
                    <td>{sale.description}</td>
                    <td>{sale.date}</td>
                    <td>{formatCurrencyEGP(sale.amount)}</td>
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
                      <div className="table-actions-row">
                        <button
                          type="button"
                          className="table-action-btn"
                          onClick={() => openEditModal(sale)}
                        >
                          <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                          {ar ? "تعديل" : "Edit"}
                        </button>

                        <button
                          type="button"
                          className="table-action-btn print"
                          onClick={() => handlePrintInvoice(sale)}
                        >
                          <i className="fa-solid fa-print" aria-hidden="true" />
                          {ar ? "طباعة" : "Print"}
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

        <div className="sales-table-footer table-footer-split">
          <span>
            {ar
              ? `عرض ${paginatedSales.length} من ${filteredSales.length} فاتورة`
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
                    ? "اختر العميل والمنتج وحدد الكمية."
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
                  <option value="">{ar ? "اختر العميل" : "Select customer"}</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>

                {customers.length === 0 && (
                  <small>
                    {ar
                      ? "لا يوجد عملاء. أضف عميلاً أولاً."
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
                  <option value="">{ar ? "اختر المنتج" : "Select product"}</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — {formatCurrencyEGP(product.price)} (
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
                  <small>
                    {ar
                      ? "لا توجد منتجات. أضف منتجاً أولاً."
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
                  <strong>{formatCurrencyEGP(totalAmount)}</strong>
                </div>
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
    </div>
  );
}
