
import { useMemo, useState } from "react";
import { useLanguage } from "../LanguageContext";
import { useData } from "../DataContext.jsx";
import "./Expenses.css";

export default function Expenses() {
  const { language } = useLanguage();
  const ar = language === "ar";
  const { expenses, setExpenses } = useData();

  const categories = [
    { value: "rent", ar: "إيجار", en: "Rent" },
    { value: "salaries", ar: "رواتب", en: "Salaries" },
    { value: "utilities", ar: "مرافق وفواتير", en: "Utilities" },
    { value: "transport", ar: "نقل ومواصلات", en: "Transport" },
    { value: "marketing", ar: "تسويق", en: "Marketing" },
    { value: "maintenance", ar: "صيانة", en: "Maintenance" },
    { value: "other", ar: "أخرى", en: "Other" },
  ];

  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    title: "",
    category: "other",
    amount: "",
    date: new Date().toLocaleDateString("en-CA"),
    paymentMethod: "Cash",
    notes: "",
  });

  const total = expenses.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  const currentMonth = new Date().toISOString().slice(0, 7);

  const monthlyTotal = expenses
    .filter((item) => String(item.date || "").startsWith(currentMonth))
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const filtered = useMemo(
    () =>
      expenses.filter((item) =>
        `${item.title || ""} ${item.notes || ""} ${item.category || ""} ${item.id}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [expenses, search]
  );

  const money = (value) =>
    `${Number(value || 0).toLocaleString("en-US", {
      maximumFractionDigits: 2,
    })} ${ar ? "ج.م" : "EGP"}`;

  const categoryLabel = (value) => {
    const found = categories.find((item) => item.value === value);
    return found ? (ar ? found.ar : found.en) : value;
  };

  function resetForm() {
    setForm({
      title: "",
      category: "other",
      amount: "",
      date: new Date().toLocaleDateString("en-CA"),
      paymentMethod: "Cash",
      notes: "",
    });
  }

  function handleSubmit(event) {
    event.preventDefault();

    const amount = Number(form.amount);

    if (
      !form.title.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !form.date
    ) {
      return;
    }

    const newExpense = {
      id: Date.now(),
      title: form.title.trim(),
      category: form.category,
      amount,
      date: form.date,
      paymentMethod: form.paymentMethod,
      notes: form.notes.trim(),
    };

    setExpenses((current) => [newExpense, ...current]);
    resetForm();
    setShowModal(false);
  }

  return (
    <div className="expenses-page">
      <header className="expenses-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "الإدارة المالية" : "FINANCIAL MANAGEMENT"}
          </span>
          <h1>{ar ? "المصروفات" : "Expenses"}</h1>
          <p>
            {ar
              ? "سجّل مصروفات النشاط وتابع إجمالي الإنفاق."
              : "Record business expenses and track your spending."}
          </p>
        </div>

        <button
          type="button"
          className="primary-btn expenses-add-btn"
          onClick={() => setShowModal(true)}
        >
          <span>+</span> {ar ? "إضافة مصروف" : "Add Expense"}
        </button>
      </header>

      <section className="expenses-stats">
        <article className="stat-card expenses-stat">
          <div className="expenses-stat-icon purple">↘</div>
          <div>
            <span>{ar ? "إجمالي المصروفات" : "Total Expenses"}</span>
            <h2>{money(total)}</h2>
            <small>
              {ar
                ? `${expenses.length} مصروف مسجل`
                : `${expenses.length} recorded expenses`}
            </small>
          </div>
        </article>

        <article className="stat-card expenses-stat">
          <div className="expenses-stat-icon blue">▦</div>
          <div>
            <span>{ar ? "مصروفات الشهر الحالي" : "This Month"}</span>
            <h2>{money(monthlyTotal)}</h2>
            <small>
              {ar ? "إجمالي إنفاق الشهر" : "Current month's spending"}
            </small>
          </div>
        </article>
      </section>

      <section className="panel expenses-panel">
        <div className="expenses-table-head">
          <div>
            <h3>{ar ? "سجل المصروفات" : "Expense Register"}</h3>
            <p>
              {ar
                ? `لديك ${expenses.length} مصروف مسجل`
                : `${expenses.length} expenses recorded`}
            </p>
          </div>

          <div className="expenses-search">
            <span>⌕</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ar ? "ابحث عن مصروف..." : "Search expenses..."}
            />
          </div>
        </div>

        <div className="transactions-table-wrap">
          <table className="transactions-table expenses-table">
            <thead>
              <tr>
                <th>{ar ? "اسم المصروف" : "Expense"}</th>
                <th>{ar ? "التصنيف" : "Category"}</th>
                <th>{ar ? "التاريخ" : "Date"}</th>
                <th>{ar ? "طريقة الدفع" : "Payment Method"}</th>
                <th>{ar ? "المبلغ" : "Amount"}</th>
              </tr>
            </thead>

            <tbody>
              {filtered.length > 0 ? (
                filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.title}</strong>
                      {item.notes && (
                        <small className="expenses-notes">{item.notes}</small>
                      )}
                    </td>
                    <td>{categoryLabel(item.category)}</td>
                    <td>{item.date}</td>
                    <td>
                      {item.paymentMethod === "Cash"
                        ? ar ? "نقدي" : "Cash"
                        : item.paymentMethod === "Card"
                          ? ar ? "بطاقة" : "Card"
                          : ar ? "تحويل بنكي" : "Bank Transfer"}
                    </td>
                    <td className="expenses-amount">{money(item.amount)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="expenses-empty">
                    <strong>
                      {ar
                        ? search
                          ? "لا توجد نتائج مطابقة"
                          : "لا توجد مصروفات حتى الآن"
                        : search
                          ? "No matching expenses"
                          : "No expenses yet"}
                    </strong>
                    <small>
                      {ar
                        ? "اضغط على إضافة مصروف لتسجيل أول مصروف."
                        : "Select Add Expense to record your first expense."}
                    </small>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="expenses-footer">
          {ar
            ? `عرض ${filtered.length} من ${expenses.length} مصروف`
            : `Showing ${filtered.length} of ${expenses.length} expenses`}
        </div>
      </section>

      {showModal && (
        <div
          className="expenses-modal-overlay"
          onClick={() => {
            resetForm();
            setShowModal(false);
          }}
        >
          <div
            className="expenses-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="expenses-modal-head">
              <div>
                <h2>{ar ? "إضافة مصروف جديد" : "Add New Expense"}</h2>
                <p>
                  {ar
                    ? "أدخل بيانات المصروف ثم اضغط حفظ."
                    : "Enter expense details and save."}
                </p>
              </div>

              <button
                type="button"
                className="expenses-close"
                onClick={() => {
                  resetForm();
                  setShowModal(false);
                }}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>
                {ar ? "اسم المصروف" : "Expense Name"}
                <input
                  autoFocus
                  required
                  maxLength="100"
                  value={form.title}
                  onChange={(e) =>
                    setForm({ ...form, title: e.target.value })
                  }
                  placeholder={ar ? "مثال: إيجار المحل" : "e.g. Shop rent"}
                />
              </label>

              <div className="expenses-form-grid">
                <label>
                  {ar ? "التصنيف" : "Category"}
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value })
                    }
                  >
                    {categories.map((item) => (
                      <option key={item.value} value={item.value}>
                        {ar ? item.ar : item.en}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  {ar ? "المبلغ" : "Amount"}
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={form.amount}
                    onChange={(e) =>
                      setForm({ ...form, amount: e.target.value })
                    }
                    placeholder="0.00"
                  />
                </label>

                <label>
                  {ar ? "التاريخ" : "Date"}
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) =>
                      setForm({ ...form, date: e.target.value })
                    }
                  />
                </label>

                <label>
                  {ar ? "طريقة الدفع" : "Payment Method"}
                  <select
                    value={form.paymentMethod}
                    onChange={(e) =>
                      setForm({ ...form, paymentMethod: e.target.value })
                    }
                  >
                    <option value="Cash">{ar ? "نقدي" : "Cash"}</option>
                    <option value="Card">{ar ? "بطاقة" : "Card"}</option>
                    <option value="Bank Transfer">
                      {ar ? "تحويل بنكي" : "Bank Transfer"}
                    </option>
                  </select>
                </label>
              </div>

              <label>
                {ar ? "ملاحظات (اختياري)" : "Notes (optional)"}
                <textarea
                  rows="3"
                  value={form.notes}
                  onChange={(e) =>
                    setForm({ ...form, notes: e.target.value })
                  }
                />
              </label>

              <div className="expenses-modal-actions">
                <button
                  type="button"
                  className="expenses-cancel"
                  onClick={() => {
                    resetForm();
                    setShowModal(false);
                  }}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>

                <button type="submit" className="primary-btn">
                  {ar ? "حفظ المصروف" : "Save Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
