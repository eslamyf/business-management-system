import { useCallback, useMemo } from "react";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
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

const CATEGORY_COLORS = ["", "green", "orange", "purple"];

export default function Dashboard() {
  const { language } = useLanguage();
  const ar = language === "ar";

  const {
    customers = [],
    products = [],
    sales = [],
    purchases = [],
    expenses = [],
  } = useData();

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

  // Single-pass O(N) aggregation over sales (total, today, and 12-month buckets)
  const { totalSales, todaySales, monthlySales, maxSales } = useMemo(() => {
    let total = 0;
    let todayTotal = 0;
    const buckets = Array.from({ length: 12 }, (_, month) => ({
      month,
      value: 0,
    }));

    for (const item of sales) {
      const amount = Number(item.amount || 0);
      total += amount;

      if (item.date === today) {
        todayTotal += amount;
      }

      if (item.date) {
        const date = new Date(`${item.date}T00:00:00`);
        if (!Number.isNaN(date.getTime()) && date.getFullYear() === currentYear) {
          buckets[date.getMonth()].value += amount;
        }
      }
    }

    const max = buckets.reduce((m, item) => (item.value > m ? item.value : m), 1);

    return {
      totalSales: total,
      todaySales: todayTotal,
      monthlySales: buckets,
      maxSales: max,
    };
  }, [sales, today, currentYear]);

  const totalPurchases = useMemo(
    () => purchases.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [purchases]
  );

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
      if (stock <= 5) {
        lowCount += 1;
      }

      const name = product.category || (ar ? "أخرى" : "Other");
      const entry = categoryMap.get(name) || { stock: 0, low: false };
      entry.stock += stock;
      if (stock <= 5) {
        entry.low = true;
      }
      categoryMap.set(name, entry);
    }

    return {
      totalStock: stockSum,
      lowStockCount: lowCount,
      categories: Array.from(categoryMap.entries()).slice(0, 4),
    };
  }, [products, ar]);

  const netResult = totalSales - totalPurchases - totalExpenses;

  const recentTransactions = useMemo(() => {
    const saleRows = sales.map((item) => ({
      id: item.id,
      name: item.customer || (ar ? "عميل" : "Customer"),
      description: item.productName || item.description || "",
      date: item.date,
      amount: Number(item.amount || 0),
      type: "sale",
    }));

    const purchaseRows = purchases.map((item) => ({
      id: item.id,
      name: item.supplier || (ar ? "مورد" : "Supplier"),
      description: item.productName || item.description || "",
      date: item.date,
      amount: Number(item.amount || 0),
      type: "purchase",
    }));

    const expenseRows = expenses.map((item) => ({
      id: item.id,
      name: item.title || (ar ? "مصروف" : "Expense"),
      description: item.notes || item.category || "",
      date: item.date,
      amount: Number(item.amount || 0),
      type: "expense",
    }));

    return [...saleRows, ...purchaseRows, ...expenseRows]
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
      .slice(0, 6);
  }, [sales, purchases, expenses, ar]);

  const monthNames = ar ? MONTH_NAMES_AR : MONTH_NAMES_EN;

  const activity = useMemo(() => {
    return [
      ...sales.map((item) => ({
        id: `sale-${item.id}`,
        title: ar ? "عملية بيع جديدة" : "New sale recorded",
        description:
          item.customer || item.productName || (ar ? "فاتورة مبيعات" : "Sales invoice"),
        date: item.date,
        icon: "fa-solid fa-arrow-trend-up",
        color: "blue",
        amount: Number(item.amount || 0),
      })),
      ...purchases.map((item) => ({
        id: `purchase-${item.id}`,
        title: ar ? "عملية شراء جديدة" : "New purchase recorded",
        description:
          item.supplier || item.productName || (ar ? "فاتورة مشتريات" : "Purchase invoice"),
        date: item.date,
        icon: "fa-solid fa-cart-shopping",
        color: "purple",
        amount: Number(item.amount || 0),
      })),
      ...expenses.map((item) => ({
        id: `expense-${item.id}`,
        title: ar ? "مصروف جديد" : "New expense recorded",
        description: item.title || item.category || (ar ? "بند مصروفات" : "Expense item"),
        date: item.date,
        icon: "fa-solid fa-wallet",
        color: "cyan",
        amount: Number(item.amount || 0),
      })),
    ]
      .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
      .slice(0, 4);
  }, [sales, purchases, expenses, ar]);

  return (
    <div className="dashboard-page">
      {/* Header */}
      <div className="page-heading">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "نظرة عامة على النشاط" : "BUSINESS OVERVIEW"}
          </span>
          <h1>{ar ? "مرحباً بعودتك 👋" : "Welcome back! 👋"}</h1>
          <p>
            {ar
              ? "إليك ملخص أداء نشاطك التجاري بالجنيه المصري اليوم."
              : "Here's your business performance in EGP at a glance."}
          </p>
        </div>

        <div className="dashboard-date">{formattedToday}</div>
      </div>

      {/* Statistics */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon blue"><i className="fa-solid fa-users" aria-hidden="true" /></div>
          <div className="stat-content">
            <p>{ar ? "إجمالي العملاء" : "Total Customers"}</p>
            <h2>{customers.length.toLocaleString()}</h2>
            <span className="stat-change">
              {ar ? "العملاء النشطون بالنظام" : "Registered customers"}
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon cyan"><i className="fa-solid fa-boxes-stacked" aria-hidden="true" /></div>
          <div className="stat-content">
            <p>{ar ? "إجمالي المنتجات" : "Total Products"}</p>
            <h2>{products.length.toLocaleString()}</h2>
            <span className="stat-change">
              {totalStock.toLocaleString()} {ar ? "وحدة بالمخزون" : "units in stock"}
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon purple"><i className="fa-solid fa-arrow-trend-up" aria-hidden="true" /></div>
          <div className="stat-content">
            <p>{ar ? "إجمالي المبيعات" : "Total Sales"}</p>
            <h2>{money(totalSales)}</h2>
            <span className="stat-change">
              {sales.length.toLocaleString()}{" "}
              {ar ? "فاتورة بيع" : "sales invoices"}
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon orange"><i className="fa-solid fa-cart-shopping" aria-hidden="true" /></div>
          <div className="stat-content">
            <p>{ar ? "إجمالي المشتريات" : "Total Purchases"}</p>
            <h2>{money(totalPurchases)}</h2>
            <span className="stat-change">
              {purchases.length.toLocaleString()}{" "}
              {ar ? "فاتورة شراء" : "purchase invoices"}
            </span>
          </div>
        </div>
      </div>

      {/* Main Analytics */}
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>{ar ? "تحليل المبيعات" : "Sales Overview"}</h3>
              <p>
                {ar
                  ? "حركة المبيعات الشهرية بالجنيه المصري خلال العام الحالي"
                  : "Monthly sales in EGP this year"}
              </p>
            </div>
            <span className="live-indicator">● {currentYear}</span>
          </div>

          <div className="chart-summary">
            <div>
              <span>{ar ? "إجمالي الإيرادات" : "Total Revenue"}</span>
              <h2>{money(totalSales)}</h2>
            </div>
            <span className="chart-growth">
              {ar ? "مبيعات اليوم" : "Today"}: {money(todaySales)}
            </span>
          </div>

          <div className="chart-placeholder">
            <div className="chart-bars">
              {monthlySales.map((item) => (
                <div className="chart-column" key={item.month}>
                  <div className="chart-bar-track">
                    <div
                      className="chart-bar-fill"
                      style={{
                        height: `${Math.max((item.value / maxSales) * 100, item.value > 0 ? 8 : 2)}%`,
                      }}
                      title={`${monthNames[item.month]}: ${money(item.value)}`}
                    />
                  </div>
                  <span>{monthNames[item.month]}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Recent Activity */}
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>{ar ? "آخر النشاطات" : "Recent Activity"}</h3>
              <p>{ar ? "أحدث العمليات في النظام" : "Latest business operations"}</p>
            </div>
            <span className="live-indicator">● {ar ? "محدث" : "Updated"}</span>
          </div>

          {activity.length === 0 ? (
            <div className="dashboard-empty">
              {ar ? "لا توجد نشاطات حتى الآن." : "No activity yet."}
            </div>
          ) : (
            activity.map((item) => (
              <div className="activity-item" key={item.id}>
                <div className={`activity-icon ${item.color}`}>
                  <i className={item.icon} aria-hidden="true" />
                </div>
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.description}</p>
                  <small>
                    {formatDate(item.date)} · {money(item.amount)}
                  </small>
                </div>
              </div>
            ))
          )}
        </section>
      </div>

      {/* Bottom Sections */}
      <div className="dashboard-bottom-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>{ar ? "أحدث المعاملات" : "Recent Transactions"}</h3>
              <p>
                {ar
                  ? "آخر المبيعات والمشتريات والمصروفات"
                  : "Latest sales, purchases and expenses"}
              </p>
            </div>
          </div>

          <div className="transactions-table-wrap">
            <table className="transactions-table">
              <thead>
                <tr>
                  <th>{ar ? "النوع" : "Type"}</th>
                  <th>{ar ? "الاسم / البيان" : "Name / Details"}</th>
                  <th>{ar ? "التاريخ" : "Date"}</th>
                  <th>{ar ? "القيمة" : "Amount"}</th>
                </tr>
              </thead>

              <tbody>
                {recentTransactions.length === 0 ? (
                  <tr>
                    <td colSpan="4">
                      {ar ? "لا توجد معاملات حتى الآن" : "No transactions yet"}
                    </td>
                  </tr>
                ) : (
                  recentTransactions.map((item, index) => (
                    <tr key={`${item.type}-${item.id}-${index}`}>
                      <td>
                        {item.type === "sale"
                          ? ar
                            ? "بيع"
                            : "Sale"
                          : item.type === "purchase"
                            ? ar
                              ? "شراء"
                              : "Purchase"
                            : ar
                              ? "مصروف"
                              : "Expense"}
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
                          item.type === "sale"
                            ? "amount-positive"
                            : "amount-negative"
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

        {/* Inventory */}
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>{ar ? "حالة المخزون" : "Inventory Status"}</h3>
              <p>{ar ? "توزيع المنتجات حسب التصنيف" : "Products by category"}</p>
            </div>

            <span className="alert-count">
              {lowStockCount} {ar ? "منخفض" : "Low"}
            </span>
          </div>

          {categories.length === 0 ? (
            <div className="dashboard-empty">
              {ar ? "لم تتم إضافة منتجات بعد." : "No products added yet."}
            </div>
          ) : (
            categories.map(([name, info], index) => (
              <div className="inventory-item" key={name}>
                <div className="inventory-info">
                  <strong>{name}</strong>
                  <span>
                    {info.stock.toLocaleString()} {ar ? "وحدة" : "units"}
                  </span>
                </div>

                <span
                  className={`stock-warning ${info.low ? "orange" : CATEGORY_COLORS[index]}`}
                >
                  {info.low
                    ? ar
                      ? "كمية منخفضة"
                      : "Low stock"
                    : ar
                      ? "متوفر"
                      : "Available"}
                </span>
              </div>
            ))
          )}

          <div className="inventory-item">
            <div className="inventory-info">
              <strong>{ar ? "نتيجة النشاط" : "Business Result"}</strong>
              <span>
                {ar
                  ? `المبيعات - المشتريات - المصروفات (${money(totalExpenses)})`
                  : `Sales - Purchases - Expenses (${money(totalExpenses)})`}
              </span>
            </div>
            <strong
              className={netResult >= 0 ? "amount-positive" : "amount-negative"}
            >
              {money(netResult)}
            </strong>
          </div>

          <p className="inventory-note">
            {ar
              ? "النتيجة تقديرية بالجنيه المصري وفق البيانات المسجلة في النظام."
              : "Estimated result in EGP based on recorded system data."}
          </p>
        </section>
      </div>

      <footer className="dashboard-footer">
        © {currentYear} NEXORA.{" "}
        {ar ? "جميع الحقوق محفوظة." : "All rights reserved."}
      </footer>
    </div>
  );
}
