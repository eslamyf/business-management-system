import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Pagination from "../components/Pagination";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { formatCurrencyEGP, getTodayDate } from "../utils/formatters";
import { printPurchaseInvoice } from "../utils/invoiceTemplates";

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
  const [page, setPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [showProductResults, setShowProductResults] = useState(false);
  const [formData, setFormData] = useState(INITIAL_FORM);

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

  const { totalPurchases, todayPurchases, paidInvoices } = useMemo(() => {
    let total = 0;
    let todayTotal = 0;
    let paidCount = 0;

    for (const purchase of purchases) {
      const amount = Number(purchase.amount || 0);
      total += amount;
      if (purchase.date === today) todayTotal += amount;
      if (purchase.status === "Paid") paidCount += 1;
    }

    return {
      totalPurchases: total,
      todayPurchases: todayTotal,
      paidInvoices: paidCount,
    };
  }, [purchases, today]);

  const filteredPurchases = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return purchases;

    return purchases.filter((purchase) =>
      `${purchase.id} ${purchase.supplier || ""} ${purchase.description || ""} ${purchase.productName || ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [purchases, search]);

  const totalPages = Math.max(1, Math.ceil(filteredPurchases.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedPurchases = useMemo(
    () => filteredPurchases.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredPurchases, safePage]
  );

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

  async function handleDelete(purchase) {
    const confirmed = await confirm({
      title: ar ? "حذف فاتورة المشتريات" : "Delete Purchase Invoice",
      message: ar
        ? `هل تريد حذف فاتورة المشتريات #${String(purchase.id).slice(-6)}؟ سيتم تعديل المخزون تلقائيًا.`
        : `Delete purchase invoice #${String(purchase.id).slice(-6)}? Stock will be adjusted automatically.`,
      confirmText: ar ? "حذف الفاتورة" : "Delete",
      cancelText: ar ? "إلغاء" : "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await deletePurchase(purchase.id);
      showToast(ar ? "تم حذف فاتورة المشتريات بنجاح" : "Purchase invoice deleted", "success");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حذف الفاتورة.", "Failed to delete purchase."), "error");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();

    if (!formData.productId) {
      showToast(ar ? "من فضلك اختر منتجًا من القائمة." : "Please select a product from the list.", "error");
      return;
    }

    if (
      !formData.supplier.trim() ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0
    ) {
      showToast(ar ? "من فضلك أدخل بيانات صحيحة." : "Please enter valid purchase details.", "error");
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
        showToast(ar ? "تم تحديث فاتورة المشتريات بنجاح" : "Purchase invoice updated", "success");
      } else {
        await createPurchase(payload);
        showToast(ar ? "تم إنشاء فاتورة المشتريات بنجاح" : "Purchase invoice created", "success");
      }
      closeModal();
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حفظ فاتورة المشتريات.", "Failed to save purchase."), "error");
    } finally {
      setSubmitting(false);
    }
  }

  function handlePrintInvoice(purchase) {
    const opened = printPurchaseInvoice({ purchase, products, isArabic: ar });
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
    <div className="purchases-page">
      <div className="purchases-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المشتريات" : "PURCHASES MANAGEMENT"}
          </span>

          <h1 className="purchases-title">{ar ? "المشتريات" : "Purchases"}</h1>

          <p>
            {ar
              ? "تابع مشترياتك وإدارة فواتير الموردين من مكان واحد."
              : "Track purchases and manage supplier invoices in one place."}
          </p>
        </div>

        <button
          type="button"
          className="primary-btn purchases-create-btn"
          onClick={openAddModal}
        >
          <i className="fa-solid fa-plus" aria-hidden="true" />
          {ar ? "إضافة عملية شراء" : "Create Purchase"}
        </button>
      </div>

      <div className="purchases-stats">
        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon blue"><i className="fa-solid fa-cart-shopping" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "إجمالي المشتريات" : "Total Purchases"}</span>
            <h2>{formatCurrencyEGP(totalPurchases)}</h2>
            <small>{ar ? "قيمة جميع المشتريات" : "Total purchase value"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon purple"><i className="fa-solid fa-file-invoice" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "عدد الفواتير" : "Total Invoices"}</span>
            <h2>{purchases.length}</h2>
            <small>{ar ? "جميع فواتير الشراء" : "All purchase invoices"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon green"><i className="fa-solid fa-circle-check" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "الفواتير المدفوعة" : "Paid Invoices"}</span>
            <h2>{paidInvoices}</h2>
            <small>{ar ? "فواتير تم سدادها" : "Successfully paid invoices"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon orange"><i className="fa-solid fa-clock" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "مشتريات اليوم" : "Today's Purchases"}</span>
            <h2>{formatCurrencyEGP(todayPurchases)}</h2>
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
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />

            <input
              type="text"
              placeholder={
                ar ? "ابحث عن فاتورة أو مورد..." : "Search invoice or supplier..."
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
              {paginatedPurchases.length > 0 ? (
                paginatedPurchases.map((purchase) => (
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
                      {formatCurrencyEGP(purchase.amount)}
                    </td>

                    <td>
                      <span
                        className={`status-badge ${
                          purchase.status === "Paid" ? "completed" : "pending"
                        }`}
                      >
                        {purchase.status === "Paid"
                          ? ar ? "مدفوعة" : "Paid"
                          : ar ? "معلّقة" : "Pending"}
                      </span>
                    </td>

                    <td>
                      <div className="table-actions-row">
                        <button
                          type="button"
                          className="table-action-btn"
                          onClick={() => openEditModal(purchase)}
                        >
                          <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                          {ar ? "تعديل" : "Edit"}
                        </button>

                        <button
                          type="button"
                          className="table-action-btn print"
                          onClick={() => handlePrintInvoice(purchase)}
                        >
                          <i className="fa-solid fa-print" aria-hidden="true" />
                          {ar ? "طباعة" : "Print"}
                        </button>

                        {canDelete && (
                          <button
                            type="button"
                            className="table-action-btn danger"
                            onClick={() => handleDelete(purchase)}
                            aria-label={ar ? "حذف" : "Delete"}
                          >
                            <i className="fa-solid fa-trash" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="purchases-empty">
                    <span><i className="fa-solid fa-cart-shopping" aria-hidden="true" /></span>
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

        <div className="purchases-table-footer table-footer-split">
          <span>
            {ar
              ? `عرض ${paginatedPurchases.length} من ${filteredPurchases.length} فاتورة`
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
                        border: "1px solid #dbe2ea",
                        borderRadius: "10px",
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
                  value={formatCurrencyEGP(purchaseAmount)}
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
    </div>
  );
}

export default Purchases;
