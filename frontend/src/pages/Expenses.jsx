import AppIcon from "../components/AppIcon";
import { useCallback, useMemo, useState } from "react";
import Pagination from "../components/Pagination";
import PrintPreviewModal from "../components/PrintPreviewModal";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { useEscapeKey } from "../hooks/useEscapeKey";
import { formatLocalizedMoney, getTodayDate } from "../utils/formatters";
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
  const [methodFilter, setMethodFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(createInitialForm);
  const [previewDoc, setPreviewDoc] = useState(null);

  const money = useCallback((value) => formatLocalizedMoney(value, ar), [ar]);

  const categoryLabel = useCallback(
    (value) => {
      const found = EXPENSE_CATEGORIES.find((item) => item.value === value);
      return found ? (ar ? found.ar : found.en) : value;
    },
    [ar]
  );

  const methodLabel = useCallback(
    (method) => {
      if (method === "Cash") return ar ? "كاش (نقدي)" : "Cash";
      if (method === "Card") return ar ? "كارت / فيزا" : "Card";
      return ar ? "تحويل بنكي" : "Bank Transfer";
    },
    [ar]
  );

  const breakdown = useMemo(() => {
    const stats = {
      cash: { count: 0, sum: 0 },
      card: { count: 0, sum: 0 },
      bank: { count: 0, sum: 0 },
      total: { count: expenses.length, sum: 0 },
    };

    for (const item of expenses) {
      const amount = Number(item.amount || 0);
      stats.total.sum += amount;
      if (item.paymentMethod === "Cash") {
        stats.cash.count += 1;
        stats.cash.sum += amount;
      } else if (item.paymentMethod === "Card") {
        stats.card.count += 1;
        stats.card.sum += amount;
      } else {
        stats.bank.count += 1;
        stats.bank.sum += amount;
      }
    }

    return stats;
  }, [expenses]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();

    return expenses.filter((item) => {
      const matchesMethod =
        methodFilter === "ALL" || item.paymentMethod === methodFilter;

      const d = item.date || "";
      const matchesFrom = !dateFrom || d >= dateFrom;
      const matchesTo = !dateTo || d <= dateTo;

      const matchesSearch =
        !query ||
        `${item.title || ""} ${item.notes || ""} ${item.category || ""} ${item.id}`
          .toLowerCase()
          .includes(query);

      return matchesMethod && matchesFrom && matchesTo && matchesSearch;
    });
  }, [expenses, search, methodFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  const resetFilters = () => {
    setSearch("");
    setMethodFilter("ALL");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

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

  function openPreview(item) {
    const docNum = String(item.id).slice(-8).toUpperCase();
    const amount = Number(item.amount || 0);
    const creditAccount =
      item.paymentMethod === "Cash"
        ? ar ? "الخزنة الرئيسية (كاش)" : "Main Cash Treasury"
        : item.paymentMethod === "Card"
          ? ar ? "حساب الماكينة / الكارت" : "POS / Card Settlement"
          : ar ? "حساب البنك" : "Bank Account";

    setPreviewDoc({
      kind: "voucher",
      titleAr: "إذن صرف",
      titleEn: "Payment Voucher",
      number: docNum,
      date: item.date || getTodayDate(),
      statusLabel: methodLabel(item.paymentMethod),
      partyLabelAr: "البند / المستفيد",
      partyLabelEn: "Expense / Payee",
      partyName: item.title || "—",
      partyMeta: `${ar ? "القسم:" : "Category:"} ${categoryLabel(item.category)}`,
      columns: [
        { key: "line", labelAr: "السطر", labelEn: "#" },
        { key: "code", labelAr: "رقم الحساب", labelEn: "Account No." },
        { key: "account", labelAr: "اسم الحساب", labelEn: "Account Name" },
        { key: "desc", labelAr: "البيان", labelEn: "Description" },
        { key: "debit", labelAr: "مدين", labelEn: "Debit" },
        { key: "credit", labelAr: "دائن", labelEn: "Credit" },
      ],
      rows: [
        {
          line: 1,
          code: "510101",
          account: `${ar ? "مصروفات" : "Expense"} - ${categoryLabel(item.category)}`,
          desc: item.notes || item.title,
          debit: amount.toFixed(2),
          credit: "0.00",
        },
        {
          line: 2,
          code: item.paymentMethod === "Cash" ? "110101" : "110201",
          account: creditAccount,
          desc: item.notes || item.title,
          debit: "0.00",
          credit: amount.toFixed(2),
        },
      ],
      totalAmount: amount,
      notes: item.notes || "",
    });
  }

  async function handleExportList() {
    try {
      const XLSX = await import("xlsx");
      const rows = filtered.map((item) => ({
        [ar ? "رقم السند" : "Voucher No."]: String(item.id).slice(-8).toUpperCase(),
        [ar ? "البيان" : "Title"]: item.title,
        [ar ? "التصنيف" : "Category"]: categoryLabel(item.category),
        [ar ? "التاريخ" : "Date"]: item.date,
        [ar ? "طريقة الدفع" : "Payment Method"]: methodLabel(item.paymentMethod),
        [ar ? "المبلغ" : "Amount"]: Number(item.amount || 0),
        [ar ? "ملاحظات" : "Notes"]: item.notes || "",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Vouchers");
      XLSX.writeFile(wb, `Mizan-Vouchers-${getTodayDate()}.xlsx`);
      showToast(ar ? "تم تصدير المصروفات بنجاح" : "Vouchers exported to Excel", "success");
    } catch {
      showToast(ar ? "مش قادرين نصدر الملف دلوقتي" : "Failed to export Excel", "error");
    }
  }

  async function handleDelete(item) {
    const confirmed = await confirm({
      title: ar ? "مسح المصروف" : "Delete Expense Voucher",
      message: ar
        ? `متأكد إنك عايز تمسح المصروف "${item.title}"؟`
        : `Are you sure you want to delete "${item.title}"?`,
      confirmText: ar ? "امسح" : "Delete",
      cancelText: ar ? "إلغاء" : "Cancel",
      tone: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteExpense(item.id);
      showToast(ar ? "تم مسح المصروف بنجاح" : "Expense deleted", "success");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "معرفناش نمسح المصروف.", "Failed to delete expense."), "error");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const amount = Number(form.amount);
    if (!form.title.trim() || !Number.isFinite(amount) || amount <= 0 || !form.date) {
      showToast(ar ? "اتأكد من بيانات المصروف اللي دخلتها." : "Please enter valid expense details.", "error");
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
        showToast(ar ? "تم تعديل المصروف بنجاح" : "Expense updated", "success");
      } else {
        await createExpense(payload);
        showToast(ar ? "تم تسجيل المصروف بنجاح" : "Expense recorded", "success");
      }

      closeModal();
    } catch (err) {
      showToast(getLocalizedError(err, ar, "معرفناش نحفظ المصروف.", "Failed to save expense."), "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="expenses-page">
      <header className="erp-module-header">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "الخزنة والمصروفات" : "TREASURY & VOUCHERS"}
          </span>
          <h1>{ar ? "المصروفات وأذون الصرف" : "Expense Vouchers"}</h1>
          <p>
            {ar
              ? "سجّل مصروفات الشغل الكاش والبنكي واطبع إذن الصرف في أي وقت."
              : "Record cash & bank payment vouchers and print official accounting slips."}
          </p>
        </div>

        <button
          type="button"
          className="erp-btn-primary"
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
        >
          <AppIcon name="fa-solid fa-plus" size={15} />
          <span>{ar ? "إضافة مصروف / إذن صرف" : "New Voucher"}</span>
        </button>
      </header>

      {/* 4-Column Payment Breakdown Strip */}
      <section className="erp-summary-strip">
        <div className="erp-summary-box">
          <span className="erp-summary-title">{ar ? "كاش (نقدي)" : "Cash"}</span>
          <strong className="erp-summary-count">{breakdown.cash.count}</strong>
          <span className="erp-summary-sub">{ar ? "بإجمالي" : "Total Value"}</span>
          <strong className="erp-summary-value">{money(breakdown.cash.sum)}</strong>
        </div>

        <div className="erp-summary-box amber">
          <span className="erp-summary-title">{ar ? "كارت / فيزا" : "Card / POS"}</span>
          <strong className="erp-summary-count">{breakdown.card.count}</strong>
          <span className="erp-summary-sub">{ar ? "بإجمالي" : "Total Value"}</span>
          <strong className="erp-summary-value">{money(breakdown.card.sum)}</strong>
        </div>

        <div className="erp-summary-box slate">
          <span className="erp-summary-title">{ar ? "تحويل بنكي" : "Bank Transfer"}</span>
          <strong className="erp-summary-count">{breakdown.bank.count}</strong>
          <span className="erp-summary-sub">{ar ? "بإجمالي" : "Total Value"}</span>
          <strong className="erp-summary-value">{money(breakdown.bank.sum)}</strong>
        </div>

        <div className="erp-summary-box red">
          <span className="erp-summary-title">{ar ? "إجمالي المصروفات" : "Total Vouchers"}</span>
          <strong className="erp-summary-count">{breakdown.total.count}</strong>
          <span className="erp-summary-sub">{ar ? "بإجمالي" : "Total Value"}</span>
          <strong className="erp-summary-value">{money(breakdown.total.sum)}</strong>
        </div>
      </section>

      {/* Enterprise Filter Bar */}
      <section className="erp-filter-card">
        <div className="erp-filter-field">
          <label htmlFor="exp-search">{ar ? "بحث" : "Search"}</label>
          <input
            id="exp-search"
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={ar ? "دوّر برقم الإذن، البيان، أو القسم..." : "Voucher #, title, category..."}
          />
        </div>

        <div className="erp-filter-field">
          <label htmlFor="exp-method">{ar ? "طريقة الدفع" : "Payment Method"}</label>
          <select
            id="exp-method"
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">{ar ? "الكل" : "All Methods"}</option>
            <option value="Cash">{ar ? "كاش (نقدي)" : "Cash"}</option>
            <option value="Card">{ar ? "كارت / فيزا" : "Card"}</option>
            <option value="Bank Transfer">{ar ? "تحويل بنكي" : "Bank Transfer"}</option>
          </select>
        </div>

        <div className="erp-filter-field">
          <label htmlFor="exp-from">{ar ? "من تاريخ" : "From Date"}</label>
          <input
            id="exp-from"
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="erp-filter-field">
          <label htmlFor="exp-to">{ar ? "إلى تاريخ" : "To Date"}</label>
          <input
            id="exp-to"
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <button type="button" className="erp-btn-secondary" onClick={resetFilters}>
          <AppIcon name="fa-solid fa-rotate-left" size={15} />
          <span>{ar ? "إعادة ضبط" : "Reset"}</span>
        </button>
      </section>

      {/* Data Table Card */}
      <section className="erp-table-card">
        <div className="erp-table-toolbar">
          <div className="erp-toolbar-group">
            <button type="button" className="erp-btn-export" onClick={handleExportList}>
              <AppIcon name="fa-solid fa-file-excel" size={15} />
              <span>{ar ? "تصدير" : "Export"}</span>
            </button>
            <span className="erp-count-chip">
              {filtered.length} {ar ? "سجل" : "Records"}
            </span>
          </div>

          <div className="erp-toolbar-group">
            <button
              type="button"
              className="erp-btn-primary"
              onClick={() => {
                resetForm();
                setShowModal(true);
              }}
            >
              <AppIcon name="fa-solid fa-plus" size={15} />
              <span>{ar ? "إضافة" : "Add"}</span>
            </button>
          </div>
        </div>

        <div className="transactions-table-wrap">
          <table className="transactions-table expenses-table">
            <thead>
              <tr>
                <th>{ar ? "رقم الإذن" : "Voucher #"}</th>
                <th>{ar ? "البيان" : "Description"}</th>
                <th>{ar ? "التصنيف" : "Category"}</th>
                <th>{ar ? "التاريخ" : "Date"}</th>
                <th>{ar ? "طريقة الدفع" : "Method"}</th>
                <th>{ar ? "المبلغ" : "Amount"}</th>
                <th>{ar ? "الإجراءات" : "Actions"}</th>
              </tr>
            </thead>

            <tbody>
              {paginated.length > 0 ? (
                paginated.map((item, idx) => (
                  <tr key={item.id || item._id || `exp-${idx}`}>
                    <td>
                      <strong>#{String(item.id).slice(-6).toUpperCase()}</strong>
                    </td>
                    <td>
                      <strong>{item.title}</strong>
                      {item.notes && (
                        <small className="expenses-notes">{item.notes}</small>
                      )}
                    </td>
                    <td>{categoryLabel(item.category)}</td>
                    <td>{item.date}</td>
                    <td>
                      <span className="status-badge status-paid">
                        {methodLabel(item.paymentMethod)}
                      </span>
                    </td>
                    <td className="expenses-amount">{money(item.amount)}</td>
                    <td>
                      <div className="table-actions-row">
                        <button
                          type="button"
                          className="table-action-btn print"
                          onClick={() => openPreview(item)}
                          title={ar ? "معاينة وطباعة" : "Preview & Print"}
                        >
                          <AppIcon name="fa-solid fa-print" size={15} />
                          <span>{ar ? "طباعة" : "Print"}</span>
                        </button>

                        <button
                          type="button"
                          className="table-action-btn"
                          onClick={() => openEditModal(item)}
                        >
                          <AppIcon name="fa-solid fa-pen-to-square" size={15} />
                          <span>{ar ? "تعديل" : "Edit"}</span>
                        </button>

                        {canDelete && (
                          <button
                            type="button"
                            className="table-action-btn danger"
                            onClick={() => handleDelete(item)}
                            aria-label={ar ? "حذف" : "Delete"}
                          >
                            <AppIcon name="fa-solid fa-trash" size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="expenses-empty">
                    <strong>
                      {ar ? "مفيش مصروفات مطابقة للبحث" : "No matching records found"}
                    </strong>
                    <small>
                      {ar
                        ? "دوس على إضافة عشان تسجل مصروف جديد."
                        : "Click Add to record a new payment voucher."}
                    </small>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="expenses-footer table-footer-split" style={{ padding: "12px 16px" }}>
          <span>
            {ar
              ? `ظاهر ${paginated.length} من إجمالي ${filtered.length} مصروف`
              : `Showing ${paginated.length} of ${filtered.length} records`}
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
              ? ar ? "تعديل سند الصرف" : "Edit Voucher"
              : ar ? "إضافة سند صرف جديد" : "New Expense Voucher"
          }
        >
          <div className="expenses-modal" onClick={(event) => event.stopPropagation()}>
            <div className="expenses-modal-head">
              <div>
                <h2>
                  {editingExpense
                    ? ar ? "تعديل المصروف" : "Edit Voucher"
                    : ar ? "إضافة مصروف / إذن صرف" : "New Expense Voucher"}
                </h2>
                <p>
                  {ar
                    ? "اكتب بيانات المصروف وبعدين دوس حفظ."
                    : "Enter voucher details and save."}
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
                {ar ? "البيان / اسم المصروف" : "Description / Expense Name"}
                <input
                  autoFocus
                  required
                  maxLength={100}
                  value={form.title}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder={ar ? "مثال: سداد كهرباء الفرع" : "e.g. Branch electricity"}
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
                    <option value="Cash">{ar ? "كاش (نقدي)" : "Cash"}</option>
                    <option value="Card">{ar ? "كارت / فيزا" : "Card"}</option>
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
                      : ar ? "حفظ السند" : "Save Voucher"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PrintPreviewModal documentData={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
