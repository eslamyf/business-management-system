import { useCallback, useEffect, useMemo, useState } from "react";
import PageSkeleton from "../components/PageSkeleton";
import AppIcon from "../components/AppIcon";
import ExportMenu from "../components/ExportMenu";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";

const ACCOUNT_TYPES = [
  { id: "ASSET", ar: "الأصول", en: "Assets", bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
  { id: "LIABILITY", ar: "الخصوم (الالتزامات)", en: "Liabilities", bg: "#fef3c7", color: "#b45309", border: "#fde68a" },
  { id: "EQUITY", ar: "حقوق الملكية", en: "Equity", bg: "#f3e8ff", color: "#7e22ce", border: "#e9d5ff" },
  { id: "REVENUE", ar: "الإيرادات", en: "Revenues", bg: "#ecfdf5", color: "#15803d", border: "#bbf7d0" },
  { id: "EXPENSE", ar: "المصروفات", en: "Expenses", bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" },
];

const TYPE_MAP = Object.fromEntries(ACCOUNT_TYPES.map((t) => [t.id, t]));

const INITIAL_FORM = {
  code: "",
  nameAr: "",
  nameEn: "",
  type: "ASSET",
  parentId: "",
  isPostable: true,
  currency: "EGP",
  notes: "",
  isActive: true,
};

export default function ChartOfAccounts() {
  const { language } = useLanguage();
  const ar = language === "ar";
  const toast = useToast();

  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  const loadAccounts = useCallback(async () => {
    try {
      const { data } = await api.get("/accounting/accounts?active=all");
      setAccounts(data || []);
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    } finally {
      setLoading(false);
    }
  }, [ar, toast]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const countsByType = useMemo(() => {
    const counts = { total: accounts.length, ASSET: 0, LIABILITY: 0, EQUITY: 0, REVENUE: 0, EXPENSE: 0 };
    for (const acc of accounts) {
      if (counts[acc.type] !== undefined) counts[acc.type] += 1;
    }
    return counts;
  }, [accounts]);

  const headerAccounts = useMemo(
    () => accounts.filter((a) => !a.isPostable && a.isActive !== false),
    [accounts]
  );

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (!showInactive && acc.isActive === false) return false;
      if (typeFilter && acc.type !== typeFilter) return false;
      if (!q) return true;
      return (
        String(acc.code || "").toLowerCase().includes(q) ||
        String(acc.nameAr || "").toLowerCase().includes(q) ||
        String(acc.nameEn || "").toLowerCase().includes(q)
      );
    });
  }, [accounts, search, showInactive, typeFilter]);

  const exportRows = useMemo(
    () =>
      filteredAccounts.map((a) => ({
        [ar ? "الكود" : "Code"]: a.code,
        [ar ? "اسم الحساب (عربي)" : "Name (AR)"]: a.nameAr,
        [ar ? "اسم الحساب (إنجليزي)" : "Name (EN)"]: a.nameEn || "",
        [ar ? "التصنيف" : "Type"]: ar ? TYPE_MAP[a.type]?.ar || a.type : TYPE_MAP[a.type]?.en || a.type,
        [ar ? "الحساب الأب" : "Parent Code"]: a.parentCode || "",
        [ar ? "قابل للترحيل" : "Postable"]: a.isPostable ? (ar ? "نعم" : "Yes") : ar ? "رئيسي" : "Header",
        [ar ? "الحالة" : "Status"]: a.isActive !== false ? (ar ? "نشط" : "Active") : ar ? "موقوف" : "Inactive",
      })),
    [ar, filteredAccounts]
  );

  function openAddModal() {
    setEditingAccount(null);
    setForm({ ...INITIAL_FORM, type: typeFilter || "ASSET" });
    setShowModal(true);
  }

  function openEditModal(acc) {
    setEditingAccount(acc);
    setForm({
      code: acc.code || "",
      nameAr: acc.nameAr || "",
      nameEn: acc.nameEn || "",
      type: acc.type || "ASSET",
      parentId: acc.parentId ? String(acc.parentId) : "",
      isPostable: Boolean(acc.isPostable),
      currency: acc.currency || "EGP",
      notes: acc.notes || "",
      isActive: acc.isActive !== false,
    });
    setShowModal(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.nameAr.trim() || (!editingAccount && !form.code.trim())) {
      toast.error(ar ? "يرجى إدخال كود واسم الحساب." : "Account code and name are required.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingAccount) {
        await api.put(`/accounting/accounts/${editingAccount.id || editingAccount._id}`, {
          nameAr: form.nameAr.trim(),
          nameEn: form.nameEn.trim(),
          type: form.type,
          isPostable: form.isPostable,
          currency: form.currency,
          notes: form.notes.trim(),
          isActive: form.isActive,
        });
        toast.success(ar ? "تم تحديث الحساب بنجاح" : "Account updated successfully");
      } else {
        await api.post("/accounting/accounts", {
          code: form.code.trim(),
          nameAr: form.nameAr.trim(),
          nameEn: form.nameEn.trim(),
          type: form.type,
          parentId: form.parentId || null,
          isPostable: form.isPostable,
          currency: form.currency,
          notes: form.notes.trim(),
        });
        toast.success(ar ? "تم إضافة الحساب بنجاح" : "Account created successfully");
      }
      setShowModal(false);
      setEditingAccount(null);
      await loadAccounts();
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <PageSkeleton label={ar ? "جاري تحميل دليل الحسابات..." : "Loading Chart of Accounts..."} />;
  }

  return (
    <div className="page-container">
      <div
        className="page-header"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "14px",
          textAlign: "start",
        }}
      >
        <div style={{ flex: "1 1 300px", minWidth: 0 }}>
          <h1 className="page-title">{ar ? "دليل الحسابات" : "Chart of Accounts"}</h1>
          <p className="page-subtitle">
            {ar
              ? "إدارة شجرة الحسابات (الأصول، الخصوم، حقوق الملكية، الإيرادات، والمصروفات) وإضافة أو تعديل الحسابات."
              : "Manage Assets, Liabilities, Equity, Revenues, and Expenses accounts."}
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
          <ExportMenu
            rows={exportRows}
            fileName="Chart-of-Accounts"
            title={ar ? "دليل الحسابات" : "Chart of Accounts"}
          />
          <button type="button" className="primary-btn" onClick={openAddModal}>
            <AppIcon name="fa-solid fa-plus" size={15} />
            <span>{ar ? "إضافة حساب جديد" : "Add Account"}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: "12px",
        }}
      >
        {ACCOUNT_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTypeFilter((prev) => (prev === t.id ? "" : t.id))}
            style={{
              textAlign: "start",
              background: typeFilter === t.id ? t.bg : "#ffffff",
              border: `1px solid ${typeFilter === t.id ? t.color : "#e2e8f0"}`,
              borderRadius: "14px",
              padding: "14px 16px",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <div style={{ fontSize: "0.8rem", fontWeight: 700, color: t.color }}>
              {ar ? t.ar : t.en}
            </div>
            <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#0f172a", marginTop: "4px" }}>
              {countsByType[t.id] || 0}
            </div>
          </button>
        ))}
      </div>

      {/* Filters & Table */}
      <div className="card" style={{ padding: "18px", textAlign: "start" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
            marginBottom: "14px",
          }}
        >
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className={typeFilter === "" ? "primary-btn" : "pagination-btn"}
              onClick={() => setTypeFilter("")}
            >
              {ar ? `الكل (${countsByType.total})` : `All (${countsByType.total})`}
            </button>
            {ACCOUNT_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={typeFilter === t.id ? "primary-btn" : "pagination-btn"}
                onClick={() => setTypeFilter(t.id)}
              >
                {ar ? t.ar : t.en}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
            <input
              type="text"
              className="form-input"
              style={{ width: "240px" }}
              placeholder={ar ? "بحث بالكود أو اسم الحساب..." : "Search code or name..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.85rem", color: "#475569" }}>
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
              />
              <span>{ar ? "إظهار الموقوف" : "Show Inactive"}</span>
            </label>
          </div>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ textAlign: "start" }}>{ar ? "الكود" : "Code"}</th>
                <th style={{ textAlign: "start" }}>{ar ? "اسم الحساب" : "Account Name"}</th>
                <th style={{ textAlign: "start" }}>{ar ? "التصنيف" : "Type"}</th>
                <th style={{ textAlign: "start" }}>{ar ? "الحساب الأب" : "Parent"}</th>
                <th style={{ textAlign: "start" }}>{ar ? "الطبيعة" : "Nature"}</th>
                <th style={{ textAlign: "start" }}>{ar ? "الحالة" : "Status"}</th>
                <th style={{ textAlign: "end" }}>{ar ? "إجراء" : "Action"}</th>
              </tr>
            </thead>
            <tbody>
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: "24px", color: "#64748b" }}>
                    {ar ? "لا توجد حسابات مطابقة للبحث" : "No matching accounts"}
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((acc) => {
                  const meta = TYPE_MAP[acc.type] || TYPE_MAP.ASSET;
                  const indent = Math.max(0, (Number(acc.level || 1) - 1) * 14);
                  return (
                    <tr key={acc.id || acc._id}>
                      <td style={{ textAlign: "start", fontWeight: 700, fontFamily: "monospace" }}>
                        {acc.code}
                      </td>
                      <td style={{ textAlign: "start", paddingInlineStart: `${16 + indent}px` }}>
                        <div style={{ fontWeight: acc.isPostable ? 500 : 700, color: "#0f172a" }}>
                          {acc.nameAr}
                        </div>
                        {acc.nameEn && (
                          <div style={{ fontSize: "0.78rem", color: "#64748b" }}>{acc.nameEn}</div>
                        )}
                      </td>
                      <td style={{ textAlign: "start" }}>
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: "999px",
                            fontSize: "0.78rem",
                            fontWeight: 700,
                            background: meta.bg,
                            color: meta.color,
                          }}
                        >
                          {ar ? meta.ar : meta.en}
                        </span>
                      </td>
                      <td style={{ textAlign: "start", color: "#64748b" }}>{acc.parentCode || "—"}</td>
                      <td style={{ textAlign: "start" }}>
                        {acc.isPostable
                          ? ar ? "فرعي (قابل للترحيل)" : "Postable"
                          : ar ? "رئيسي (تجميعي)" : "Header"}
                      </td>
                      <td style={{ textAlign: "start" }}>
                        <span
                          className={`status-badge ${acc.isActive !== false ? "status-paid" : "status-pending"}`}
                        >
                          {acc.isActive !== false ? (ar ? "نشط" : "Active") : ar ? "موقوف" : "Inactive"}
                        </span>
                      </td>
                      <td style={{ textAlign: "end" }}>
                        <button
                          type="button"
                          className="pagination-btn"
                          onClick={() => openEditModal(acc)}
                        >
                          <AppIcon name="fa-solid fa-pen-to-square" size={14} />
                          <span>{ar ? "تعديل" : "Edit"}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => !submitting && setShowModal(false)}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "560px", width: "95%", textAlign: "start" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h3 style={{ margin: 0 }}>
                {editingAccount
                  ? ar ? `تعديل الحساب: ${editingAccount.code}` : `Edit Account: ${editingAccount.code}`
                  : ar ? "إضافة حساب جديد" : "Add New Account"}
              </h3>
              <button
                type="button"
                className="pagination-btn"
                onClick={() => setShowModal(false)}
                aria-label={ar ? "إغلاق" : "Close"}
              >
                <AppIcon name="fa-solid fa-xmark" size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: "grid", gap: "12px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <label className="customer-form-group">
                  <span>{ar ? "كود الحساب *" : "Account Code *"}</span>
                  <input
                    type="text"
                    className="form-input"
                    value={form.code}
                    disabled={Boolean(editingAccount)}
                    onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                    placeholder="e.g. 5205"
                    required
                  />
                </label>

                <label className="customer-form-group">
                  <span>{ar ? "التصنيف *" : "Account Type *"}</span>
                  <select
                    className="form-input"
                    value={form.type}
                    disabled={Boolean(editingAccount?.isSystem)}
                    onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {ar ? t.ar : t.en}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="customer-form-group">
                <span>{ar ? "اسم الحساب (بالعربي) *" : "Account Name (AR) *"}</span>
                <input
                  type="text"
                  className="form-input"
                  value={form.nameAr}
                  onChange={(e) => setForm((p) => ({ ...p, nameAr: e.target.value }))}
                  required
                />
              </label>

              <label className="customer-form-group">
                <span>{ar ? "اسم الحساب (بالإنجليزي)" : "Account Name (EN)"}</span>
                <input
                  type="text"
                  className="form-input"
                  value={form.nameEn}
                  onChange={(e) => setForm((p) => ({ ...p, nameEn: e.target.value }))}
                />
              </label>

              {!editingAccount && (
                <label className="customer-form-group">
                  <span>{ar ? "الحساب الأب (اختياري)" : "Parent Header Account (Optional)"}</span>
                  <select
                    className="form-input"
                    value={form.parentId}
                    onChange={(e) => setForm((p) => ({ ...p, parentId: e.target.value }))}
                  >
                    <option value="">{ar ? "— بدون حساب أب —" : "— Top Level —"}</option>
                    {headerAccounts.map((h) => (
                      <option key={h.id || h._id} value={h.id || h._id}>
                        {h.code} — {ar ? h.nameAr : h.nameEn || h.nameAr}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", alignItems: "center" }}>
                <label className="customer-form-group">
                  <span>{ar ? "العملة" : "Currency"}</span>
                  <input
                    type="text"
                    className="form-input"
                    value={form.currency}
                    disabled={Boolean(editingAccount?.isSystem)}
                    onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value.toUpperCase() }))}
                  />
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "18px", fontSize: "0.9rem" }}>
                  <input
                    type="checkbox"
                    checked={form.isPostable}
                    disabled={Boolean(editingAccount?.isSystem)}
                    onChange={(e) => setForm((p) => ({ ...p, isPostable: e.target.checked }))}
                  />
                  <span>{ar ? "حساب فرعي قابل للترحيل" : "Postable leaf account"}</span>
                </label>
              </div>

              {editingAccount && !editingAccount.isSystem && (
                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.9rem" }}>
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  />
                  <span>{ar ? "الحساب نشط" : "Active account"}</span>
                </label>
              )}

              <label className="customer-form-group">
                <span>{ar ? "ملاحظات" : "Notes"}</span>
                <input
                  type="text"
                  className="form-input"
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                />
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setShowModal(false)}
                  disabled={submitting}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>
                <button type="submit" className="primary-btn" disabled={submitting}>
                  {submitting
                    ? ar ? "جاري الحفظ..." : "Saving..."
                    : editingAccount
                    ? ar ? "حفظ التعديلات" : "Save Changes"
                    : ar ? "إضافة الحساب" : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
