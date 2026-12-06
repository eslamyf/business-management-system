import { useCallback, useMemo, useState } from "react";
import Pagination from "../components/Pagination";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { useEscapeKey } from "../hooks/useEscapeKey";
import {
  formatLocalizedMoney,
  getCurrentMonth,
  getTodayDate,
} from "../utils/formatters";
import "./Expenses.css";

const PAGE_SIZE = 10;

const EXPENSE_CATEGORIES = [
  { value: "rent", ar: "إيجار", en: "Rent" },
  { value: "salaries", ar: "رواتب", en: "Salaries" },
  { value: "utilities", ar: "مرافق وفواتير", en: "Utilities" },
  { value: "transport", ar: "نقل ومواصلات", en: "Transport" },
  { value: "marketing", ar: "تسويق", en: "Marketing" },
  { value: "maintenance", ar: "صيانة", en: "Maintenance" },
  { value: "other", ar: "أخرى", en: "Other" },
];

function createInitialForm() {
  return {
    title: "",
    category: "other",
    amount: "",
    date: getTodayDate(),
    paymentMethod: "Cash",
    notes: "",
  };
}

export default function Expenses() {
  const { language } = useLanguage();
  const { user } = useAuth();
  const { showToast, confirm } = useToast();
  const ar = language === "ar";
  const canDelete = user?.role === "admin" || user?.role === "manager";
  const { expenses, createExpense, updateExpense, deleteExpense } = useData();

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(createInitialForm);

  const currentMonth = useMemo(() => getCurrentMonth(), []);

  const { total, monthlyTotal } = useMemo(() => {
    let allTotal = 0;
    let monthSum = 0;

    for (const item of expenses) {
      const amount = Number(item.amount || 0);
      allTotal += amount;
      if (String(item.date || "").startsWith(currentMonth)) {
        monthSum += amount;
      }
    }

    return { total: allTotal, monthlyTotal: monthSum };
  }, [expenses, currentMonth]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return expenses;

    return expenses.filter((item) =>
      `${item.title || ""} ${item.notes || ""} ${item.category || ""} ${item.id}`
        .toLowerCase()
        .includes(query)
    );
  }, [expenses, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  const money = useCallback((value) => formatLocalizedMoney(value, ar), [ar]);

  const categoryLabel = useCallback(
    (value) => {
      const found = EXPENSE_CATEGORIES.find((item) => item.value === value);
      return found ? (ar ? found.ar : found.en) : value;
    },
    [ar]
  );

  const resetForm = useCallback(() => {
    setForm(createInitialForm());
    setEditingExpense(null);
  }, []);

  const closeModal = useCallback(() => {
    resetForm();
    setShowModal(false);
  }, [resetForm]);

  useEscapeKey(showModal, closeModal);

  function openEditModal(item) {
    setEditingExpense(item);
    setForm({
      title: item.title || "",
      category: item.category || "other",
      amount: String(item.amount || ""),
      date: item.date || getTodayDate(),
      paymentMethod: item.paymentMethod || "Cash",
      notes: item.notes || "",
    });
    setShowModal(true);
  }

  async function handleDelete(item) {
    const confirmed = await confirm({
      title: ar ? "حذف المصروف" : "Delete Expense",
      message: ar
        ? `هل أنت متأكد من حذف المصروف "${item.title}"؟`
        : `Are you sure you want to delete "${item.title}"?`,
      confirmText: ar ? "حذف المصروف" : "Delete",
      cancelText: ar ? "إلغاء" : "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteExpense(item.id);
      showToast(ar ? "تم حذف المصروف بنجاح" : "Expense deleted", "success");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حذف المصروف.", "Failed to delete expense."), "error");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const amount = Number(form.amount);
    if (!form.title.trim() || !Number.isFinite(amount) || amount <= 0 || !form.date) {
      showToast(ar ? "أدخل بيانات المصروف بشكل صحيح." : "Please enter valid expense details.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category,
        amount,
        date: form.date,
        paymentMethod: form.paymentMethod,
        notes: form.notes.trim(),
      };

      if (editingExpense) {
        await updateExpense(editingExpense.id, payload);
        showToast(ar ? "تم تحديث المصروف بنجاح" : "Expense updated", "success");
      } else {
        await createExpense(payload);
        showToast(ar ? "تم تسجيل المصروف بنجاح" : "Expense recorded", "success");
      }

      closeModal();
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حفظ المصروف.", "Failed to save expense."), "error");
    } finally {
      setSubmitting(false);
    }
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
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
        >
          <i className="fa-solid fa-plus" aria-hidden="true" />
          {ar ? "إضافة مصروف" : "Add Expense"}
        </button>
      </header>

      <section className="expenses-stats">
        <article className="stat-card expenses-stat">
          <div className="expenses-stat-icon purple"><i className="fa-solid fa-wallet" aria-hidden="true" /></div>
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
          <div className="expenses-stat-icon blue"><i className="fa-solid fa-calendar-days" aria-hidden="true" /></div>
          <div>
            <span>{ar ? "مصروفات الشهر الحالي" : "This Month"}</span>
            <h2>{money(monthlyTotal)}</h2>
            <small>{ar ? "إجمالي إنفاق الشهر" : "Current month's spending"}</small>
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
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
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
                <th>{ar ? "الإجراءات" : "Actions"}</th>
              </tr>
            </thead>

            <tbody>
              {paginated.length > 0 ? (
                paginated.map((item) => (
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
                    <td>
                      <div className="table-actions-row">
                        <button
                          type="button"
                          className="table-action-btn"
                          onClick={() => openEditModal(item)}
                        >
                          <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
                          {ar ? "تعديل" : "Edit"}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            className="table-action-btn danger"
                            onClick={() => handleDelete(item)}
                            aria-label={ar ? "حذف" : "Delete"}
                          >
                            <i className="fa-solid fa-trash" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="expenses-empty">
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

        <div className="expenses-footer table-footer-split">
          <span>
            {ar
              ? `عرض ${paginated.length} من ${filtered.length} مصروف`
              : `Showing ${paginated.length} of ${filtered.length} expenses`}
          </span>
          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={setPage}
            isArabic={ar}
          />
        </div>
      </section>

      {showModal && (
        <div
          className="expenses-modal-overlay"
          onClick={closeModal}
          role="dialog"
          aria-modal="true"
          aria-label={
            editingExpense
              ? ar ? "تعديل المصروف" : "Edit Expense"
              : ar ? "إضافة مصروف جديد" : "Add New Expense"
          }
        >
          <div className="expenses-modal" onClick={(event) => event.stopPropagation()}>
            <div className="expenses-modal-head">
              <div>
                <h2>
                  {editingExpense
                    ? ar ? "تعديل المصروف" : "Edit Expense"
                    : ar ? "إضافة مصروف جديد" : "Add New Expense"}
                </h2>
                <p>
                  {ar
                    ? "أدخل بيانات المصروف ثم اضغط حفظ."
                    : "Enter expense details and save."}
                </p>
              </div>

              <button
                type="button"
                className="expenses-close"
                onClick={closeModal}
                aria-label={ar ? "إغلاق" : "Close"}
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
                  maxLength={100}
                  value={form.title}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, title: e.target.value }))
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
                      setForm((prev) => ({ ...prev, category: e.target.value }))
                    }
                  >
                    {EXPENSE_CATEGORIES.map((item) => (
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
                      setForm((prev) => ({ ...prev, amount: e.target.value }))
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
                      setForm((prev) => ({ ...prev, date: e.target.value }))
                    }
                  />
                </label>

                <label>
                  {ar ? "طريقة الدفع" : "Payment Method"}
                  <select
                    value={form.paymentMethod}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        paymentMethod: e.target.value,
                      }))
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
                  maxLength={500}
                  value={form.notes}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                />
              </label>

              <div className="expenses-modal-actions">
                <button
                  type="button"
                  className="expenses-cancel"
                  onClick={closeModal}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>

                <button type="submit" className="primary-btn" disabled={submitting}>
                  {submitting
                    ? ar ? "جاري الحفظ..." : "Saving..."
                    : editingExpense
                      ? ar ? "حفظ التعديلات" : "Save Changes"
                      : ar ? "حفظ المصروف" : "Save Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
