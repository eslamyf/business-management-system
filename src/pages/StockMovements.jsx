
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { useLanguage } from "../LanguageContext";
import { useData } from "../DataContext.jsx";

export default function StockMovements() {
  const { language } = useLanguage();
  const ar = language === "ar";
  const { stockMovements = [] } = useData();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [productFilter, setProductFilter] = useState("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const uniqueProducts = useMemo(() => {
    const productsMap = new Map();

    stockMovements.forEach((movement) => {
      if (movement.productId !== undefined && movement.productId !== null) {
        productsMap.set(
          String(movement.productId),
          movement.productName || (ar ? "منتج بدون اسم" : "Unnamed product")
        );
      }
    });

    return Array.from(productsMap, ([id, name]) => ({ id, name }));
  }, [stockMovements, ar]);

  const filteredMovements = useMemo(() => {
    return [...stockMovements]
      .filter((movement) => {
        const matchesType =
          typeFilter === "ALL" || movement.type === typeFilter;

        const matchesProduct =
          productFilter === "ALL" ||
          String(movement.productId) === productFilter;

        const searchText = [
          movement.productName,
          movement.description,
          movement.referenceId,
          movement.referenceType,
          movement.type,
        ]
          .join(" ")
          .toLowerCase();

        const matchesSearch = searchText.includes(search.toLowerCase());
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

  const totalIn = stockMovements
    .filter((movement) => movement.type === "IN")
    .reduce((sum, movement) => sum + Number(movement.quantity || 0), 0);

  const totalOut = stockMovements
    .filter((movement) => movement.type === "OUT")
    .reduce((sum, movement) => sum + Number(movement.quantity || 0), 0);

  const totalAdjustments = stockMovements.filter(
    (movement) => movement.type === "ADJUSTMENT"
  ).length;

  function getAdjustmentDifference(movement) {
    return (
      Number(movement.stockAfter || 0) -
      Number(movement.stockBefore || 0)
    );
  }

  function getMovementLabel(movement) {
    if (movement.type === "IN") return ar ? "دخول" : "IN";
    if (movement.type === "OUT") return ar ? "خروج" : "OUT";

    const difference = getAdjustmentDifference(movement);
    const sign = difference > 0 ? "+" : "";

    return ar
      ? `تعديل (${sign}${difference})`
      : `Adjustment (${sign}${difference})`;
  }

  function getReferenceLabel(movement) {
    const referenceName =
      movement.referenceType === "SALE"
        ? ar ? "بيع" : "Sale"
        : movement.referenceType === "PURCHASE"
          ? ar ? "شراء" : "Purchase"
          : movement.referenceType === "ADJUSTMENT"
            ? ar ? "تعديل" : "Adjustment"
            : "-";

    return movement.referenceId
      ? `${referenceName} #${String(movement.referenceId).slice(-6)}`
      : referenceName;
  }

  function getQuantityLabel(movement) {
    if (movement.type === "ADJUSTMENT") {
      const difference = getAdjustmentDifference(movement);
      return `${difference > 0 ? "+" : ""}${difference.toLocaleString()}`;
    }

    return Number(movement.quantity || 0).toLocaleString();
  }

  function clearFilters() {
    setSearch("");
    setTypeFilter("ALL");
    setProductFilter("ALL");
    setStartDate("");
    setEndDate("");
  }

  function exportToExcel() {
    if (filteredMovements.length === 0) return;

    const excelData = filteredMovements.map((movement) => ({
      [ar ? "المنتج" : "Product"]:
        movement.productName || "-",

      [ar ? "نوع الحركة" : "Movement"]:
        getMovementLabel(movement),

      [ar ? "الكمية" : "Quantity"]:
        getQuantityLabel(movement),

      [ar ? "قبل الحركة" : "Before"]:
        Number(movement.stockBefore || 0),

      [ar ? "بعد الحركة" : "After"]:
        Number(movement.stockAfter || 0),

      [ar ? "المرجع" : "Reference"]:
        getReferenceLabel(movement),

      [ar ? "التاريخ" : "Date"]:
        movement.date || "-",
    }));

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();

    worksheet["!views"] = [
      {
        rightToLeft: ar,
        showGridLines: false,
      },
    ];

    worksheet["!cols"] = [
      { wch: 25 },
      { wch: 22 },
      { wch: 14 },
      { wch: 16 },
      { wch: 16 },
      { wch: 22 },
      { wch: 18 },
    ];

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      ar ? "حركات المخزون" : "Stock Movements"
    );

    XLSX.writeFile(
      workbook,
      `NEXORA-Stock-Movements-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  }

  function formatDate(date) {
    if (!date) return "-";
    return date;
  }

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
      </div>

      <div className="purchases-stats">
        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon blue">⇄</div>
          <div>
            <span>{ar ? "إجمالي الحركات" : "Total Movements"}</span>
            <h2>{stockMovements.length}</h2>
            <small>{ar ? "كل الحركات المسجلة" : "All recorded movements"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon green">↓</div>
          <div>
            <span>{ar ? "إجمالي الدخول" : "Total Stock In"}</span>
            <h2>{totalIn.toLocaleString()}</h2>
            <small>{ar ? "كمية المنتجات المضافة" : "Units added to stock"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon orange">↑</div>
          <div>
            <span>{ar ? "إجمالي الخروج" : "Total Stock Out"}</span>
            <h2>{totalOut.toLocaleString()}</h2>
            <small>{ar ? "كمية المنتجات المنصرفة" : "Units removed from stock"}</small>
          </div>
        </div>

        <div className="stat-card purchases-stat-card">
          <div className="purchases-stat-icon purple">▤</div>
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
            <span>⌕</span>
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
              <button type="button" onClick={() => setSearch("")}>
                ×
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

            {uniqueProducts.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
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

          <button
            type="button"
            onClick={exportToExcel}
            disabled={filteredMovements.length === 0}
            style={{
              border: "none",
              background: "#16a34a",
              color: "#fff",
              borderRadius: "8px",
              padding: "10px 14px",
              cursor:
                filteredMovements.length === 0 ? "not-allowed" : "pointer",
              opacity: filteredMovements.length === 0 ? 0.5 : 1,
            }}
          >
            ↓ {ar ? "تصدير Excel" : "Export Excel"}
          </button>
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

                    <td>{formatDate(movement.date)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="purchases-empty">
                    <span>⇄</span>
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
