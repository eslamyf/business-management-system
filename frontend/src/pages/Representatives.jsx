import { useCallback, useEffect, useMemo, useState } from "react";
import PageSkeleton from "../components/PageSkeleton";
import AppIcon from "../components/AppIcon";
import ExportMenu from "../components/ExportMenu";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";

const INITIAL_FORM = {
  code: "",
  nameAr: "",
  nameEn: "",
  phone: "",
  email: "",
  isActive: true,
  linkedCashierIds: [],
  linkedCustomerIds: [],
};

export default function Representatives() {
  const { language } = useLanguage();
  const ar = language === "ar";
  const toast = useToast();

  const [reps, setReps] = useState([]);
  const [cashierUsers, setCashierUsers] = useState([]);
  const [regularAccounts, setRegularAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingRep, setEditingRep] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [repsRes, usersRes] = await Promise.all([
        api.get("/org/representatives"),
        api.get("/org/users").catch(() => ({ data: { users: [], customers: [] } })),
      ]);
      setReps(repsRes.data || []);
      const allUsers = usersRes.data?.users || [];
      setCashierUsers(
        allUsers.filter((u) => u.role === "cashier" || u.role === "staff" || u.role === "manager")
      );
      setRegularAccounts(usersRes.data?.customers || []);
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    } finally {
      setLoading(false);
    }
  }, [ar, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredReps = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reps;
    return reps.filter(
      (r) =>
        String(r.code || "").toLowerCase().includes(q) ||
        String(r.nameAr || "").toLowerCase().includes(q) ||
        String(r.nameEn || "").toLowerCase().includes(q) ||
        String(r.phone || "").toLowerCase().includes(q)
    );
  }, [reps, search]);

  const stats = useMemo(() => {
    let active = 0;
    let withCashier = 0;
    let withRegular = 0;
    for (const r of reps) {
      if (r.isActive !== false) active += 1;
      if ((r.linkedCashierIds || []).length > 0) withCashier += 1;
      if ((r.linkedCustomerIds || []).length > 0) withRegular += 1;
    }
    return { total: reps.length, active, withCashier, withRegular };
  }, [reps]);

  const exportRows = useMemo(
    () =>
      filteredReps.map((r) => ({
        [ar ? "الكود" : "Code"]: r.code,
        [ar ? "الاسم" : "Name"]: ar ? r.nameAr : r.nameEn || r.nameAr,
        [ar ? "الهاتف" : "Phone"]: r.phone || "",
        [ar ? "البريد الإلكتروني" : "Email"]: r.email || "",
        [ar ? "حسابات الكاشير" : "Cashier Accounts"]: (r.linkedCashierIds || [])
          .map((u) => u.name || u.email)
          .join(", "),
        [ar ? "الحسابات العادية" : "Regular Accounts"]: (r.linkedCustomerIds || [])
          .map((c) => c.name)
          .join(", "),
        [ar ? "الحالة" : "Status"]: r.isActive !== false ? (ar ? "نشط" : "Active") : ar ? "موقوف" : "Inactive",
      })),
    [ar, filteredReps]
  );

  function openAddModal() {
    setEditingRep(null);
    setForm(INITIAL_FORM);
    setShowModal(true);
  }

  function openEditModal(rep) {
    setEditingRep(rep);
    setForm({
      code: rep.code || "",
      nameAr: rep.nameAr || "",
      nameEn: rep.nameEn || "",
      phone: rep.phone || "",
      email: rep.email || "",
      isActive: rep.isActive !== false,
      linkedCashierIds: (rep.linkedCashierIds || []).map((u) => String(u._id || u.id || u)),
      linkedCustomerIds: (rep.linkedCustomerIds || []).map((c) => String(c._id || c.id || c)),
    });
    setShowModal(true);
  }

  function toggleId(field, id) {
    setForm((prev) => {
      const current = new Set(prev[field] || []);
      if (current.has(id)) current.delete(id);
      else current.add(id);
      return { ...prev, [field]: Array.from(current) };
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.code.trim() || !form.nameAr.trim()) {
      toast.error(ar ? "يرجى إدخال كود واسم المندوب." : "Code and name are required.");
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        nameAr: form.nameAr.trim(),
        nameEn: form.nameEn.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        isActive: form.isActive,
        linkedCashierIds: form.linkedCashierIds,
        linkedCustomerIds: form.linkedCustomerIds,
      };
      if (editingRep) {
        await api.put(`/org/representatives/${editingRep.id || editingRep._id}`, payload);
        toast.success(ar ? "تم تحديث بيانات المندوب بنجاح" : "Representative updated");
      } else {
        await api.post("/org/representatives", payload);
        toast.success(ar ? "تم إضافة المندوب بنجاح" : "Representative created");
      }
      setShowModal(false);
      setEditingRep(null);
      await loadData();
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(rep) {
    const ok = await toast.confirm({
      title: ar ? "حذف المندوب" : "Delete Representative",
      message: ar
        ? `هل أنت متأكد من حذف المندوب "${rep.nameAr}"؟`
        : `Are you sure you want to delete "${rep.nameAr}"?`,
      confirmText: ar ? "حذف" : "Delete",
      cancelText: ar ? "إلغاء" : "Cancel",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await api.delete(`/org/representatives/${rep.id || rep._id}`);
      toast.success(ar ? "تم حذف المندوب بنجاح" : "Representative deleted");
      await loadData();
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    }
  }

  if (loading) {
    return <PageSkeleton label={ar ? "جاري تحميل شاشة المناديب..." : "Loading Representatives..."} />;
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
        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
          <h1 className="page-title">{ar ? "إدارة المناديب" : "Sales Representatives"}</h1>
          <p className="page-subtitle">
            {ar
              ? "إضافة وتعديل وحذف المناديب وربطهم بحسابات الكاشير، مع إمكانية ربط الحسابات العادية اختيارياً حسب الرغبة."
              : "Add, edit, and delete representatives, and link them to cashier and optional regular accounts."}
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
          <ExportMenu
            rows={exportRows}
            fileName="Representatives"
            title={ar ? "قائمة المناديب" : "Representatives"}
          />
          <button type="button" className="primary-btn" onClick={openAddModal}>
            <AppIcon name="fa-solid fa-plus" size={15} />
            <span>{ar ? "إضافة مندوب جديد" : "Add Representative"}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: "12px",
        }}
      >
        <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "14px", padding: "14px 16px", textAlign: "start" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#1d4ed8" }}>
            {ar ? "إجمالي المناديب" : "Total Representatives"}
          </div>
          <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#1e3a8a", marginTop: "4px" }}>
            {stats.total}
          </div>
        </div>
        <div style={{ background: "#ecfdf5", border: "1px solid #bbf7d0", borderRadius: "14px", padding: "14px 16px", textAlign: "start" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#15803d" }}>
            {ar ? "مناديب نشطون" : "Active"}
          </div>
          <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#14532d", marginTop: "4px" }}>
            {stats.active}
          </div>
        </div>
        <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "14px", padding: "14px 16px", textAlign: "start" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#64748b" }}>
            {ar ? "مرتبطون بحسابات كاشير" : "Linked to Cashiers"}
          </div>
          <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#0f172a", marginTop: "4px" }}>
            {stats.withCashier}
          </div>
        </div>
        <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "14px", padding: "14px 16px", textAlign: "start" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 600, color: "#64748b" }}>
            {ar ? "مرتبطون بحسابات عادية" : "Linked to Regular Accounts"}
          </div>
          <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#0f172a", marginTop: "4px" }}>
            {stats.withRegular}
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="card" style={{ padding: "18px", textAlign: "start" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "14px" }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 800 }}>
            {ar ? "قائمة المناديب" : "Representatives List"}
          </h2>
          <input
            type="text"
            className="form-input"
            style={{ width: "260px" }}
            placeholder={ar ? "بحث بالكود أو الاسم أو الهاتف..." : "Search code, name, or phone..."}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ textAlign: "start" }}>{ar ? "الكود" : "Code"}</th>
                <th style={{ textAlign: "start" }}>{ar ? "الاسم" : "Name"}</th>
                <th style={{ textAlign: "start" }}>{ar ? "التواصل" : "Contact"}</th>
                <th style={{ textAlign: "start" }}>{ar ? "حسابات الكاشير المرتبطة" : "Cashier Accounts"}</th>
                <th style={{ textAlign: "start" }}>{ar ? "الحسابات العادية (اختياري)" : "Regular Accounts (Optional)"}</th>
                <th style={{ textAlign: "start" }}>{ar ? "الحالة" : "Status"}</th>
                <th style={{ textAlign: "end" }}>{ar ? "إجراءات" : "Actions"}</th>
              </tr>
            </thead>
            <tbody>
              {filteredReps.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center", padding: "24px", color: "#64748b" }}>
                    {ar ? "لا يوجد مناديب مسجلون بعد" : "No representatives found"}
                  </td>
                </tr>
              ) : (
                filteredReps.map((rep) => (
                  <tr key={rep.id || rep._id}>
                    <td style={{ textAlign: "start", fontWeight: 700, fontFamily: "monospace" }}>{rep.code}</td>
                    <td style={{ textAlign: "start" }}>
                      <strong>{rep.nameAr}</strong>
                      {rep.nameEn && <div style={{ fontSize: "0.78rem", color: "#64748b" }}>{rep.nameEn}</div>}
                    </td>
                    <td style={{ textAlign: "start", fontSize: "0.85rem" }}>
                      <div>{rep.phone || "—"}</div>
                      {rep.email && <div style={{ color: "#64748b" }}>{rep.email}</div>}
                    </td>
                    <td style={{ textAlign: "start" }}>
                      {(rep.linkedCashierIds || []).length === 0 ? (
                        <span style={{ color: "#94a3b8", fontSize: "0.82rem" }}>{ar ? "غير مرتبط" : "None"}</span>
                      ) : (
                        <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                          {rep.linkedCashierIds.map((u) => (
                            <span
                              key={u._id || u.id || u}
                              style={{
                                padding: "2px 8px",
                                borderRadius: "999px",
                                background: "#eff6ff",
                                color: "#1d4ed8",
                                fontSize: "0.78rem",
                                fontWeight: 600,
                              }}
                            >
                              {u.name || u.email}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: "start" }}>
                      {(rep.linkedCustomerIds || []).length === 0 ? (
                        <span style={{ color: "#94a3b8", fontSize: "0.82rem" }}>
                          {ar ? "بدون ربط (اختياري)" : "Unlinked (Optional)"}
                        </span>
                      ) : (
                        <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                          {rep.linkedCustomerIds.map((c) => (
                            <span
                              key={c._id || c.id || c}
                              style={{
                                padding: "2px 8px",
                                borderRadius: "999px",
                                background: "#ecfdf5",
                                color: "#15803d",
                                fontSize: "0.78rem",
                                fontWeight: 600,
                              }}
                            >
                              {c.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td style={{ textAlign: "start" }}>
                      <span className={`status-badge ${rep.isActive !== false ? "status-paid" : "status-pending"}`}>
                        {rep.isActive !== false ? (ar ? "نشط" : "Active") : ar ? "موقوف" : "Inactive"}
                      </span>
                    </td>
                    <td style={{ textAlign: "end" }}>
                      <div style={{ display: "inline-flex", gap: "6px" }}>
                        <button type="button" className="pagination-btn" onClick={() => openEditModal(rep)}>
                          <AppIcon name="fa-solid fa-pen-to-square" size={14} />
                          <span>{ar ? "تعديل" : "Edit"}</span>
                        </button>
                        <button
                          type="button"
                          className="pagination-btn"
                          style={{ color: "#b91c1c", borderColor: "#fecaca" }}
                          onClick={() => handleDelete(rep)}
                        >
                          <AppIcon name="fa-solid fa-trash" size={14} />
                          <span>{ar ? "حذف" : "Delete"}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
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
            style={{ maxWidth: "640px", width: "95%", maxHeight: "90vh", overflowY: "auto", textAlign: "start" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h3 style={{ margin: 0 }}>
                {editingRep
                  ? ar ? `تعديل المندوب: ${editingRep.nameAr}` : `Edit Representative: ${editingRep.nameAr}`
                  : ar ? "إضافة مندوب جديد" : "Add Representative"}
              </h3>
              <button type="button" className="pagination-btn" onClick={() => setShowModal(false)}>
                <AppIcon name="fa-solid fa-xmark" size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: "grid", gap: "12px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <label className="customer-form-group">
                  <span>{ar ? "كود المندوب *" : "Code *"}</span>
                  <input
                    type="text"
                    className="form-input"
                    value={form.code}
                    onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                    placeholder="REP-01"
                    required
                  />
                </label>
                <label className="customer-form-group">
                  <span>{ar ? "اسم المندوب (عربي) *" : "Name (AR) *"}</span>
                  <input
                    type="text"
                    className="form-input"
                    value={form.nameAr}
                    onChange={(e) => setForm((p) => ({ ...p, nameAr: e.target.value }))}
                    required
                  />
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <label className="customer-form-group">
                  <span>{ar ? "رقم الهاتف" : "Phone"}</span>
                  <input
                    type="text"
                    className="form-input"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                </label>
                <label className="customer-form-group">
                  <span>{ar ? "البريد الإلكتروني" : "Email"}</span>
                  <input
                    type="email"
                    className="form-input"
                    value={form.email}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  />
                </label>
              </div>

              {/* Link Cashier Accounts */}
              <div style={{ padding: "12px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <div style={{ fontWeight: 700, marginBottom: "6px", color: "#0f172a", fontSize: "0.9rem" }}>
                  {ar ? "ربط بحسابات الكاشير" : "Link Cashier Accounts"}
                </div>
                {cashierUsers.length === 0 ? (
                  <div style={{ fontSize: "0.82rem", color: "#64748b" }}>
                    {ar ? "لا توجد حسابات كاشير متاحة حالياً." : "No cashier accounts available."}
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "6px", maxHeight: "150px", overflowY: "auto" }}>
                    {cashierUsers.map((u) => {
                      const uid = String(u.id || u._id);
                      const checked = form.linkedCashierIds.includes(uid);
                      return (
                        <label
                          key={uid}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "6px 10px",
                            borderRadius: "8px",
                            background: checked ? "#eff6ff" : "#ffffff",
                            border: `1px solid ${checked ? "#2563eb" : "#e2e8f0"}`,
                            fontSize: "0.84rem",
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleId("linkedCashierIds", uid)}
                          />
                          <span>{u.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Link Regular Accounts (Optional) */}
              <div style={{ padding: "12px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <div style={{ fontWeight: 700, color: "#0f172a", fontSize: "0.9rem" }}>
                  {ar ? "ربط بالحسابات العادية (اختياري)" : "Link Regular Accounts (Optional)"}
                </div>
                <p style={{ margin: "2px 0 8px", fontSize: "0.78rem", color: "#64748b" }}>
                  {ar
                    ? "ملحوظة: يمكن ربط الحسابات العادية بالمناديب أو تركها بدون ربط حسب الرغبة."
                    : "Note: Linking regular accounts is optional — leave unchecked if not needed."}
                </p>
                {regularAccounts.length === 0 ? (
                  <div style={{ fontSize: "0.82rem", color: "#64748b" }}>
                    {ar ? "لا توجد حسابات عادية مسجلة." : "No regular accounts available."}
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "6px", maxHeight: "150px", overflowY: "auto" }}>
                    {regularAccounts.map((c) => {
                      const cid = String(c.id || c._id);
                      const checked = form.linkedCustomerIds.includes(cid);
                      return (
                        <label
                          key={cid}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "6px 10px",
                            borderRadius: "8px",
                            background: checked ? "#ecfdf5" : "#ffffff",
                            border: `1px solid ${checked ? "#10b981" : "#e2e8f0"}`,
                            fontSize: "0.84rem",
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleId("linkedCustomerIds", cid)}
                          />
                          <span>{c.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.9rem" }}>
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                />
                <span>{ar ? "المندوب نشط" : "Active representative"}</span>
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "6px" }}>
                <button type="button" className="secondary-btn" onClick={() => setShowModal(false)} disabled={submitting}>
                  {ar ? "إلغاء" : "Cancel"}
                </button>
                <button type="submit" className="primary-btn" disabled={submitting}>
                  {submitting
                    ? ar ? "جاري الحفظ..." : "Saving..."
                    : editingRep
                    ? ar ? "حفظ التعديلات" : "Save Changes"
                    : ar ? "إضافة المندوب" : "Create Representative"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
