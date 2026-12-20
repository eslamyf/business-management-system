import AppIcon from "../components/AppIcon";
import { useCallback, useMemo, useState } from "react";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
import { formatLocalizedMoney } from "../utils/formatters";

export default function Accounting() {
  const { language } = useLanguage();
  const ar = language === "ar";

  const { sales, purchases, expenses } = useData();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const {
    totalSales,
    paidSales,
    pendingSales,
    totalPurchases,
    paidPurchases,
    pendingPurchases,
    totalExpenses,
    preliminaryProfit,
  } = useMemo(() => {
    let salesSum = 0;
    let paidSalesSum = 0;
    let pendingSalesSum = 0;

    for (const item of sales) {
      const amount = Number(item.amount || 0);
      salesSum += amount;
      if (item.status === "Paid") paidSalesSum += amount;
      else if (item.status === "Pending") pendingSalesSum += amount;
    }

    let purchasesSum = 0;
    let paidPurchasesSum = 0;
    let pendingPurchasesSum = 0;

    for (const item of purchases) {
      const amount = Number(item.amount || 0);
      purchasesSum += amount;
      if (item.status === "Paid") paidPurchasesSum += amount;
      else if (item.status === "Pending") pendingPurchasesSum += amount;
    }

    let expensesSum = 0;
    for (const item of expenses) {
      expensesSum += Number(item.amount || 0);
    }

    return {
      totalSales: salesSum,
      paidSales: paidSalesSum,
      pendingSales: pendingSalesSum,
      totalPurchases: purchasesSum,
      paidPurchases: paidPurchasesSum,
      pendingPurchases: pendingPurchasesSum,
      totalExpenses: expensesSum,
      preliminaryProfit: salesSum - purchasesSum - expensesSum,
    };
  }, [sales, purchases, expenses]);

  const transactions = useMemo(() => {
    const salesRows = sales.map((item) => ({
      id: `SALE-${item.id}`,
      name: item.customer || (ar ? "عميل" : "Customer"),
      description: item.productName || item.description || "",
      date: item.date,
      amount: Number(item.amount || 0),
      type: "sale",
      status: item.status || "Completed",
    }));

    const purchaseRows = purchases.map((item) => ({
      id: `PUR-${item.id}`,
      name: item.supplier || (ar ? "مورد" : "Supplier"),
      description: item.productName || item.description || "",
      date: item.date,
      amount: Number(item.amount || 0),
      type: "purchase",
      status: item.status || "Pending",
    }));

    const expenseRows = expenses.map((item) => ({
      id: `EXP-${item.id}`,
      name: item.title || (ar ? "مصروف" : "Expense"),
      description: item.notes || item.category || "",
      date: item.date,
      amount: Number(item.amount || 0),
      type: "expense",
      status: item.paymentMethod || "",
    }));

    return [...salesRows, ...purchaseRows, ...expenseRows].sort(
      (a, b) => String(b.date || "").localeCompare(String(a.date || ""))
    );
  }, [sales, purchases, expenses, ar]);

  const filteredTransactions = useMemo(() => {
    const query = search.trim().toLowerCase();

    return transactions.filter((item) => {
      const matchesSearch =
        !query ||
        `${item.id} ${item.name} ${item.description}`
          .toLowerCase()
          .includes(query);

      return matchesSearch && (filter === "all" || item.type === filter);
    });
  }, [transactions, search, filter]);

  const formatMoney = useCallback(
    (value) => formatLocalizedMoney(value, ar),
    [ar]
  );

  const paymentLabel = useCallback(
    (method) => {
      if (!method) return ar ? "غير محدد" : "Not specified";

      const labels = {
        Cash: ar ? "نقدي" : "Cash",
        Card: ar ? "بطاقة" : "Card",
        "Bank Transfer": ar ? "تحويل بنكي" : "Bank Transfer",
      };

      return labels[method] || method;
    },
    [ar]
  );

  const statCards = useMemo(
    () => [
      {
        icon: "fa-solid fa-arrow-trend-up",
        tone: "blue",
        label: ar ? "إجمالي المبيعات" : "Total Sales",
        value: totalSales,
        note: ar ? `${sales.length} عملية بيع` : `${sales.length} sales`,
      },
      {
        icon: "fa-solid fa-circle-check",
        tone: "green",
        label: ar ? "المبيعات المحصلة" : "Collected Sales",
        value: paidSales,
        note: ar ? "مبالغ تم تحصيلها" : "Payments collected",
      },
      {
        icon: "fa-solid fa-clock",
        tone: "purple",
        label: ar ? "مستحقات العملاء" : "Customer Receivables",
        value: pendingSales,
        note: ar ? "مبيعات لم يتم تحصيلها" : "Sales not collected",
      },
      {
        icon: "fa-solid fa-cart-shopping",
        tone: "orange",
        label: ar ? "إجمالي المشتريات" : "Total Purchases",
        value: totalPurchases,
        note: ar ? `${purchases.length} فاتورة شراء` : `${purchases.length} purchases`,
      },
      {
        icon: "fa-solid fa-circle-check",
        tone: "green",
        label: ar ? "المشتريات المدفوعة" : "Paid Purchases",
        value: paidPurchases,
        note: ar ? "تم سدادها للموردين" : "Paid to suppliers",
      },
      {
        icon: "fa-solid fa-hourglass-half",
        tone: "purple",
        label: ar ? "مشتريات معلقة" : "Pending Purchases",
        value: pendingPurchases,
        note: ar ? "مبالغ لم يتم سدادها" : "Awaiting payment",
      },
      {
        icon: "fa-solid fa-wallet",
        tone: "orange",
        label: ar ? "إجمالي المصروفات" : "Total Expenses",
        value: totalExpenses,
        note: ar ? `${expenses.length} مصروف مسجل` : `${expenses.length} expenses`,
      },
    ],
    [
      ar,
      totalSales,
      sales.length,
      paidSales,
      pendingSales,
      totalPurchases,
      purchases.length,
      paidPurchases,
      pendingPurchases,
      totalExpenses,
      expenses.length,
    ]
  );

  return (
    <div className="accounting-page">
      <div className="accounting-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "الإدارة المالية" : "FINANCIAL MANAGEMENT"}
          </span>

          <h1 className="accounting-title">
            {ar ? "الحسابات" : "Accounting"}
          </h1>

          <p>
            {ar
              ? "تابع المبيعات والمشتريات والمصروفات من مكان واحد."
              : "Track sales, purchases and expenses in one place."}
          </p>
        </div>
      </div>

      <div className="accounting-stats">
        {statCards.map((card) => (
          <div className="stat-card accounting-stat-card" key={card.label}>
            <div className={`accounting-stat-icon ${card.tone}`}>
              <AppIcon name={card.icon} size={15} />
            </div>

            <div>
              <span>{card.label}</span>
              <h2>{formatMoney(card.value)}</h2>
              <small>{card.note}</small>
            </div>
          </div>
        ))}
      </div>

      <div className="panel accounting-overview-panel">
        <div className="accounting-overview-heading">
          <div>
            <h3>
              {ar ? "النتيجة المالية التقديرية" : "Estimated Financial Result"}
            </h3>

            <p>
              {ar
                ? "المبيعات ناقص المشتريات والمصروفات المسجلة."
                : "Sales minus recorded purchases and expenses."}
            </p>
          </div>

          <strong>{formatMoney(preliminaryProfit)}</strong>
        </div>

        <div className="accounting-progress-track">
          <div
            className="accounting-progress-fill"
            style={{
              width: `${
                totalSales > 0
                  ? Math.min(
                      ((totalPurchases + totalExpenses) / totalSales) * 100,
                      100
                    )
                  : 0
              }%`,
            }}
          />
        </div>

        <div className="accounting-progress-labels">
          <span>
            {ar ? "المبيعات" : "Sales"}: {formatMoney(totalSales)}
          </span>

          <span>
            {ar ? "المشتريات" : "Purchases"}: {formatMoney(totalPurchases)}
          </span>

          <span>
            {ar ? "المصروفات" : "Expenses"}: {formatMoney(totalExpenses)}
          </span>
        </div>

        <small style={{ display: "block", marginTop: "14px", color: "#8490a5" }}>
          {ar
            ? "هذه نتيجة تقديرية وليست صافي الربح المحاسبي؛ لأن المشتريات قد تشمل مخزونًا لم يُبع بعد، ولا تشمل الضرائب أو التسويات والتكاليف الأخرى."
            : "This is an estimate, not net accounting profit. Purchases may include unsold inventory, and taxes and other adjustments are not included."}
        </small>
      </div>

      <div className="panel accounting-table-panel">
        <div className="accounting-table-header">
          <div>
            <h3>
              {ar ? "سجل العمليات المالية" : "Financial Transactions"}
            </h3>

            <p>
              {ar
                ? `لديك ${transactions.length} عملية مسجلة`
                : `You have ${transactions.length} registered transactions`}
            </p>
          </div>

          <div className="accounting-table-tools">
            <div className="accounting-search">
              <AppIcon name="fa-solid fa-magnifying-glass" size={15} />

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  ar ? "ابحث عن عملية أو اسم..." : "Search transaction or name..."
                }
              />
            </div>

            <select
              className="accounting-filter"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label={ar ? "تصفية العمليات" : "Filter transactions"}
            >
              <option value="all">
                {ar ? "كل العمليات" : "All Transactions"}
              </option>
              <option value="sale">{ar ? "المبيعات" : "Sales"}</option>
              <option value="purchase">{ar ? "المشتريات" : "Purchases"}</option>
              <option value="expense">{ar ? "المصروفات" : "Expenses"}</option>
            </select>
          </div>
        </div>

        <div className="transactions-table-wrap">
          <table className="transactions-table accounting-table">
            <thead>
              <tr>
                <th>{ar ? "رقم العملية" : "Transaction ID"}</th>
                <th>{ar ? "الاسم" : "Name"}</th>
                <th>{ar ? "البيان" : "Description"}</th>
                <th>{ar ? "النوع" : "Type"}</th>
                <th>{ar ? "التاريخ" : "Date"}</th>
                <th>{ar ? "المبلغ" : "Amount"}</th>
                <th>{ar ? "الحالة" : "Status"}</th>
              </tr>
            </thead>

            <tbody>
              {filteredTransactions.length > 0 ? (
                filteredTransactions.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong className="accounting-invoice-id">
                        {item.id}
                      </strong>
                    </td>

                    <td>
                      <strong className="accounting-client-name">
                        {item.name}
                      </strong>
                    </td>

                    <td>{item.description}</td>

                    <td>
                      <span
                        className={`status-badge ${
                          item.type === "sale" ? "completed" : "pending"
                        }`}
                      >
                        {item.type === "sale"
                          ? ar ? "بيع" : "Sale"
                          : item.type === "purchase"
                            ? ar ? "شراء" : "Purchase"
                            : ar ? "مصروف" : "Expense"}
                      </span>
                    </td>

                    <td>{item.date}</td>

                    <td className="accounting-amount">
                      {item.type === "expense" ? "− " : ""}
                      {formatMoney(item.amount)}
                    </td>

                    <td>
                      {item.type === "sale"
                        ? ar ? "مكتملة" : "Completed"
                        : item.type === "purchase"
                          ? item.status === "Paid"
                            ? ar ? "مدفوعة" : "Paid"
                            : ar ? "معلقة" : "Pending"
                          : paymentLabel(item.status)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="accounting-empty">
                    <span><AppIcon name="fa-solid fa-file-invoice-dollar" size={15} /></span>

                    <strong>
                      {ar ? "لا توجد عمليات مطابقة" : "No matching transactions"}
                    </strong>

                    <small>
                      {ar
                        ? "سجّل عملية بيع أو شراء أو مصروفًا وستظهر هنا تلقائيًا."
                        : "Register a sale, purchase or expense and it will appear here automatically."}
                    </small>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="accounting-table-footer">
          {ar
            ? `عرض ${filteredTransactions.length} من ${transactions.length} عملية`
            : `Showing ${filteredTransactions.length} of ${transactions.length} transactions`}
        </div>
      </div>
    </div>
  );
}
