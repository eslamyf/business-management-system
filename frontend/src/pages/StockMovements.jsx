import AppIcon from "../components/AppIcon";
import { useCallback, useMemo, useState } from "react";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
import ExportMenu from "../components/ExportMenu";
import api from "../api/axios";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";

function getAdjustmentDifference(movement) {
  return Number(movement.stockAfter || 0) - Number(movement.stockBefore || 0);
}

export default function StockMovements() {
  const { language } = useLanguage();
  const ar = language === "ar";
  const { stockMovements = [], products = [] } = useData();
  const toast = useToast();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [productFilter, setProductFilter] = useState("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [showAdjustment, setShowAdjustment] = useState(false);
  const [adjustment, setAdjustment] = useState({ mode: "IN", productId: "", quantity: "", unitCost: "", reason: "" });

  const uniqueProducts = useMemo(() => {
    const productsMap = new Map();

    for (const movement of stockMovements) {
      if (movement.productId !== undefined && movement.productId !== null) {
        productsMap.set(
          String(movement.productId),
          movement.productName || (ar ? "منتج بدون اسم" : "Unnamed product")
        );
      }
    }

    return Array.from(productsMap, ([id, name]) => ({ id, name }));
  }, [stockMovements, ar]);

  const filteredMovements = useMemo(() => {
    const query = search.trim().toLowerCase();

    return stockMovements
      .filter((movement) => {
        const matchesType =
          typeFilter === "ALL" || movement.type === typeFilter;

        const matchesProduct =
          productFilter === "ALL" ||
          String(movement.productId) === productFilter;

        const matchesSearch =
          !query ||
          [
            movement.productName,
            movement.description,
            movement.referenceId,
            movement.referenceType,
            movement.type,
          ]
            .join(" ")
            .toLowerCase()
            .includes(query);

        const movementDate = movement.date || "";
        const matchesStartDate = !startDate || movementDate >= startDate;
        const matchesEndDate = !endDate || movementDate <= endDate;

        return (
          matchesType &&
          matchesProduct &&
          matchesSearch &&
          matchesStartDate &&
          matchesEndDate
        );
      })
      .sort((a, b) =>
        String(b.date || "").localeCompare(String(a.date || ""))
      );
  }, [
    stockMovements,
    search,
    typeFilter,
    productFilter,
    startDate,
    endDate,
  ]);

  const { totalIn, totalOut, totalAdjustments } = useMemo(() => {
    let inSum = 0;
    let outSum = 0;
    let adjustments = 0;

    for (const movement of stockMovements) {
      if (movement.type === "IN") {
        inSum += Number(movement.quantity || 0);
      } else if (movement.type === "OUT") {
        outSum += Number(movement.quantity || 0);
      } else if (movement.type === "ADJUSTMENT") {
        adjustments += 1;
      }
    }

    return { totalIn: inSum, totalOut: outSum, totalAdjustments: adjustments };
  }, [stockMovements]);

  const getMovementLabel = useCallback(
    (movement) => {
      if (movement.type === "IN") return ar ? "دخول" : "IN";
      if (movement.type === "OUT") return ar ? "خروج" : "OUT";

      const difference = getAdjustmentDifference(movement);
      const sign = difference > 0 ? "+" : "";

      return ar
        ? `تعديل (${sign}${difference})`
        : `Adjustment (${sign}${difference})`;
    },
    [ar]
  );

  const getReferenceLabel = useCallback(
    (movement) => {
      const referenceLabels = {
        SALE: ar ? "بيع" : "Sale",
        PURCHASE: ar ? "شراء" : "Purchase",
        ADJUSTMENT: ar ? "تعديل" : "Adjustment",
        SALE_RETURN: ar ? "مرتجع بيع" : "Sales Return",
      };

      const referenceName = referenceLabels[movement.referenceType] || "-";

      return movement.referenceId
        ? `${referenceName} #${String(movement.referenceId).slice(-6)}`
        : referenceName;
    },
    [ar]
  );

  const getQuantityLabel = useCallback((movement) => {
    if (movement.type === "ADJUSTMENT") {
      const difference = getAdjustmentDifference(movement);
      return `${difference > 0 ? "+" : ""}${difference.toLocaleString()}`;
    }

    return Number(movement.quantity || 0).toLocaleString();
  }, []);

  function clearFilters() {
    setSearch("");
    setTypeFilter("ALL");
    setProductFilter("ALL");
    setStartDate("");
    setEndDate("");
  }

  async function submitAdjustment(e) {
    e.preventDefault();
    if (!adjustment.productId) {
      toast.error(ar ? "يرجى اختيار الصنف أولاً." : "Please select an item first.");
      return;
    }
    const qty = Number(adjustment.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error(ar ? "يرجى إدخال كمية صحيحة أكبر من صفر." : "Please enter a valid positive quantity.");
      return;
    }
    try {
      await api.post("/erp-sales/stock-adjust", {
        mode: adjustment.mode,
        productId: adjustment.productId,
        quantity: qty,
        unitCost: Number(adjustment.unitCost || 0),
        reason: adjustment.reason,
      });
      toast.success(ar ? "تم تنفيذ سند التسوية وتحديث تكلفة الصنف" : "Adjustment completed and item cost updated");
      setShowAdjustment(false);
      setAdjustment({ mode: "IN", productId: "", quantity: "", unitCost: "", reason: "" });
      window.location.reload();
    } catch (err) {
      toast.error(
        getLocalizedError(err, ar, "تعذر تنفيذ التسوية.", "Failed to adjust stock.")
      );
    }
  }

  const exportRows = useMemo(
    () =>
      filteredMovements.map((movement) => ({
        [ar ? "المنتج" : "Product"]: movement.productName || "-",
        [ar ? "نوع الحركة" : "Movement"]: getMovementLabel(movement),
        [ar ? "الكمية" : "Quantity"]: getQuantityLabel(movement),
        [ar ? "قبل الحركة" : "Before"]: Number(movement.stockBefore || 0),
        [ar ? "بعد الحركة" : "After"]: Number(movement.stockAfter || 0),
        [ar ? "المرجع" : "Reference"]: getReferenceLabel(movement),
        [ar ? "التاريخ" : "Date"]: movement.date || "-",
      })),
    [ar, filteredMovements, getMovementLabel, getQuantityLabel, getReferenceLabel]
  );

  const hasActiveFilters =
    search ||
    typeFilter !== "ALL" ||
    productFilter !== "ALL" ||
    startDate ||
    endDate;

  return (
    <div className="stock-movements-page">
      <div className="purchases-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة المخزون" : "INVENTORY MANAGEMENT"}
          </span>

          <h1 className="purchases-title">
            {ar ? "حركات المخزون" : "Stock Movements"}
          </h1>

          <p>
            {ar
              ? "تابع جميع حركات دخول وخروج المنتجات وتعديلات الكميات."
              : "Track stock entries, exits, and quantity adjustments."}
          </p>
        </div>
        <button type="button" className="primary-btn" onClick={() => setShowAdjustment(true)}>
          {ar ? "محضر جرد / سند تسوية" : "Stock Count / Adjustment"}
        </button>
      </div>

      {showAdjustment && (
        <form
          className="panel"
          onSubmit={submitAdjustment}
          style={{
            marginBottom: 18,
            padding: 20,
            borderRadius: 14,
            border: "1px solid #e2e8f0",
            background: "#ffffff",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 14,
              paddingBottom: 10,
              borderBottom: "1px solid #f1f5f9",
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: 16, color: "#0f172a" }}>
                {ar ? "محضر جرد / سند تسوية مخزنية" : "Stock Count / Adjustment Voucher"}
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "#64748b" }}>
                {ar
                  ? "أدخل بيانات الصنف والكمية لاعتماد التسوية وتحديث الرصيد والتكلفة."
                  : "Enter item and quantity to post the adjustment and update stock balance."}
              </p>
            </div>
            <button
              type="button"
              className="pagination-btn"
              onClick={() => setShowAdjustment(false)}
              aria-label={ar ? "إغلاق" : "Close"}
            >
              <AppIcon name="fa-solid fa-xmark" size={15} />
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: 14,
            }}
          >
            <div className="customer-form-group" style={{ margin: 0 }}>
              <label>{ar ? "نوع السند" : "Adjustment Type"}</label>
              <select
                className="form-input"
                value={adjustment.mode}
                onChange={(e) => setAdjustment((p) => ({ ...p, mode: e.target.value }))}
              >
                <option value="IN">{ar ? "سند تسوية بالإضافة" : "Adjustment - Add"}</option>
                <option value="OUT">{ar ? "سند تسوية بالخصم" : "Adjustment - Deduct"}</option>
              </select>
            </div>

            <div className="customer-form-group" style={{ margin: 0 }}>
              <label>{ar ? "الصنف" : "Item"}</label>
              <select
                className="form-input"
                value={adjustment.productId}
                onChange={(e) => setAdjustment((p) => ({ ...p, productId: e.target.value }))}
                required
              >
                <option value="">{ar ? "اختر الصنف..." : "Select item..."}</option>
                {products.map((product, idx) => {
                  const pid = product.id || product._id || `prod-${idx}`;
                  return (
                    <option key={pid} value={product.id || product._id || ""}>
                      {product.name}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="customer-form-group" style={{ margin: 0 }}>
              <label>{ar ? "الكمية" : "Quantity"}</label>
              <input
                type="number"
                className="form-input"
                min="1"
                step="1"
                placeholder="1"
                value={adjustment.quantity}
                onChange={(e) => setAdjustment((p) => ({ ...p, quantity: e.target.value }))}
                required
              />
            </div>

            {adjustment.mode === "IN" && (
              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "تكلفة الوحدة" : "Unit Cost"}</label>
                <input
                  type="number"
                  className="form-input"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={adjustment.unitCost}
                  onChange={(e) => setAdjustment((p) => ({ ...p, unitCost: e.target.value }))}
                />
              </div>
            )}

            <div className="customer-form-group" style={{ margin: 0 }}>
              <label>{ar ? "السبب / ملاحظات" : "Reason / Notes"}</label>
              <input
                className="form-input"
                placeholder={ar ? "مثال: جرد دوري أو تالف" : "e.g. Monthly count"}
                value={adjustment.reason}
                onChange={(e) => setAdjustment((p) => ({ ...p, reason: e.target.value }))}
              />
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 10,
              marginTop: 16,
              paddingTop: 12,
              borderTop: "1px solid #f1f5f9",
            }}
          >
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setShowAdjustment(false)}
            >
              {ar ? "إلغاء" : "Cancel"}
            </button>
            <button type="submit" className="primary-btn">
              <AppIcon name="fa-solid fa-check" size={15} />
              <span>{ar ? "اعتماد التسوية" : "Post Adjustment"}</span>
            </button>
          </div>
        </form>
      )}

      <div className="purchases-stats">
        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon blue"><AppIcon name="fa-solid fa-right-left" size={15} /></div>
          <div>
            <span>{ar ? "إجمالي الحركات" : "Total Movements"}</span>
            <h2>{stockMovements.length}</h2>
            <small>{ar ? "كل الحركات المسجلة" : "All recorded movements"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon green"><AppIcon name="fa-solid fa-arrow-down" size={15} /></div>
          <div>
            <span>{ar ? "إجمالي الدخول" : "Total Stock In"}</span>
            <h2>{totalIn.toLocaleString()}</h2>
            <small>{ar ? "كمية المنتجات المضافة" : "Units added to stock"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon orange"><AppIcon name="fa-solid fa-arrow-up" size={15} /></div>
          <div>
            <span>{ar ? "إجمالي الخروج" : "Total Stock Out"}</span>
            <h2>{totalOut.toLocaleString()}</h2>
            <small>{ar ? "كمية المنتجات المنصرفة" : "Units removed from stock"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon purple"><AppIcon name="fa-solid fa-sliders" size={15} /></div>
          <div>
            <span>{ar ? "تعديلات المخزون" : "Stock Adjustments"}</span>
            <h2>{totalAdjustments}</h2>
            <small>{ar ? "عدد عمليات التعديل" : "Number of adjustments"}</small>
          </div>
        </div>
      </div>

      <div className="panel purchases-table-panel">
        <div className="purchases-table-header">
          <div>
            <h3>{ar ? "سجل حركات المخزون" : "Stock Movement History"}</h3>
            <p>
              {ar
                ? `لديك ${stockMovements.length} حركة مسجلة`
                : `${stockMovements.length} recorded movements`}
            </p>
          </div>

          <div className="purchases-search-box">
            <AppIcon name="fa-solid fa-magnifying-glass" size={15} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                ar
                  ? "ابحث عن منتج أو فاتورة..."
                  : "Search product or invoice..."
              }
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label={ar ? "مسح البحث" : "Clear search"}
              >
                <AppIcon name="fa-solid fa-xmark" size={15} />
              </button>
            )}
          </div>
        </div>

        <div
          style={{
            padding: "0 20px 16px",
            display: "flex",
            gap: "10px",
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <select
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            aria-label={ar ? "تصفية حسب المنتج" : "Filter by product"}
            style={{
              minWidth: "180px",
              padding: "9px 12px",
              border: "1px solid #dbe2ea",
              borderRadius: "8px",
              background: "#fff",
              color: "#14213d",
            }}
          >
            <option value="ALL">
              {ar ? "كل المنتجات" : "All Products"}
            </option>

            {uniqueProducts.map((product, idx) => {
              const pid = product.id || product._id || `uprod-${idx}`;
              return (
                <option key={pid} value={product.id || product._id || ""}>
                  {product.name}
                </option>
              );
            })}
          </select>

          {[
            { value: "ALL", label: ar ? "كل الحركات" : "All Movements" },
            { value: "IN", label: ar ? "دخول" : "Stock In" },
            { value: "OUT", label: ar ? "خروج" : "Stock Out" },
            { value: "ADJUSTMENT", label: ar ? "تعديل" : "Adjustment" },
          ].map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => setTypeFilter(filter.value)}
              style={{
                border: "1px solid #dbe2ea",
                borderRadius: "8px",
                padding: "8px 14px",
                background: typeFilter === filter.value ? "#14213d" : "#fff",
                color: typeFilter === filter.value ? "#fff" : "#475569",
                cursor: "pointer",
              }}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <div
          style={{
            padding: "0 20px 18px",
            display: "flex",
            gap: "12px",
            flexWrap: "wrap",
            alignItems: "end",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontSize: "13px", color: "#64748b" }}>
              {ar ? "من تاريخ" : "From Date"}
            </label>
            <input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => setStartDate(e.target.value)}
              style={{
                padding: "9px 12px",
                border: "1px solid #dbe2ea",
                borderRadius: "8px",
                background: "#fff",
                color: "#14213d",
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label style={{ fontSize: "13px", color: "#64748b" }}>
              {ar ? "إلى تاريخ" : "To Date"}
            </label>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              style={{
                padding: "9px 12px",
                border: "1px solid #dbe2ea",
                borderRadius: "8px",
                background: "#fff",
                color: "#14213d",
              }}
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              style={{
                border: "none",
                background: "#f1f5f9",
                color: "#475569",
                borderRadius: "8px",
                padding: "10px 14px",
                cursor: "pointer",
              }}
            >
              {ar ? "مسح كل الفلاتر ×" : "Clear All Filters ×"}
            </button>
          )}

          <ExportMenu
            rows={exportRows}
            fileName="NEXORA-Stock-Movements"
            title={ar ? "سجل حركات المخزون" : "Stock Movements Report"}
          />
        </div>

        <div className="transactions-table-wrap">
          <table className="transactions-table">
            <thead>
              <tr>
                <th>{ar ? "المنتج" : "Product"}</th>
                <th>{ar ? "نوع الحركة" : "Movement"}</th>
                <th>{ar ? "الكمية" : "Quantity"}</th>
                <th>{ar ? "قبل الحركة" : "Before"}</th>
                <th>{ar ? "بعد الحركة" : "After"}</th>
                <th>{ar ? "المرجع" : "Reference"}</th>
                <th>{ar ? "التاريخ" : "Date"}</th>
              </tr>
            </thead>

            <tbody>
              {filteredMovements.length > 0 ? (
                filteredMovements.map((movement) => (
                  <tr key={movement.id}>
                    <td>
                      <strong>{movement.productName || "-"}</strong>
                    </td>

                    <td>
                      <span
                        className={`status-badge ${
                          movement.type === "IN"
                            ? "completed"
                            : movement.type === "OUT"
                              ? "pending"
                              : ""
                        }`}
                        style={
                          movement.type === "ADJUSTMENT"
                            ? {
                                background: "#fef3c7",
                                color: "#92400e",
                                border: "1px solid #fcd34d",
                              }
                            : {}
                        }
                      >
                        {getMovementLabel(movement)}
                      </span>
                    </td>

                    <td>{getQuantityLabel(movement)}</td>

                    <td>
                      {Number(movement.stockBefore || 0).toLocaleString()}
                    </td>

                    <td>
                      {Number(movement.stockAfter || 0).toLocaleString()}
                    </td>

                    <td>{getReferenceLabel(movement)}</td>

                    <td>{movement.date || "-"}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="purchases-empty">
                    <span><AppIcon name="fa-solid fa-right-left" size={15} /></span>
                    <strong>
                      {hasActiveFilters
                        ? ar ? "لا توجد نتائج" : "No results found"
                        : ar ? "لا توجد حركات مخزون حتى الآن" : "No stock movements yet"}
                    </strong>
                    <small>
                      {ar
                        ? "جرّب تغيير الفلاتر أو الفترة الزمنية المحددة."
                        : "Try changing the filters or selected date range."}
                    </small>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="purchases-table-footer">
          {ar
            ? `عرض ${filteredMovements.length} من ${stockMovements.length} حركة`
            : `Showing ${filteredMovements.length} of ${stockMovements.length} movements`}
        </div>
      </div>
    </div>
  );
}
