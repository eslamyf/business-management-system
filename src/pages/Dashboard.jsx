
import { useMemo } from "react";
import { useLanguage } from "../LanguageContext";
import { useData } from "../DataContext.jsx";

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

  const money = (value) =>
    `${Number(value || 0).toLocaleString("en-US", {
      maximumFractionDigits: 2,
    })} ${ar ? "ج.م" : "EGP"}`;

  const totalSales = sales.reduce(
    (sum, item) => sum + Number(item.amount || 0), 0
  );

  const totalPurchases = purchases.reduce(
    (sum, item) => sum + Number(item.amount || 0), 0
  );

  const totalExpenses = expenses.reduce(
    (sum, item) => sum + Number(item.amount || 0), 0
  );

  const totalStock = products.reduce(
    (sum, item) => sum + Number(item.stock || 0), 0
  );

  const lowStock = products.filter(
    (item) => Number(item.stock || 0) <= 5
  );

  const today = new Date().toLocaleDateString("en-CA");

  const todaySales = sales
    .filter((item) => item.date === today)
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const netResult = totalSales - totalPurchases - totalExpenses;

  const recentTransactions = useMemo(() => {
    const saleRows = sales.map((item) => ({
      id: item.id,
      name: item.customer || (ar ? "عميل" : "Customer"),
      description: item.productName || item.description || "",
      date: item.date,
      amount: Number(item.amount || 0),
      type: "sale",
      status: item.status || "Paid",
    }));

    const purchaseRows = purchases.map((item) => ({
      id: item.id,
      name: item.supplier || (ar ? "مورد" : "Supplier"),
      description: item.productName || item.description || "",
      date: item.date,
      amount: Number(item.amount || 0),
      type: "purchase",
      status: item.status || "Paid",
    }));

    const expenseRows = expenses.map((item) => ({
      id: item.id,
      name: item.title || (ar ? "مصروف" : "Expense"),
      description: item.notes || item.category || "",
      date: item.date,
      amount: Number(item.amount || 0),
      type: "expense",
      status: item.paymentMethod || "",
    }));

    return [...saleRows, ...purchaseRows, ...expenseRows]
      .sort((a, b) =>
        String(b.date || "").localeCompare(String(a.date || ""))
      )
      .slice(0, 6);
  }, [sales, purchases, expenses, ar]);

  const monthlySales = useMemo(() => {
    const year = new Date().getFullYear();

    return Array.from({ length: 12 }, (_, month) => {
      const value = sales
        .filter((item) => {
          if (!item.date) return false;
          const date = new Date(`${item.date}T00:00:00`);
          return (
            !Number.isNaN(date.getTime()) &&
            date.getFullYear() === year &&
            date.getMonth() === month
          );
        })
        .reduce((sum, item) => sum + Number(item.amount || 0), 0);

      return {
        month,
        value,
      };
    });
  }, [sales]);

  const maxSales = Math.max(
    ...monthlySales.map((item) => item.value),
    1
  );

  const monthNames = ar
    ? ["ينا", "فبر", "مار", "أبر", "ماي", "يون", "يول", "أغس", "سبت", "أكت", "نوف", "ديس"]
    : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const categories = useMemo(() => {
    const map = {};

    products.forEach((product) => {
      const name = product.category || (ar ? "أخرى" : "Other");
      map[name] = (map[name] || 0) + Number(product.stock || 0);
    });

    return Object.entries(map).slice(0, 4);
  }, [products, ar]);

  const categoryColors = ["", "green", "orange", "purple"];

  const formatDate = (value) => {
    if (!value) return "—";

    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString(ar ? "ar-EG" : "en-US", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const activity = [
    ...sales.map((item) => ({
      id: `sale-${item.id}`,
      title: ar ? "عملية بيع جديدة" : "New sale recorded",
      description: item.customer || (ar ? "عميل" : "Customer"),
      date: item.date,
      icon: "↗",
      color: "blue",
      amount: Number(item.amount || 0),
    })),
    ...purchases.map((item) => ({
      id: `purchase-${item.id}`,
      title: ar ? "عملية شراء جديدة" : "New purchase recorded",
      description: item.supplier || (ar ? "مورد" : "Supplier"),
      date: item.date,
      icon: "▤",
      color: "purple",
      amount: Number(item.amount || 0),
    })),
    ...expenses.map((item) => ({
      id: `expense-${item.id}`,
      title: ar ? "مصروف جديد" : "New expense recorded",
      description: item.title || "",
      date: item.date,
      icon: "−",
      color: "cyan",
      amount: Number(item.amount || 0),
    })),
  ]
    .sort((a, b) =>
      String(b.date || "").localeCompare(String(a.date || ""))
    )
    .slice(0, 4);

  return (
    <div className="dashboard-page">

      {/* Header */}
      <div className="page-heading">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "نظرة عامة على النشاط" : "BUSINESS OVERVIEW"}
          </span>

          <h1>
            {ar ? "مرحباً بعودتك 👋" : "Welcome back! 👋"}
          </h1>

          <p>
            {ar
              ? "إليك ملخص أداء نشاطك التجاري اليوم."
              : "Here's your business performance at a glance."}
          </p>
        </div>

        <div className="dashboard-date">
          {new Date().toLocaleDateString(ar ? "ar-EG" : "en-US", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </div>
      </div>

      {/* Statistics */}
      <div className="stats-grid">

        <div className="stat-card">
          <div className="stat-icon blue">♙</div>
          <div className="stat-content">
            <p>{ar ? "إجمالي العملاء" : "Total Customers"}</p>
            <h2>{customers.length.toLocaleString()}</h2>
            <span className="stat-change">
              {ar ? "عدد العملاء المسجلين" : "Registered customers"}
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon cyan">◈</div>
          <div className="stat-content">
            <p>{ar ? "إجمالي المنتجات" : "Total Products"}</p>
            <h2>{products.length.toLocaleString()}</h2>
            <span className="stat-change">
              {totalStock.toLocaleString()} {ar ? "وحدة بالمخزون" : "units in stock"}
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon purple">↗</div>
          <div className="stat-content">
            <p>{ar ? "إجمالي المبيعات" : "Total Sales"}</p>
            <h2>{money(totalSales)}</h2>
            <span className="stat-change">
              {sales.length} {ar ? "فاتورة بيع" : "sales invoices"}
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon orange">▤</div>
          <div className="stat-content">
            <p>{ar ? "إجمالي المشتريات" : "Total Purchases"}</p>
            <h2>{money(totalPurchases)}</h2>
            <span className="stat-change">
              {purchases.length} {ar ? "فاتورة شراء" : "purchase invoices"}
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
                  ? "حركة المبيعات خلال السنة الحالية"
                  : "Monthly sales performance this year"}
              </p>
            </div>
            <span className="live-indicator">
              ● {new Date().getFullYear()}
            </span>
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
                        height: `${(item.value / maxSales) * 100}%`,
                      }}
                      title={money(item.value)}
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
              <p>
                {ar ? "أحدث العمليات في النظام" : "Latest business operations"}
              </p>
            </div>
            <span className="live-indicator">
              ● {ar ? "محدث" : "Updated"}
            </span>
          </div>

          {activity.length === 0 ? (
            <div className="dashboard-empty">
              {ar ? "لا توجد نشاطات حتى الآن." : "No activity yet."}
            </div>
          ) : (
            activity.map((item) => (
              <div className="activity-item" key={item.id}>
                <div className={`activity-icon ${item.color}`}>
                  {item.icon}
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
                  <th>{ar ? "الاسم" : "Name"}</th>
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
                          ? ar ? "بيع" : "Sale"
                          : item.type === "purchase"
                            ? ar ? "شراء" : "Purchase"
                            : ar ? "مصروف" : "Expense"}
                      </td>
                      <td>
                        <strong>{item.name}</strong>
                      </td>
                      <td>{formatDate(item.date)}</td>
                      <td className={
                        item.type === "sale"
                          ? "amount-positive"
                          : "amount-negative"
                      }>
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
              <p>
                {ar ? "توزيع المنتجات حسب التصنيف" : "Products by category"}
              </p>
            </div>

            <span className="alert-count">
              {lowStock.length} {ar ? "منخفض" : "Low"}
            </span>
          </div>

          {categories.length === 0 ? (
            <div className="dashboard-empty">
              {ar ? "لم تتم إضافة منتجات بعد." : "No products added yet."}
            </div>
          ) : (
            categories.map(([name, quantity], index) => (
              <div className="inventory-item" key={name}>
                <div className="inventory-info">
                  <strong>{name}</strong>
                  <span>
                    {quantity.toLocaleString()} {ar ? "وحدة" : "units"}
                  </span>
                </div>

                <span className={`stock-warning ${categoryColors[index]}`}>
                  {ar ? "متوفر" : "Available"}
                </span>
              </div>
            ))
          )}

          <div className="inventory-item">
            <div className="inventory-info">
              <strong>{ar ? "نتيجة النشاط" : "Business Result"}</strong>
              <span>{ar ? "المبيعات - المشتريات - المصروفات" : "Sales - Purchases - Expenses"}</span>
            </div>
            <strong className={netResult >= 0 ? "amount-positive" : "amount-negative"}>
              {money(netResult)}
            </strong>
          </div>

          <p className="inventory-note">
            {ar
              ? "النتيجة تقديرية وفق البيانات المسجلة في النظام."
              : "Estimated result based on recorded system data."}
          </p>
        </section>
      </div>

      <footer className="dashboard-footer">
        © {new Date().getFullYear()} NEXORA. {ar ? "جميع الحقوق محفوظة." : "All rights reserved."}
      </footer>
    </div>
  );
}
