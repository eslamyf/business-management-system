
import { useMemo, useState } from "react";
import { useLanguage } from "../LanguageContext";
import { useData } from "../DataContext.jsx";

export default function Returns() {
  const { language } = useLanguage();
  const ar = language === "ar";

  const {
    sales = [],
    products = [],
    setProducts,
    returns = [],
    setReturns,
    stockMovements = [],
    setStockMovements,
  } = useData();

  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [selectedSaleId, setSelectedSaleId] = useState("");
  const [returnQuantity, setReturnQuantity] = useState("1");
  const [reason, setReason] = useState("");
   const [refundCash, setRefundCash] = useState(false);

  const today = new Date().toLocaleDateString("en-CA");

  const selectedSale = sales.find(
    (sale) => String(sale.id) === String(selectedSaleId)
  );

  const previousReturnedQuantity = (saleId) =>
    returns
      .filter((item) => String(item.saleId) === String(saleId))
      .reduce((sum, item) => sum + Number(item.quantity || 0), 0);

  const remainingQuantity = selectedSale
    ? Math.max(
        0,
        Number(selectedSale.quantity || 0) -
          previousReturnedQuantity(selectedSale.id)
      )
    : 0;

  const quantity = Number(returnQuantity);
  const returnAmount =
    quantity * Number(selectedSale?.unitPrice || 0);

  const totalReturns = returns.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  const todayReturns = returns
    .filter((item) => item.date === today)
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const returnedUnits = returns.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  );

  const availableSales = sales.filter(
    (sale) =>
      Number(sale.quantity || 0) >
      previousReturnedQuantity(sale.id)
  );

  const filteredReturns = useMemo(() => {
    return returns.filter((item) =>
      `${item.id} ${item.saleId} ${item.customer} ${item.productName} ${item.reason}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  }, [returns, search]);
function resetForm() {
  setSelectedSaleId("");
  setReturnQuantity("1");
  setReason("");
  setRefundCash(false);
}
  function closeModal() {
    setShowModal(false);
    resetForm();
  }

  function handleSubmit(e) {
    e.preventDefault();

    if (!selectedSale) {
      alert(ar ? "اختر فاتورة البيع." : "Please select a sales invoice.");
      return;
    }

    const currentRemaining =
      Number(selectedSale.quantity || 0) -
      previousReturnedQuantity(selectedSale.id);

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > currentRemaining
    ) {
      alert(
        ar
          ? `الكمية المتاحة للإرجاع هي ${currentRemaining} فقط.`
          : `Only ${currentRemaining} units can be returned.`
      );
      return;
    }

    const product = products.find(
      (item) =>
        String(item.id) === String(selectedSale.productId)
    );

    if (!product) {
      alert(ar ? "المنتج غير موجود." : "Product not found.");
      return;
    }

    const returnId = `RET-${Date.now()}`;
    const movementId = `MOV-${Date.now()}`;
    const stockBefore = Number(product.stock || 0);
    const stockAfter = stockBefore + quantity;

    const newReturn = {
      id: returnId,
      saleId: selectedSale.id,
      productId: selectedSale.productId,
      productName: selectedSale.productName,
      customer: selectedSale.customer,
      quantity,
      unitPrice: Number(selectedSale.unitPrice || 0),
      amount: returnAmount,
      reason: reason.trim(),
      date: today,
    };

    const newMovement = {
      id: movementId,
      productId: selectedSale.productId,
      productName: selectedSale.productName,
      type: "IN",
      quantity,
      stockBefore,
      stockAfter,
      referenceId: returnId,
      referenceType: "SALE_RETURN",
      date: today,
      description: ar
        ? `مرتجع مبيعات للفاتورة #${selectedSale.id}`
        : `Sales return for invoice #${selectedSale.id}`,
    };

    setProducts((current) =>
      current.map((item) =>
        String(item.id) === String(selectedSale.productId)
          ? { ...item, stock: stockAfter }
          : item
      )
    );

    setReturns((current) => [newReturn, ...current]);

    setStockMovements((current) => [
      newMovement,
      ...current,
    ]);

    closeModal();
    alert(ar ? "تم تسجيل المرتجع بنجاح." : "Return recorded successfully.");
  }

  function formatMoney(value) {
    return `${Number(value || 0).toLocaleString("en-US", {
      maximumFractionDigits: 2,
    })} ${ar ? "ج.م" : "EGP"}`;
  }

  return (
    <div className="sales-page">
      <div className="sales-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المبيعات" : "SALES MANAGEMENT"}
          </span>

          <h1 className="sales-title">
            {ar ? "المرتجعات" : "Sales Returns"}
          </h1>

          <p>
            {ar
              ? "إدارة مرتجعات العملاء ومتابعة الكميات المستردة."
              : "Manage customer returns and track returned quantities."}
          </p>
        </div>

        <button
          className="primary-btn sales-create-btn"
          onClick={() => setShowModal(true)}
          disabled={availableSales.length === 0}
        >
          <span>+</span>
          {ar ? "تسجيل مرتجع" : "Create Return"}
        </button>
      </div>

      <div className="sales-stats">
        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon blue">↩</div>
          <div>
            <span>{ar ? "عدد المرتجعات" : "Total Returns"}</span>
            <h2>{returns.length}</h2>
            <small>{ar ? "عمليات مسجلة" : "Registered returns"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon purple">▤</div>
          <div>
            <span>{ar ? "الكميات المرتجعة" : "Returned Units"}</span>
            <h2>{returnedUnits}</h2>
            <small>{ar ? "وحدة مستردة" : "Units returned"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon green">₪</div>
          <div>
            <span>{ar ? "قيمة المرتجعات" : "Returns Value"}</span>
            <h2>{formatMoney(totalReturns)}</h2>
            <small>{ar ? "إجمالي قيمة المرتجعات" : "Total return value"}</small>
          </div>
        </div>

        <div className="stat-card sales-stat-card">
          <div className="sales-stat-icon orange">◷</div>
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
            <span>⌕</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                ar
                  ? "ابحث برقم المرتجع أو العميل..."
                  : "Search return or customer..."
              }
            />

            {search && (
              <button type="button" onClick={() => setSearch("")}>
                ×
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
              {filteredReturns.length > 0 ? (
                filteredReturns.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong className="sales-invoice-id">
                        {item.id}
                      </strong>
                    </td>
                    <td>#{item.saleId}</td>
                    <td>{item.customer}</td>
                    <td>{item.productName}</td>
                    <td>{item.quantity}</td>
                    <td className="sales-amount">
                      {formatMoney(item.amount)}
                    </td>
                    <td>{item.date}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="sales-empty">
                    <span>↩</span>
                    <strong>
                      {ar ? "لا توجد مرتجعات" : "No returns found"}
                    </strong>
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

        <div className="sales-table-footer">
          {ar
            ? `عرض ${filteredReturns.length} من ${returns.length} مرتجع`
            : `Showing ${filteredReturns.length} of ${returns.length} returns`}
        </div>
      </div>

      {showModal && (
        <div
          className="sales-modal-overlay"
          onClick={closeModal}
        >
          <div
            className="sales-modal"
            onClick={(e) => e.stopPropagation()}
          >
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
                  <option value="">
                    {ar ? "اختر الفاتورة" : "Select invoice"}
                  </option>

                  {availableSales.map((sale) => (
                    <option key={sale.id} value={sale.id}>
                      #{sale.id} — {sale.customer} — {sale.productName}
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
                      placeholder={
                        ar ? "اكتب سبب الإرجاع..." : "Enter return reason..."
                      }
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
                    !selectedSale ||
                    !Number.isInteger(quantity) ||
                    quantity < 1 ||
                    quantity > remainingQuantity
                  }
                >
                  {ar ? "تأكيد المرتجع" : "Confirm Return"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
