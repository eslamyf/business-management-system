import AppIcon from "../components/AppIcon";
import { useCallback, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
import { canAccessRoute, hasUserPermission, ROLE_LABELS } from "../utils/permissions";
import {
  formatDisplayDate,
  formatLocalizedMoney,
  getTodayDate,
} from "../utils/formatters";

const MONTH_NAMES_AR = [
  "ينا", "فبر", "مار", "أبر", "ماي", "يون",
  "يول", "أغس", "سبت", "أكت", "نوف", "ديس",
];

const MONTH_NAMES_EN = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const WEEKDAY_NAMES_AR = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
const WEEKDAY_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatCompactAxisValue(value) {
  const num = Number(value || 0);
  if (num === 0) return "0";
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}m`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return String(Math.round(num));
}

function toIsoDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function Dashboard() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const navigate = useNavigate();
  const ar = language === "ar";

  const canViewSales = hasUserPermission(user, "sales.view", "pos.use");
  const canViewCustomers = hasUserPermission(user, "customers.view", "sales.view");
  const canViewProducts = hasUserPermission(user, "inventory.view");
  const canViewPurchases = hasUserPermission(user, "purchases.view");
  const canViewReturns = hasUserPermission(user, "returns.view", "sales.view");
  const canViewExpenses = hasUserPermission(user, "expenses.view", "treasury.vouchers.view");
  const canViewAccounting = hasUserPermission(user, "accounting.reports.view", "treasury.vouchers.view");
  const canViewMovements = hasUserPermission(user, "inventory.manage", "accounting.reports.view");
  const canUsePos = hasUserPermission(user, "pos.use", "pos.reports.view");

  const {
    customers = [],
    products = [],
    sales = [],
    purchases = [],
    expenses = [],
    returns = [],
    stockMovements = [],
    settings,
  } = useData();

  const [showAllKpis, setShowAllKpis] = useState(false);
  const [weeklyMode, setWeeklyMode] = useState("sales");
  const [monthlyMode, setMonthlyMode] = useState("sales");

  const money = useCallback(
    (value) => formatLocalizedMoney(value, ar),
    [ar]
  );

  const formatDate = useCallback(
    (value) => formatDisplayDate(value, ar),
    [ar]
  );

  const today = useMemo(() => getTodayDate(), []);
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const threshold = Number(settings?.lowStockThreshold ?? 5);

  const formattedToday = useMemo(
    () =>
      new Date().toLocaleDateString(ar ? "ar-EG" : "en-US", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [ar]
  );

  // Aggregate sales & purchases totals, monthly buckets, and last-7-days buckets
  const analytics = useMemo(() => {
    let salesSum = 0;
    let todaySalesSum = 0;
    let paidSalesCount = 0;
    let pendingCount = 0;

    let purchasesSum = 0;
    let todayPurchasesSum = 0;

    const monthlySales = Array.from({ length: 12 }, (_, month) => ({ month, value: 0 }));
    const monthlyPurchases = Array.from({ length: 12 }, (_, month) => ({ month, value: 0 }));

    // Build last 7 days map
    const last7Days = [];
    const dayBucketMap = new Map();
    const now = new Date();
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const iso = toIsoDate(d);
      const bucket = {
        iso,
        dayIndex: d.getDay(),
        sales: 0,
        purchases: 0,
      };
      last7Days.push(bucket);
      dayBucketMap.set(iso, bucket);
    }

    for (const item of sales) {
      const amount = Number(item.amount || 0);
      salesSum += amount;
      if (item.date === today) todaySalesSum += amount;
      if (item.status === "Paid") paidSalesCount += 1;
      else pendingCount += 1;

      if (item.date) {
        const dayEntry = dayBucketMap.get(item.date);
        if (dayEntry) dayEntry.sales += amount;

        const date = new Date(`${item.date}T00:00:00`);
        if (!Number.isNaN(date.getTime()) && date.getFullYear() === currentYear) {
          monthlySales[date.getMonth()].value += amount;
        }
      }
    }

    for (const item of purchases) {
      const amount = Number(item.amount || 0);
      purchasesSum += amount;
      if (item.date === today) todayPurchasesSum += amount;
      if (item.status !== "Paid") pendingCount += 1;

      if (item.date) {
        const dayEntry = dayBucketMap.get(item.date);
        if (dayEntry) dayEntry.purchases += amount;

        const date = new Date(`${item.date}T00:00:00`);
        if (!Number.isNaN(date.getTime()) && date.getFullYear() === currentYear) {
          monthlyPurchases[date.getMonth()].value += amount;
        }
      }
    }

    return {
      totalSales: salesSum,
      todaySales: todaySalesSum,
      paidSalesCount,
      pendingCount,
      totalPurchases: purchasesSum,
      todayPurchases: todayPurchasesSum,
      avgSaleValue: sales.length > 0 ? salesSum / sales.length : 0,
      monthlySales,
      monthlyPurchases,
      last7Days,
    };
  }, [sales, purchases, today, currentYear]);

  const totalExpenses = useMemo(
    () => expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [expenses]
  );

  const { totalStock, lowStockCount, categories } = useMemo(() => {
    let stockSum = 0;
    let lowCount = 0;
    const categoryMap = new Map();

    for (const product of products) {
      const stock = Number(product.stock || 0);
      stockSum += stock;
      if (stock <= threshold) lowCount += 1;

      const name = product.category || (ar ? "أخرى" : "Other");
      const entry = categoryMap.get(name) || { stock: 0, low: false };
      entry.stock += stock;
      if (stock <= threshold) entry.low = true;
      categoryMap.set(name, entry);
    }

    return {
      totalStock: stockSum,
      lowStockCount: lowCount,
      categories: Array.from(categoryMap.entries()).slice(0, 4),
    };
  }, [products, threshold, ar]);

  const netResult = analytics.totalSales - analytics.totalPurchases - totalExpenses;

  const kpiTiles = useMemo(() => {
    const allTiles = [
      {
        id: "pos",
        label: ar ? "نقاط البيع والورديات" : "POS & Shifts",
        value: ar ? "فتح نقطة البيع" : "Open POS",
        icon: "fa-solid fa-cash-register",
        route: "/pos-workspace",
        allowed: canUsePos && user?.role !== "admin",
        featured: user?.role === "cashier",
      },
      {
        id: "customers",
        label: ar ? "العملاء" : "Customers",
        value: customers.length.toLocaleString(),
        icon: "fa-solid fa-users",
        route: "/customers",
        allowed: canViewCustomers,
      },
      {
        id: "products",
        label: ar ? "الأصناف والمنتجات" : "Products",
        value: products.length.toLocaleString(),
        icon: "fa-solid fa-boxes-stacked",
        route: "/products",
        allowed: canViewProducts,
      },
      {
        id: "sales",
        label: ar ? "فواتير البيع" : "Sales Invoices",
        value: sales.length.toLocaleString(),
        icon: "fa-solid fa-receipt",
        route: "/sales",
        featured: user?.role !== "cashier",
        allowed: canViewSales,
      },
      {
        id: "purchases",
        label: ar ? "فواتير الشراء" : "Purchase Invoices",
        value: purchases.length.toLocaleString(),
        icon: "fa-solid fa-cart-flatbed",
        route: "/purchases",
        allowed: canViewPurchases,
      },
      {
        id: "returns",
        label: ar ? "المرتجعات" : "Sales Returns",
        value: returns.length.toLocaleString(),
        icon: "fa-solid fa-rotate-left",
        route: "/returns",
        allowed: canViewReturns,
      },
      {
        id: "expenses",
        label: ar ? "المصروفات وأذون الصرف" : "Expense Vouchers",
        value: expenses.length.toLocaleString(),
        icon: "fa-solid fa-money-check-dollar",
        route: "/expenses",
        allowed: canViewExpenses,
      },
      {
        id: "movements",
        label: ar ? "حركات المخزن" : "Stock Movements",
        value: stockMovements.length.toLocaleString(),
        icon: "fa-solid fa-right-left",
        route: "/stock-movements",
        allowed: canViewMovements,
      },
      {
        id: "paid-sales",
        label: ar ? "فواتير بيع نقدية" : "Cash Sales",
        value: analytics.paidSalesCount.toLocaleString(),
        icon: "fa-solid fa-circle-check",
        route: "/sales",
        allowed: canViewSales,
      },
      {
        id: "pending-invoices",
        label: ar ? "فواتير آجلة (مستحقة)" : "Pending Invoices",
        value: analytics.pendingCount.toLocaleString(),
        icon: "fa-solid fa-clock",
        route: canAccessRoute(user, "/accounting") ? "/accounting" : "/sales",
        allowed: canViewSales || canViewAccounting,
      },
      {
        id: "low-stock",
        label: ar ? "أصناف قربت تخلص" : "Low Stock Items",
        value: lowStockCount.toLocaleString(),
        icon: "fa-solid fa-triangle-exclamation",
        route: "/products",
        allowed: canViewProducts,
      },
      {
        id: "total-units",
        label: ar ? "إجمالي القطع في المخزن" : "Total Stock Units",
        value: totalStock.toLocaleString(),
        icon: "fa-solid fa-cubes",
        route: "/products",
        allowed: canViewProducts,
      },
      {
        id: "net-result",
        label: ar ? "صافي نتيجة الشغل" : "Net Business Result",
        value: money(netResult),
        icon: "fa-solid fa-scale-balanced",
        route: "/accounting",
        allowed: canViewAccounting && canViewPurchases && canViewExpenses,
      },
    ];
    return allTiles.filter((t) => t.allowed && canAccessRoute(user, t.route));
  }, [
    ar,
    user,
    canUsePos,
    canViewCustomers,
    canViewProducts,
    canViewSales,
    canViewPurchases,
    canViewReturns,
    canViewExpenses,
    canViewMovements,
    canViewAccounting,
    customers.length,
    products.length,
    sales.length,
    purchases.length,
    returns.length,
    expenses.length,
    stockMovements.length,
    analytics.paidSalesCount,
    analytics.pendingCount,
    lowStockCount,
    totalStock,
    netResult,
    money,
  ]);

  const visibleKpis = showAllKpis ? kpiTiles : kpiTiles.slice(0, 6);

  const weeklySeries = useMemo(() => {
    const items = analytics.last7Days.map((d) => ({
      key: d.iso,
      label: ar ? WEEKDAY_NAMES_AR[d.dayIndex] : WEEKDAY_NAMES_EN[d.dayIndex],
      value: weeklyMode === "sales" ? d.sales : d.purchases,
    }));
    const max = items.reduce((m, x) => (x.value > m ? x.value : m), 0);
    return { items, max: max > 0 ? max : 1 };
  }, [analytics.last7Days, weeklyMode, ar]);

  const monthlySeries = useMemo(() => {
    const raw = monthlyMode === "sales" ? analytics.monthlySales : analytics.monthlyPurchases;
    const monthNames = ar ? MONTH_NAMES_AR : MONTH_NAMES_EN;
    const items = raw.map((m) => ({
      key: m.month,
      label: monthNames[m.month],
      value: m.value,
    }));
    const max = items.reduce((m, x) => (x.value > m ? x.value : m), 0);
    return { items, max: max > 0 ? max : 1 };
  }, [analytics.monthlySales, analytics.monthlyPurchases, monthlyMode, ar]);

  const recentTransactions = useMemo(() => {
    const saleRows = canViewSales
      ? sales.map((item) => ({
          id: item.id,
          name: item.customer || (ar ? "عميل" : "Customer"),
          description: item.productName || item.description || "",
          date: item.date,
          amount: Number(item.amount || 0),
          type: "sale",
        }))
      : [];

    const purchaseRows = canViewPurchases
      ? purchases.map((item) => ({
          id: item.id,
          name: item.supplier || (ar ? "مورد" : "Supplier"),
          description: item.productName || item.description || "",
          date: item.date,
          amount: Number(item.amount || 0),
          type: "purchase",
        }))
      : [];

    const expenseRows = canViewExpenses
      ? expenses.map((item) => ({
          id: item.id,
          name: item.title || (ar ? "مصروف" : "Expense"),
          description: item.notes || item.category || "",
          date: item.date,
          amount: Number(item.amount || 0),
          type: "expense",
        }))
      : [];

    return [...saleRows, ...purchaseRows, ...expenseRows]
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
      .slice(0, 6);
  }, [sales, purchases, expenses, ar, canViewSales, canViewPurchases, canViewExpenses]);

  if (user?.role === "customer") {
    return <Navigate to="/customer-portal" replace />;
  }

  const roleBadgeLabel = ROLE_LABELS[user?.role]?.[ar ? "ar" : "en"] || "";
  const canViewNetProfit = canViewAccounting && canViewPurchases && canViewExpenses;

  return (
    <div className="dashboard-page">
      <div className="erp-dashboard-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar
              ? `لوحة العمل · ${roleBadgeLabel}`
              : `WORKSPACE OVERVIEW · ${roleBadgeLabel.toUpperCase()}`}
          </span>
          <h1>
            {settings?.companyName && ar
              ? settings.companyName
              : settings?.companyNameEn && !ar
                ? settings.companyNameEn
                : ar
                  ? "لوحة التحكم الرئيسية"
                  : "Executive Dashboard"}
          </h1>
          <p>
            {ar
              ? "يظهر لك هنا الملخص والمؤشرات المسموحة لصلاحيات حسابك فقط."
              : "Showing operational KPIs and activities scoped to your assigned permissions."}
          </p>
        </div>

        <div className="erp-date-pill">
          <AppIcon name="fa-regular fa-calendar" size={15} />
          <span>{formattedToday}</span>
        </div>
      </div>

      {/* Simple Mode Quick Actions (>= 44px accessible targets) */}
      <section
        aria-label={ar ? "إجراءات سريعة" : "Quick actions"}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: "12px",
          marginBottom: "18px",
        }}
      >
        {[
          { label: ar ? "فاتورة جديدة" : "New Invoice", icon: "fa-file-invoice", route: "/sales-erp", color: "#2563eb" },
          { label: ar ? "قبض (فلوس داخلة)" : "Money In", icon: "fa-arrow-down", route: "/treasury", color: "#059669" },
          { label: ar ? "صرف (فلوس خارجة)" : "Money Out", icon: "fa-arrow-up", route: "/expenses", color: "#dc2626" },
          { label: ar ? "العملاء" : "Customers", icon: "fa-users", route: "/customers", color: "#7c3aed" },
          { label: ar ? "التقارير" : "Reports", icon: "fa-chart-pie", route: "/reports", color: "#0891b2" },
        ]
          .filter((a) => canAccessRoute(user, a.route))
          .map((action) => (
            <button
              key={action.route + action.icon}
              type="button"
              onClick={() => navigate(action.route)}
              style={{
                minHeight: "52px",
                padding: "10px 14px",
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
                background: "#ffffff",
                color: "#0f172a",
                fontWeight: 700,
                fontSize: "14px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                cursor: "pointer",
                boxShadow: "0 1px 2px rgba(15, 23, 42, 0.05)",
              }}
            >
              <span style={{ color: action.color, display: "inline-flex" }}>
                <AppIcon name={action.icon} size={18} />
              </span>
              <span>{action.label}</span>
            </button>
          ))}
      </section>

      {/* Expandable Enterprise KPI Grid */}
      <section className="erp-kpi-section" aria-label={ar ? "مؤشرات الأداء" : "KPIs"}>
        <div className="erp-kpi-grid">
          {visibleKpis.map((tile) => (
            <button
              key={tile.id}
              type="button"
              className={`erp-kpi-tile ${tile.featured ? "featured" : ""}`}
              onClick={() => navigate(tile.route)}
            >
              <div className="erp-kpi-icon">
                <AppIcon name={tile.icon} size={18} />
              </div>
              <div className="erp-kpi-meta">
                <span className="erp-kpi-label">{tile.label}</span>
                <strong className="erp-kpi-value">{tile.value}</strong>
              </div>
            </button>
          ))}
        </div>

        {kpiTiles.length > 6 && (
          <div className="erp-expand-toggle-wrap">
            <button
              type="button"
              className="erp-expand-toggle"
              onClick={() => setShowAllKpis((prev) => !prev)}
            >
              <AppIcon
                name={showAllKpis ? "fa-chevron-up" : "fa-chevron-down"}
                size={14}
              />
              <span>
                {showAllKpis
                  ? ar ? "عرض أقل" : "Show Less"
                  : ar ? "عرض تفاصيل أكتر" : "Show More"}
              </span>
            </button>
          </div>
        )}
      </section>

      {/* Dual Interactive Charts (Weekly + Monthly) */}
      <section className="erp-charts-grid">
        <div className="erp-chart-card">
          <div className="erp-chart-header">
            <div className="erp-chart-title">
              <h2>
                {canViewPurchases
                  ? ar ? "نمو المبيعات والمشتريات" : "Revenue Growth"
                  : ar ? "حركة المبيعات الأسبوعية" : "Weekly Sales"}
              </h2>
              <p>
                {ar
                  ? "ملخص شغل آخر 7 أيام"
                  : "Overview of the last 7 days"}
              </p>
            </div>

            <div className="erp-chart-tabs">
              {canViewSales && (
                <button
                  type="button"
                  className={`erp-chart-tab ${weeklyMode === "sales" ? "active" : ""}`}
                  onClick={() => setWeeklyMode("sales")}
                >
                  <AppIcon name="fa-solid fa-truck-fast" size={15} />
                  <span>{ar ? "المبيعات" : "Sales"}</span>
                </button>
              )}
              {canViewPurchases && (
                <button
                  type="button"
                  className={`erp-chart-tab ${weeklyMode === "purchases" ? "active" : ""}`}
                  onClick={() => setWeeklyMode("purchases")}
                >
                  <AppIcon name="fa-solid fa-cart-shopping" size={15} />
                  <span>{ar ? "المشتريات" : "Purchases"}</span>
                </button>
              )}
            </div>
          </div>

          <div className="erp-bars-stage">
            {weeklySeries.items.map((item) => {
              const isPeak = item.value > 0 && item.value === weeklySeries.max;
              const pct =
                item.value > 0
                  ? Math.max((item.value / weeklySeries.max) * 100, 10)
                  : 3;

              return (
                <div
                  className="erp-bar-col"
                  key={item.key}
                  title={`${item.label}: ${money(item.value)}`}
                >
                  <span className="erp-bar-value">
                    {formatCompactAxisValue(item.value)}
                  </span>
                  <div className="erp-bar-track">
                    <div
                      className={`erp-bar-fill ${isPeak ? "peak" : ""}`}
                      style={{ transform: `scaleY(${Math.max(pct / 100, 0.03)})` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="erp-x-labels">
            {weeklySeries.items.map((item) => (
              <span key={item.key}>{item.label}</span>
            ))}
          </div>
        </div>

        <div className="erp-chart-card">
          <div className="erp-chart-header">
            <div className="erp-chart-title">
              <h2>
                {canViewPurchases
                  ? ar ? "تقرير البيع والشراء الشهري" : "Sales & Purchases Report"
                  : ar ? "تقرير المبيعات الشهري" : "Monthly Sales Report"}
              </h2>
              <p>
                {ar
                  ? `ملخص حركة الشهور (${currentYear})`
                  : `Monthly operations overview (${currentYear})`}
              </p>
            </div>

            <div className="erp-chart-tabs">
              {canViewSales && (
                <button
                  type="button"
                  className={`erp-chart-tab ${monthlyMode === "sales" ? "active" : ""}`}
                  onClick={() => setMonthlyMode("sales")}
                >
                  <AppIcon name="fa-solid fa-truck-fast" size={15} />
                  <span>{ar ? "المبيعات" : "Sales"}</span>
                </button>
              )}
              {canViewPurchases && (
                <button
                  type="button"
                  className={`erp-chart-tab ${monthlyMode === "purchases" ? "active" : ""}`}
                  onClick={() => setMonthlyMode("purchases")}
                >
                  <AppIcon name="fa-solid fa-cart-shopping" size={15} />
                  <span>{ar ? "المشتريات" : "Purchases"}</span>
                </button>
              )}
            </div>
          </div>

          <div className="erp-bars-stage">
            {monthlySeries.items.map((item) => {
              const isPeak = item.value > 0 && item.value === monthlySeries.max;
              const pct =
                item.value > 0
                  ? Math.max((item.value / monthlySeries.max) * 100, 10)
                  : 3;

              return (
                <div
                  className="erp-bar-col"
                  key={item.key}
                  title={`${item.label}: ${money(item.value)}`}
                >
                  <span className="erp-bar-value">
                    {formatCompactAxisValue(item.value)}
                  </span>
                  <div className="erp-bar-track">
                    <div
                      className={`erp-bar-fill ${isPeak ? "peak" : ""}`}
                      style={{ transform: `scaleY(${Math.max(pct / 100, 0.03)})` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="erp-x-labels">
            {monthlySeries.items.map((item) => (
              <span key={item.key}>{item.label}</span>
            ))}
          </div>
        </div>
      </section>

      {/* Financial Totals Strip (Permission-Filtered) */}
      <section className="erp-fin-strip">
        {canViewSales && (
          <div className="erp-fin-card">
            <div>
              <span>{ar ? "إجمالي المبيعات" : "Total Sales"}</span>
              <strong>{money(analytics.totalSales)}</strong>
            </div>
            <div className="erp-fin-badge">
              <AppIcon name="fa-solid fa-arrow-trend-up" size={15} />
            </div>
          </div>
        )}

        {canViewPurchases && (
          <div className="erp-fin-card">
            <div>
              <span>{ar ? "إجمالي المشتريات" : "Total Purchases"}</span>
              <strong>{money(analytics.totalPurchases)}</strong>
            </div>
            <div className="erp-fin-badge amber">
              <AppIcon name="fa-solid fa-cart-shopping" size={15} />
            </div>
          </div>
        )}

        {canViewSales && (
          <div className="erp-fin-card">
            <div>
              <span>{ar ? "متوسط قيمة الفاتورة" : "Average Invoice Value"}</span>
              <strong>{money(analytics.avgSaleValue)}</strong>
            </div>
            <div className="erp-fin-badge">
              <AppIcon name="fa-solid fa-calculator" size={15} />
            </div>
          </div>
        )}

        {canViewExpenses && (
          <div className="erp-fin-card">
            <div>
              <span>{ar ? "إجمالي المصروفات" : "Total Expenses"}</span>
              <strong>{money(totalExpenses)}</strong>
            </div>
            <div className="erp-fin-badge red">
              <AppIcon name="fa-solid fa-wallet" size={15} />
            </div>
          </div>
        )}
      </section>

      {/* Bottom Operational Tables */}
      <div className="dashboard-bottom-grid">
        <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>{ar ? "أحدث الحركات المسموحة" : "Recent Operations"}</h2>
                <p>
                  {ar
                    ? "آخر العمليات ضمن نطاق صلاحياتك"
                    : "Latest operations within your role scope"}
                </p>
              </div>
            </div>

          <div className="transactions-table-wrap">
            <table className="transactions-table">
              <thead>
                <tr>
                  <th>{ar ? "النوع" : "Type"}</th>
                  <th>{ar ? "الطرف / البيان" : "Party / Details"}</th>
                  <th>{ar ? "التاريخ" : "Date"}</th>
                  <th>{ar ? "المبلغ" : "Amount"}</th>
                </tr>
              </thead>

              <tbody>
                {recentTransactions.length === 0 ? (
                  <tr>
                    <td colSpan="4" style={{ textAlign: "center", padding: "24px" }}>
                      {ar ? "مفيش حركات متسجلة لحد دلوقتي" : "No transactions yet"}
                    </td>
                  </tr>
                ) : (
                  recentTransactions.map((item, index) => (
                    <tr key={`${item.type}-${item.id}-${index}`}>
                      <td>
                        <span
                          className={`status-badge ${item.type === "sale" ? "status-paid" : "status-pending"
                            }`}
                        >
                          {item.type === "sale"
                            ? ar ? "بيع" : "Sale"
                            : item.type === "purchase"
                              ? ar ? "شراء" : "Purchase"
                              : ar ? "صرف" : "Expense"}
                        </span>
                      </td>
                      <td>
                        <strong>{item.name}</strong>
                        {item.description ? (
                          <div className="tx-subtext">{item.description}</div>
                        ) : null}
                      </td>
                      <td>{formatDate(item.date)}</td>
                      <td
                        className={
                          item.type === "sale" ? "amount-positive" : "amount-negative"
                        }
                      >
                        {item.type === "sale" ? "+" : "-"}
                        {money(item.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>{ar ? "حالة المخزن والأقسام" : "Warehouse & Categories"}</h2>
              <p>{ar ? "توزيع الكميات حسب القسم" : "Inventory breakdown by category"}</p>
            </div>

            <span className="alert-count">
              {lowStockCount} {ar ? "ناقص" : "Low"}
            </span>
          </div>

          {categories.length === 0 ? (
            <div className="dashboard-empty">
              {ar ? "لسه مفيش أصناف متضافة." : "No products added yet."}
            </div>
          ) : (
            categories.map(([name, info]) => (
              <div className="inventory-item" key={name}>
                <div className="inventory-info">
                  <strong>{name}</strong>
                  <span>
                    {info.stock.toLocaleString()} {ar ? "قطعة" : "units"}
                  </span>
                </div>

                <span className={`status-badge ${info.low ? "status-pending" : "status-paid"}`}>
                  {info.low
                    ? ar ? "قرب يخلص" : "Low stock"
                    : ar ? "متوفر" : "Available"}
                </span>
              </div>
            ))
          )}

          {canViewNetProfit && (
            <div className="inventory-item">
              <div className="inventory-info">
                <strong>{ar ? "صافي المكسب التقديري" : "Estimated Net Result"}</strong>
                <span>
                  {ar
                    ? `المبيعات - المشتريات - المصروفات`
                    : `Sales - Purchases - Expenses`}
                </span>
              </div>
              <strong className={netResult >= 0 ? "amount-positive" : "amount-negative"}>
                {money(netResult)}
              </strong>
            </div>
          )}
        </section>
      </div>

      <footer className="dashboard-footer">
        © {currentYear} {ar ? "ميزان لإدارة الأعمال" : "Mizan ERP"}.{" "}
        {ar ? "كل الحقوق محفوظة." : "All rights reserved."}
      </footer>
    </div>
  );
}
