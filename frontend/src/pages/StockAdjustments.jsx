import { useMemo, useState } from "react";
import AppIcon from "../components/AppIcon";
import ExportMenu from "../components/ExportMenu";
import api from "../api/axios";
import { useData } from "../context/dataContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";

export default function StockAdjustments({ mode = "IN" }) {
  const isAdd = mode === "IN";
  const { language } = useLanguage();
  const ar = language === "ar";
  const { products = [], stockMovements = [] } = useData();
  const toast = useToast();

  const [form, setForm] = useState({
    productId: "",
    quantity: "",
    unitCost: "",
    reason: "",
  });
  const [submitting, setSubmitting] = useState(false);

  const selectedProduct = useMemo(
    () => products.find((p) => String(p.id || p._id) === String(form.productId)),
    [products, form.productId]
  );

  const filteredVouchers = useMemo(() => {
    return (Array.isArray(stockMovements) ? stockMovements : []).filter((m) => {
      if (m.type === "ADJUSTMENT") {
        const diff = Number(m.stockAfter || 0) - Number(m.stockBefore || 0);
        return isAdd ? diff >= 0 : diff < 0;
      }
      if (m.type === mode && /تسوية|adjust/i.test(String(m.reason || m.reference || ""))) {
        return true;
      }
      return false;
    });
  }, [stockMovements, isAdd, mode]);

  const totalQty = useMemo(
    () =>
      filteredVouchers.reduce((sum, m) => {
        const diff = Math.abs(Number(m.stockAfter || 0) - Number(m.stockBefore || 0));
        return sum + (diff || Number(m.quantity || 0));
      }, 0),
    [filteredVouchers]
  );

  const exportRows = useMemo(
    () =>
      filteredVouchers.map((m) => ({
        [ar ? "الصنف" : "Product"]: m.productName || "—",
        [ar ? "الكمية" : "Quantity"]:
          Math.abs(Number(m.stockAfter || 0) - Number(m.stockBefore || 0)) || Number(m.quantity || 0),
        [ar ? "الرصيد قبل" : "Before"]: Number(m.stockBefore || 0),
        [ar ? "الرصيد بعد" : "After"]: Number(m.stockAfter || 0),
        [ar ? "السبب / الملاحظات" : "Reason"]: m.reason || m.reference || "—",
        [ar ? "التاريخ" : "Date"]: m.date || "—",
      })),
    [filteredVouchers, ar]
  );

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.productId) {
      toast.error(ar ? "يرجى اختيار الصنف أولاً." : "Please select an item first.");
      return;
    }
    const qty = Number(form.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error(ar ? "يرجى إدخال كمية صحيحة أكبر من صفر." : "Please enter a valid positive quantity.");
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/erp-sales/stock-adjust", {
        mode: isAdd ? "IN" : "OUT",
        productId: form.productId,
        quantity: qty,
        unitCost: isAdd ? Number(form.unitCost || 0) : 0,
        reason:
          form.reason.trim() ||
          (isAdd ? "سند تسوية بالإضافة" : "سند تسوية بالخصم"),
      });
      toast.success(
        isAdd
          ? ar
            ? "تم اعتماد سند التسوية بالإضافة وزيادة المخزون بنجاح"
            : "Add adjustment posted and stock increased"
          : ar
            ? "تم اعتماد سند التسوية بالخصم وإنقاص المخزون بنجاح"
            : "Deduct adjustment posted and stock decreased"
      );
      setForm({ productId: "", quantity: "", unitCost: "", reason: "" });
      window.location.reload();
    } catch (err) {
      toast.error(
        getLocalizedError(
          err,
          ar,
          isAdd ? "تعذر تنفيذ سند التسوية بالإضافة." : "تعذر تنفيذ سند التسوية بالخصم.",
          "Failed to post stock adjustment."
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page-container">
      <div
        className="page-heading"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}
      >
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المخزون · سندات التسوية" : "INVENTORY · ADJUSTMENTS"}
          </span>
          <h1>
            {isAdd
              ? ar
                ? "سندات التسوية بالإضافة"
                : "Stock Addition Vouchers"
              : ar
                ? "سندات التسوية بالخصم"
                : "Stock Deduction Vouchers"}
          </h1>
          <p>
            {isAdd
              ? ar
                ? "إضافة كميات للأصناف في المخزون (فائض جرد، رصيد افتتاحي، أو تسوية موجبة)."
                : "Increase item stock balances (count surplus, opening balance, or positive adjustment)."
              : ar
                ? "خصم كميات من الأصناف في المخزون (تالف، عجز جرد، فاقد، أو تسوية سالبة)."
                : "Decrease item stock balances (damaged, shortage, shrinkage, or negative adjustment)."}
          </p>
        </div>

        <ExportMenu
          rows={exportRows}
          fileName={isAdd ? "Mizan-Stock-Add-Adjustments" : "Mizan-Stock-Deduct-Adjustments"}
          title={
            isAdd
              ? ar
                ? "سندات التسوية بالإضافة"
                : "Stock Addition Vouchers"
              : ar
                ? "سندات التسوية بالخصم"
                : "Stock Deduction Vouchers"
          }
        />
      </div>

      {/* KPI Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div className="stat-card purchases-stat-card">
          <div className={`purchases-stat-icon ${isAdd ? "green" : "blue"}`}>
            <AppIcon name={isAdd ? "fa-solid fa-arrow-down" : "fa-solid fa-arrow-up"} size={16} />
          </div>
          <div>
            <span>{ar ? "عدد السندات" : "Vouchers Count"}</span>
            <h2>{filteredVouchers.length}</h2>
            <small>{isAdd ? (ar ? "تسويات بالزيادة" : "Additions") : ar ? "تسويات بالخصم" : "Deductions"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className={`purchases-stat-icon ${isAdd ? "green" : "blue"}`}>
            <AppIcon name="fa-solid fa-boxes-stacked" size={16} />
          </div>
          <div>
            <span>{isAdd ? (ar ? "إجمالي الكميات المضافة" : "Total Added Qty") : ar ? "إجمالي الكميات المخصومة" : "Total Deducted Qty"}</span>
            <h2>{totalQty.toLocaleString()}</h2>
            <small>{ar ? "وحدة" : "units"}</small>
          </div>
        </div>
      </div>

      {/* Clean Voucher Entry Form */}
      <form
        className="panel"
        onSubmit={handleSubmit}
        style={{
          marginBottom: 18,
          padding: 20,
          borderRadius: 14,
          border: `1px solid ${isAdd ? "#bbf7d0" : "#fecaca"}`,
          background: "#ffffff",
        }}
      >
        <h3 style={{ margin: "0 0 14px", fontSize: 16, color: isAdd ? "#166534" : "#991b1b" }}>
          <AppIcon name={isAdd ? "fa-solid fa-plus" : "fa-solid fa-minus"} size={15} />{" "}
          {isAdd
            ? ar
              ? "إصدار سند تسوية بالإضافة"
              : "New Addition Voucher"
            : ar
              ? "إصدار سند تسوية بالخصم"
              : "New Deduction Voucher"}
        </h3>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 14,
          }}
        >
          <div className="customer-form-group" style={{ margin: 0 }}>
            <label>{ar ? "الصنف *" : "Item *"}</label>
            <select
              className="form-input"
              value={form.productId}
              onChange={(e) => setForm((p) => ({ ...p, productId: e.target.value }))}
              required
            >
              <option value="">{ar ? "اختر الصنف..." : "Select item..."}</option>
              {products.map((product, idx) => {
                const pid = product.id || product._id || `p-${idx}`;
                return (
                  <option key={pid} value={product.id || product._id || ""}>
                    {product.name} ({ar ? "الرصيد:" : "Stock:"} {Number(product.stock || 0)})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="customer-form-group" style={{ margin: 0 }}>
            <label>{isAdd ? (ar ? "الكمية المضافة *" : "Quantity to Add *") : ar ? "الكمية المخصومة *" : "Quantity to Deduct *"}</label>
            <input
              type="number"
              className="form-input"
              min="1"
              step="1"
              placeholder="1"
              value={form.quantity}
              onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
              required
            />
          </div>

          {isAdd && (
            <div className="customer-form-group" style={{ margin: 0 }}>
              <label>{ar ? "تكلفة الوحدة (اختياري)" : "Unit Cost (optional)"}</label>
              <input
                type="number"
                className="form-input"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={form.unitCost}
                onChange={(e) => setForm((p) => ({ ...p, unitCost: e.target.value }))}
              />
            </div>
          )}

          <div className="customer-form-group" style={{ margin: 0 }}>
            <label>{ar ? "السبب / ملاحظات" : "Reason / Notes"}</label>
            <input
              className="form-input"
              placeholder={
                isAdd
                  ? ar ? "مثال: فائض جرد دوري" : "e.g. Count surplus"
                  : ar ? "مثال: تالف أو عجز جرد" : "e.g. Damaged / shortage"
              }
              value={form.reason}
              onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
            />
          </div>
        </div>

        {selectedProduct && (
          <div
            style={{
              marginTop: 12,
              padding: "8px 12px",
              borderRadius: 8,
              background: isAdd ? "#f0fdf4" : "#fef2f2",
              fontSize: 13,
              color: isAdd ? "#166534" : "#991b1b",
            }}
          >
            {ar ? "الرصيد الحالي للصنف:" : "Current balance:"}{" "}
            <strong>{Number(selectedProduct.stock || 0)}</strong>
            {Number(form.quantity) > 0 && (
              <>
                {" → "}
                {ar ? "الرصيد المتوقع بعد التسوية:" : "New balance:"}{" "}
                <strong>
                  {isAdd
                    ? Number(selectedProduct.stock || 0) + Number(form.quantity)
                    : Number(selectedProduct.stock || 0) - Number(form.quantity)}
                </strong>
              </>
            )}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
          <button
            type="submit"
            className="primary-btn"
            disabled={submitting}
            style={{ background: isAdd ? "#15803d" : "#dc2626", borderColor: isAdd ? "#15803d" : "#dc2626" }}
          >
            <AppIcon name="fa-solid fa-check" size={15} />
            <span>
              {submitting
                ? ar ? "جاري الاعتماد..." : "Posting..."
                : isAdd
                  ? ar ? "اعتماد سند الإضافة" : "Post Addition"
                  : ar ? "اعتماد سند الخصم" : "Post Deduction"}
            </span>
          </button>
        </div>
      </form>

      {/* Vouchers History Table */}
      <div className="panel table-wrapper">
        <table className="data-table">
          <thead>
            <tr>
              <th>{ar ? "الصنف" : "Item"}</th>
              <th>{ar ? "الكمية" : "Quantity"}</th>
              <th>{ar ? "الرصيد قبل" : "Before"}</th>
              <th>{ar ? "الرصيد بعد" : "After"}</th>
              <th>{ar ? "السبب / المرجع" : "Reason / Ref"}</th>
              <th>{ar ? "التاريخ" : "Date"}</th>
            </tr>
          </thead>
          <tbody>
            {filteredVouchers.length > 0 ? (
              filteredVouchers.map((m, idx) => {
                const diff = Number(m.stockAfter || 0) - Number(m.stockBefore || 0);
                return (
                  <tr key={m.id || m._id || `adj-${idx}`}>
                    <td><strong>{m.productName || "—"}</strong></td>
                    <td>
                      <span
                        className={`status-badge ${isAdd ? "status-paid" : "status-pending"}`}
                        style={{ direction: "ltr", display: "inline-block" }}
                      >
                        {isAdd ? `+${Math.abs(diff || m.quantity || 0)}` : `-${Math.abs(diff || m.quantity || 0)}`}
                      </span>
                    </td>
                    <td>{Number(m.stockBefore || 0)}</td>
                    <td>{Number(m.stockAfter || 0)}</td>
                    <td>{m.reason || m.reference || "—"}</td>
                    <td>{m.date || "—"}</td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} style={{ textAlign: "center", padding: 28, color: "#64748b" }}>
                  {isAdd
                    ? ar ? "لا توجد سندات تسوية بالإضافة مسجلة بعد." : "No addition vouchers recorded yet."
                    : ar ? "لا توجد سندات تسوية بالخصم مسجلة بعد." : "No deduction vouchers recorded yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
