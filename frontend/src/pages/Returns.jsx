import { useCallback, useMemo, useState } from "react";
import Pagination from "../components/Pagination";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { formatLocalizedMoney, getTodayDate } from "../utils/formatters";

const PAGE_SIZE = 10;

export default function Returns() {
  const { language } = useLanguage();
  const { showToast } = useToast();
  const ar = language === "ar";

  const { sales = [], returns = [], createReturn } = useData();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedSaleId, setSelectedSaleId] = useState("");
  const [returnQuantity, setReturnQuantity] = useState("1");
  const [reason, setReason] = useState("");

  const today = useMemo(() => getTodayDate(), []);

  const returnedBySaleId = useMemo(() => {
    const map = new Map();
    for (const item of returns) {
      const key = String(item.saleId);
      map.set(key, (map.get(key) || 0) + Number(item.quantity || 0));
    }
    return map;
  }, [returns]);

  const selectedSale = useMemo(
    () => sales.find((sale) => String(sale.id) === String(selectedSaleId)),
    [sales, selectedSaleId]
  );

  const remainingQuantity = selectedSale
    ? Math.max(
        0,
        Number(selectedSale.quantity || 0) -
          (returnedBySaleId.get(String(selectedSale.id)) || 0)
      )
    : 0;

  const quantity = Number(returnQuantity);
  const returnAmount = quantity * Number(selectedSale?.unitPrice || 0);

  const { totalReturns, todayReturns, returnedUnits } = useMemo(() => {
    let total = 0;
    let todayTotal = 0;
    let units = 0;

    for (const item of returns) {
      const amount = Number(item.amount || 0);
      total += amount;
      if (item.date === today) todayTotal += amount;
      units += Number(item.quantity || 0);
    }

    return { totalReturns: total, todayReturns: todayTotal, returnedUnits: units };
  }, [returns, today]);

  const availableSales = useMemo(
    () =>
      sales.filter(
        (sale) =>
          Number(sale.quantity || 0) >
          (returnedBySaleId.get(String(sale.id)) || 0)
      ),
    [sales, returnedBySaleId]
  );

  const filteredReturns = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return returns;

    return returns.filter((item) =>
      `${item.id} ${item.saleId} ${item.customer || ""} ${item.productName || ""} ${item.reason || ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [returns, search]);

  const totalPages = Math.max(1, Math.ceil(filteredReturns.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedReturns = useMemo(
    () => filteredReturns.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredReturns, safePage]
  );

  const resetForm = useCallback(() => {
    setSelectedSaleId("");
    setReturnQuantity("1");
    setReason("");
  }, []);

  const closeModal = useCallback(() => {
    setShowModal(false);
    resetForm();
  }, [resetForm]);

  useEscapeKey(showModal, closeModal);

  async function handleSubmit(e) {
    e.preventDefault();

    if (!selectedSale) {
      showToast(ar ? "اختر فاتورة البيع." : "Please select a sales invoice.", "error");
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > remainingQuantity) {
      showToast(
        ar
          ? `الكمية المتاحة للإرجاع هي ${remainingQuantity} فقط.`
          : `Only ${remainingQuantity} units can be returned.`,
        "error"
      );
      return;
    }

    setSubmitting(true);
    try {
      await createReturn({
        saleId: selectedSale.id,
        quantity,
        reason: reason.trim(),
      });
      closeModal();
      showToast(ar ? "تم تسجيل المرتجع بنجاح." : "Return recorded successfully.", "success");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر تسجيل المرتجع.", "Failed to record return."), "error");
    } finally {
      setSubmitting(false);
    }
  }

  const formatMoney = useCallback(
    (value) => formatLocalizedMoney(value, ar),
    [ar]
  );

  return (
    <div className="sales-page">
      <div className="sales-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المبيعات" : "SALES MANAGEMENT"}
          </span>

          <h1 className="sales-title">{ar ? "المرتجعات" : "Sales Returns"}</h1>

          <p>
            {ar
              ? "إدارة مرتجعات العملاء ومتابعة الكميات المستردة."
              : "Manage customer returns and track returned quantities."}
          </p>
        </div>

        <button
          type="button"
          className="primary-btn sales-create-btn"
          onClick={() => setShowModal(true)}
          disabled={availableSales.length === 0}
        >
          <i className="fa-solid fa-plus" aria-hidden="true" />
          {ar ? "تسجيل مرتجع" : "Create Return"}
        </button>
      </div>

      <div className="sales-stats">
        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon blue"><i className="fa-solid fa-rotate-left" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "عدد المرتجعات" : "Total Returns"}</span>
            <h2>{returns.length}</h2>
            <small>{ar ? "عمليات مسجلة" : "Registered returns"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon purple"><i className="fa-solid fa-boxes-stacked" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "الكميات المرتجعة" : "Returned Units"}</span>
            <h2>{returnedUnits}</h2>
            <small>{ar ? "وحدة مستردة" : "Units returned"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon green"><i className="fa-solid fa-coins" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "قيمة المرتجعات" : "Returns Value"}</span>
            <h2>{formatMoney(totalReturns)}</h2>
            <small>{ar ? "إجمالي قيمة المرتجعات" : "Total return value"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon orange"><i className="fa-solid fa-clock" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "مرتجعات اليوم" : "Today's Returns"}</span>
            <h2>{formatMoney(todayReturns)}</h2>
            <small>{ar ? "قيمة مرتجعات اليوم" : "Today's return value"}</small>
          </div>
        </div>
      </div>

      <div className="panel sales-table-panel">
        <div className="sales-table-header">
          <div>
            <h3>{ar ? "سجل المرتجعات" : "Returns History"}</h3>
            <p>
              {ar
                ? `لديك ${returns.length} عملية مرتجع`
                : `You have ${returns.length} return records`}
            </p>
          </div>

          <div className="sales-search-box">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={
                ar
                  ? "ابحث برقم المرتجع أو العميل..."
                  : "Search return or customer..."
              }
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
                <th>{ar ? "رقم المرتجع" : "Return ID"}</th>
                <th>{ar ? "رقم الفاتورة" : "Invoice ID"}</th>
                <th>{ar ? "العميل" : "Customer"}</th>
                <th>{ar ? "المنتج" : "Product"}</th>
                <th>{ar ? "الكمية" : "Quantity"}</th>
                <th>{ar ? "القيمة" : "Amount"}</th>
                <th>{ar ? "التاريخ" : "Date"}</th>
              </tr>
            </thead>

            <tbody>
              {paginatedReturns.length > 0 ? (
                paginatedReturns.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong className="sales-invoice-id">
                        #{String(item.id).slice(-6)}
                      </strong>
                    </td>
                    <td>#{String(item.saleId).slice(-6)}</td>
                    <td>{item.customer}</td>
                    <td>{item.productName}</td>
                    <td>{item.quantity}</td>
                    <td className="sales-amount">{formatMoney(item.amount)}</td>
                    <td>{item.date}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="sales-empty">
                    <span><i className="fa-solid fa-rotate-left" aria-hidden="true" /></span>
                    <strong>{ar ? "لا توجد مرتجعات" : "No returns found"}</strong>
                    <small>
                      {ar
                        ? "ستظهر عمليات المرتجع المسجلة هنا."
                        : "Recorded returns will appear here."}
                    </small>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="sales-table-footer table-footer-split">
          <span>
            {ar
              ? `عرض ${paginatedReturns.length} من ${filteredReturns.length} مرتجع`
              : `Showing ${paginatedReturns.length} of ${filteredReturns.length} returns`}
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
          aria-label={ar ? "تسجيل مرتجع جديد" : "Create Sales Return"}
        >
          <div className="sales-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sales-modal-header">
              <div>
                <h2>{ar ? "تسجيل مرتجع جديد" : "Create Sales Return"}</h2>
                <p>
                  {ar
                    ? "اختر فاتورة البيع وحدد الكمية المراد إرجاعها."
                    : "Select an invoice and enter the quantity to return."}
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
                <label>{ar ? "فاتورة البيع" : "Sales Invoice"}</label>

                <select
                  value={selectedSaleId}
                  onChange={(e) => {
                    setSelectedSaleId(e.target.value);
                    setReturnQuantity("1");
                  }}
                  required
                >
                  <option value="">{ar ? "اختر الفاتورة" : "Select invoice"}</option>

                  {availableSales.map((sale) => (
                    <option key={sale.id} value={sale.id}>
                      #{String(sale.id).slice(-6)} — {sale.customer} — {sale.productName}
                    </option>
                  ))}
                </select>
              </div>

              {selectedSale && (
                <>
                  <div className="sales-form-group">
                    <label>{ar ? "المنتج" : "Product"}</label>
                    <div className="sales-total-preview">
                      <strong>{selectedSale.productName}</strong>
                      <small>
                        {ar ? "العميل: " : "Customer: "}
                        {selectedSale.customer}
                      </small>
                    </div>
                  </div>

                  <div className="sales-form-group">
                    <label>{ar ? "الكمية المرتجعة" : "Return Quantity"}</label>
                    <input
                      type="number"
                      value={returnQuantity}
                      onChange={(e) => setReturnQuantity(e.target.value)}
                      min="1"
                      max={remainingQuantity}
                      step="1"
                      required
                    />
                    <small>
                      {ar
                        ? `الكمية المتبقية للإرجاع: ${remainingQuantity}`
                        : `Remaining returnable quantity: ${remainingQuantity}`}
                    </small>
                  </div>

                  <div className="sales-form-group">
                    <label>{ar ? "سبب الإرجاع" : "Return Reason"}</label>
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      maxLength={200}
                      placeholder={ar ? "اكتب سبب الإرجاع..." : "Enter return reason..."}
                    />
                  </div>

                  <div className="sales-form-group">
                    <label>{ar ? "قيمة المرتجع" : "Return Amount"}</label>
                    <div className="sales-total-preview">
                      <strong>{formatMoney(returnAmount)}</strong>
                      <small>
                        {formatMoney(selectedSale.unitPrice)} × {quantity || 0}
                      </small>
                    </div>
                  </div>
                </>
              )}

              <div className="sales-modal-actions">
                <button
                  type="button"
                  className="sales-cancel-btn"
                  onClick={closeModal}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>

                <button
                  type="submit"
                  className="primary-btn"
                  disabled={
                    submitting ||
                    !selectedSale ||
                    !Number.isInteger(quantity) ||
                    quantity < 1 ||
                    quantity > remainingQuantity
                  }
                >
                  {submitting
                    ? ar ? "جاري الحفظ..." : "Saving..."
                    : ar ? "تأكيد المرتجع" : "Confirm Return"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
