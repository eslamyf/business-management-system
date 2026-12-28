import PageSkeleton from "../components/PageSkeleton";
import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useState } from "react";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { ROLE_LABELS } from "../utils/permissions";

const PERMISSION_LABELS_AR = {
  "org.companies.view": "عرض الشركات",
  "org.companies.manage": "إدارة الشركات",
  "org.branches.view": "عرض الفروع",
  "org.branches.manage": "إدارة الفروع",
  "org.roles.view": "عرض المستخدمين والصلاحيات",
  "org.roles.manage": "إدارة المستخدمين والصلاحيات",
  "org.audit.view": "عرض سجل المراجعة",
  "settings.company.manage": "تعديل إعدادات الشركة",
  "accounting.coa.view": "عرض شجرة الحسابات",
  "accounting.coa.manage": "إدارة شجرة الحسابات",
  "accounting.journals.view": "عرض قيود اليومية",
  "accounting.journals.create": "إنشاء قيود يومية",
  "accounting.journals.post": "ترحيل قيود اليومية",
  "accounting.journals.reverse": "عكس القيود",
  "accounting.fiscal.view": "عرض الفترات المالية",
  "accounting.fiscal.manage": "إقفال الفترات المالية",
  "accounting.reports.view": "عرض التقارير المالية",
  "accounting.integrity.run": "فحص سلامة الحسابات",
  "treasury.vouchers.view": "عرض السندات والخزينة",
  "treasury.vouchers.create": "إنشاء سندات قبض وصرف",
  "treasury.vouchers.post": "ترحيل السندات",
  "treasury.checks.manage": "إدارة الشيكات",
  "treasury.reconciliation.manage": "التسوية البنكية",
  "expenses.view": "عرض المصروفات",
  "expenses.manage": "إدارة المصروفات",
  "pos.use": "فتح ورديات ونقاط البيع (POS)",
  "pos.reports.view": "تقارير الورديات والكاشير",
  "sales.view": "عرض فواتير المبيعات",
  "sales.manage": "إنشاء وتعديل المبيعات",
  "sales.eta.submit": "الفاتورة الإلكترونية (ETA)",
  "customers.view": "عرض العملاء",
  "customers.manage": "إدارة بيانات العملاء",
  "returns.view": "عرض المرتجعات",
  "returns.manage": "تسجيل المرتجعات",
  "purchases.view": "عرض المشتريات والموردين",
  "purchases.manage": "إدارة المشتريات والموردين",
  "inventory.view": "عرض الأصناف والمخزون",
  "inventory.manage": "إدارة الجرد والتسويات المخزنية",
  "hr.view": "عرض الموظفين",
  "hr.payroll.manage": "إدارة الرواتب والتأمينات",
  "assets.view": "عرض الأصول الثابتة",
  "assets.manage": "إدارة الأصول والإهلاك",
  "projects.view": "عرض المشاريع",
  "projects.manage": "إدارة المشاريع والمستخلصات",
  "crm.view": "عرض CRM",
  "crm.manage": "إدارة CRM",
  "portal.view": "بوابة العميل (عرض الحساب)",
  "portal.orders.create": "بوابة العميل (طلب أوردر)",
  "portal.returns.create": "بوابة العميل (طلب مرتجع)",
};

const FEATURE_GROUPS = [
  {
    id: "basics",
    ar: "الأساسيات",
    en: "Basics",
    items: [
      { key: "customers", ar: "العملاء", en: "Customers", perms: ["customers.view", "customers.manage"] },
      { key: "products", ar: "الأصناف والمنتجات", en: "Products", perms: ["inventory.view", "inventory.manage"] },
      { key: "sales", ar: "المبيعات والفواتير", en: "Sales & Invoices", perms: ["sales.view", "sales.manage"] },
      { key: "pos", ar: "نقطة البيع (POS)", en: "POS", perms: ["pos.use", "pos.reports.view"] },
      { key: "returns", ar: "المرتجعات", en: "Returns", perms: ["returns.view", "returns.manage"] },
    ],
  },
  {
    id: "purchasing",
    ar: "المشتريات والمخازن",
    en: "Purchasing & Inventory",
    items: [
      { key: "purchases", ar: "المشتريات والموردون", en: "Purchases & Suppliers", perms: ["purchases.view", "purchases.manage"] },
    ],
  },
  {
    id: "finance",
    ar: "الخزنة والمحاسبة",
    en: "Treasury & Accounting",
    items: [
      { key: "expenses", ar: "المصروفات وأذون الصرف", en: "Expenses", perms: ["expenses.view", "expenses.manage"] },
      { key: "treasury", ar: "الخزنة والبنوك والشيكات", en: "Treasury & Checks", perms: ["treasury.vouchers.view", "treasury.vouchers.create", "treasury.vouchers.post", "treasury.checks.manage"] },
      { key: "accounting", ar: "المحاسبة والقيود", en: "Accounting & GL", perms: ["accounting.coa.view", "accounting.journals.view", "accounting.journals.create", "accounting.journals.post"] },
      { key: "reports", ar: "التقارير المالية", en: "Financial Reports", perms: ["accounting.reports.view"] },
    ],
  },
  {
    id: "advanced",
    ar: "متقدم (حسب الحاجة)",
    en: "Advanced (Optional)",
    items: [
      { key: "eta", ar: "الضرائب وETA", en: "Tax & ETA", perms: ["sales.eta.submit"] },
      { key: "hr", ar: "الموارد البشرية والرواتب", en: "HR & Payroll", perms: ["hr.view", "hr.payroll.manage"] },
      { key: "assets", ar: "الأصول الثابتة", en: "Fixed Assets", perms: ["assets.view", "assets.manage"] },
      { key: "projects", ar: "المشاريع والمستخلصات", en: "Projects", perms: ["projects.view", "projects.manage"] },
      { key: "crm", ar: "إدارة العملاء المحتملين (CRM)", en: "CRM", perms: ["crm.view", "crm.manage"] },
    ],
  },
];

const BASIC_PRESET_PERMS = FEATURE_GROUPS[0].items.flatMap((i) => i.perms);

const DEPARTMENT_PERMISSION_SECTIONS = [
  {
    id: "admin",
    ar: "الإدارة والنظام",
    en: "Administration & System",
    prefixes: ["org.", "settings."],
  },
  {
    id: "accounting",
    ar: "المحاسبة والتقارير",
    en: "Accounting & Reports",
    prefixes: ["accounting."],
  },
  {
    id: "treasury",
    ar: "الخزينة والبنوك والمصروفات",
    en: "Treasury & Expenses",
    prefixes: ["treasury.", "expenses."],
  },
  {
    id: "sales",
    ar: "المبيعات والعملاء ونقاط البيع",
    en: "Sales, POS & Customers",
    prefixes: ["sales.", "pos.", "customers.", "returns.", "crm."],
  },
  {
    id: "inventory",
    ar: "المشتريات والمخازن",
    en: "Purchasing & Inventory",
    prefixes: ["purchases.", "inventory."],
  },
  {
    id: "hr_assets",
    ar: "الموارد البشرية والأصول والمشاريع",
    en: "HR, Assets & Projects",
    prefixes: ["hr.", "assets.", "projects."],
  },
  {
    id: "portal",
    ar: "بوابة العميل",
    en: "Customer Portal",
    prefixes: ["portal."],
  },
];

export default function MasterData() {
  const { language } = useLanguage();
  const ar = language === "ar";
  const toast = useToast();

  const [tab, setTab] = useState("users");
  const [suppliers, setSuppliers] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [representatives, setRepresentatives] = useState([]);
  const [users, setUsers] = useState([]);
  const [customersList, setCustomersList] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissionCatalog, setPermissionCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({});
  const [editingRole, setEditingRole] = useState(null);
  const [savingRole, setSavingRole] = useState(false);
  const [showNewRole, setShowNewRole] = useState(false);
  const [newRole, setNewRole] = useState({ code: "", nameAr: "", nameEn: "", description: "" });
  const [creatingRole, setCreatingRole] = useState(false);
  const [editingUserFeatures, setEditingUserFeatures] = useState(null);
  const [savingUserFeatures, setSavingUserFeatures] = useState(false);

  const fetchMasterData = useCallback(async () => {
    const [supplierRes, employeeRes, representativeRes, userRes, roleRes] = await Promise.all([
      api.get("/purchasing/suppliers"),
      api.get("/hr/employees"),
      api.get("/org/representatives"),
      api.get("/org/users"),
      api.get("/org/roles"),
    ]);
    return {
      suppliers: supplierRes.data || [],
      employees: employeeRes.data || [],
      representatives: representativeRes.data || [],
      users: userRes.data?.users || [],
      customers: userRes.data?.customers || [],
      roles: roleRes.data?.roles || [],
      permissionCatalog: roleRes.data?.permissionCatalog || [],
    };
  }, []);

  const applyMasterData = useCallback((payload) => {
    setSuppliers(payload.suppliers);
    setEmployees(payload.employees);
    setRepresentatives(payload.representatives);
    setUsers(payload.users);
    setCustomersList(payload.customers);
    setRoles(payload.roles);
    setPermissionCatalog(payload.permissionCatalog);
  }, []);

  const reload = useCallback(async () => {
    const payload = await fetchMasterData();
    applyMasterData(payload);
  }, [applyMasterData, fetchMasterData]);

  useEffect(() => {
    let active = true;
    fetchMasterData()
      .then((payload) => {
        if (active) applyMasterData(payload);
      })
      .catch((err) => {
        if (active) toast.error(getLocalizedError(err, ar));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyMasterData, ar, fetchMasterData, toast]);

  async function handleCreateRole(e) {
    e.preventDefault();
    if (!newRole.code.trim() || !newRole.nameAr.trim()) return;
    setCreatingRole(true);
    try {
      const { data } = await api.post("/org/roles", {
        code: newRole.code.trim().toLowerCase(),
        nameAr: newRole.nameAr.trim(),
        nameEn: (newRole.nameEn || newRole.nameAr).trim(),
        description: newRole.description.trim(),
        permissions: [],
      });
      toast.success(ar ? "تم إنشاء القسم / المجموعة بنجاح" : "Department role created");
      setNewRole({ code: "", nameAr: "", nameEn: "", description: "" });
      setShowNewRole(false);
      await reload();
      if (data) setEditingRole(data);
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    } finally {
      setCreatingRole(false);
    }
  }

  function toggleSectionPermissions(sectionPerms) {
    if (!editingRole) return;
    setEditingRole((prev) => {
      const set = new Set(prev.permissions || []);
      const allSelected = sectionPerms.every((p) => set.has(p));
      if (allSelected) {
        sectionPerms.forEach((p) => set.delete(p));
      } else {
        sectionPerms.forEach((p) => set.add(p));
      }
      return { ...prev, permissions: Array.from(set) };
    });
  }

  async function submit(e) {
    e.preventDefault();
    try {
      if (tab === "suppliers") {
        await api.post("/purchasing/suppliers", {
          code: form.code,
          nameAr: form.nameAr,
          phone: form.phone,
          email: form.email,
        });
      } else if (tab === "employees") {
        await api.post("/hr/employees", {
          employeeCode: form.code,
          nameAr: form.nameAr,
          nationalId: form.nationalId,
          jobTitle: form.jobTitle,
          basicSalary: Number(form.basicSalary || 0),
        });
      } else if (tab === "representatives") {
        await api.post("/org/representatives", {
          code: form.code,
          nameAr: form.nameAr,
          phone: form.phone,
          email: form.email,
        });
      } else if (tab === "users") {
        await api.post("/org/users", {
          name: form.nameAr,
          email: form.email,
          password: form.password,
          role: form.role || "customer",
          roleId: form.roleId || null,
          representativeId: form.representativeId || null,
          customerId: form.customerId || null,
        });
      }
      toast.success(ar ? "تم الحفظ بنجاح" : "Saved successfully");
      setForm({});
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    }
  }

  function openUserFeaturesModal(userItem) {
    setEditingUserFeatures({
      id: userItem.id,
      name: userItem.name,
      role: userItem.role,
      selectedPerms: Array.isArray(userItem.customPermissions)
        ? [...userItem.customPermissions]
        : [],
    });
  }

  function toggleUserFeature(featurePerms) {
    if (!editingUserFeatures) return;
    setEditingUserFeatures((prev) => {
      const set = new Set(prev.selectedPerms || []);
      const allSelected = featurePerms.every((p) => set.has(p));
      if (allSelected) {
        featurePerms.forEach((p) => set.delete(p));
      } else {
        featurePerms.forEach((p) => set.add(p));
      }
      return { ...prev, selectedPerms: Array.from(set) };
    });
  }

  async function saveUserFeatures() {
    if (!editingUserFeatures) return;
    setSavingUserFeatures(true);
    try {
      await api.put(`/org/users/${editingUserFeatures.id}`, {
        customPermissions: editingUserFeatures.selectedPerms,
      });
      toast.success(
        ar
          ? `تم تحديث المميزات الظاهرة لحساب ${editingUserFeatures.name}`
          : `Updated visible features for ${editingUserFeatures.name}`
      );
      setEditingUserFeatures(null);
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    } finally {
      setSavingUserFeatures(false);
    }
  }

  async function handleQuickUserUpdate(userItem, patch) {
    try {
      await api.put(`/org/users/${userItem.id}`, patch);
      toast.success(ar ? "تم تحديث صلاحيات المستخدم" : "User updated successfully");
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    }
  }

  function toggleRolePermission(perm) {
    if (!editingRole) return;
    setEditingRole((prev) => {
      const current = new Set(prev.permissions || []);
      if (current.has(perm)) current.delete(perm);
      else current.add(perm);
      return { ...prev, permissions: Array.from(current) };
    });
  }

  async function saveRolePermissions() {
    if (!editingRole) return;
    setSavingRole(true);
    try {
      await api.put(`/org/roles/${editingRole.id}`, {
        permissions: editingRole.permissions,
      });
      toast.success(ar ? "تم حفظ صلاحيات المجموعة بنجاح" : "Role permissions saved");
      setEditingRole(null);
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    } finally {
      setSavingRole(false);
    }
  }

  if (loading) {
    return <PageSkeleton label={ar ? "جاري التحميل..." : "Loading..."} />;
  }

  return (
    <div className="page-container" dir={ar ? "rtl" : "ltr"}>
      <div className="page-heading">
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "إدارة النظام والبيانات الأساسية" : "ADMINISTRATION & MASTER DATA"}
          </span>
          <h1>
            {ar
              ? "المستخدمون والصلاحيات والبيانات الأساسية"
              : "Users, Permissions & Master Data"}
          </h1>
          <p>
            {ar
              ? "تحكم كامل في صلاحيات كل مستخدم (أدمن، حسابات، كاشير، موظف، أو عميل بوابة خارجية)."
              : "Manage users, work groups, granular permissions, representatives, suppliers, and employees."}
          </p>
        </div>
      </div>

      <div className="tabs-bar" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {[
          ["users", ar ? "المستخدمون والصلاحيات" : "Users & Permissions"],
          ["representatives", ar ? "المناديب" : "Representatives"],
          ["suppliers", ar ? "الموردون" : "Suppliers"],
          ["employees", ar ? "الموظفون" : "Employees"],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={tab === id ? "primary-btn" : "secondary-btn"}
            onClick={() => {
              setTab(id);
              setForm({});
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "users" && (
        <>
          {/* Work Groups & Granular Permissions Editor */}
          <section className="panel" style={{ marginBottom: 18 }}>
            <div className="panel-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div>
                <h3>{ar ? "صلاحيات الأقسام ومجموعات العمل" : "Department Roles & Granular Permissions"}</h3>
                <p>
                  {ar
                    ? "إدارة صلاحيات جميع الأقسام (الإدارة، المحاسبة، المبيعات، الكاشير، المشتريات، المخازن، الموارد البشرية...) أو إضافة قسم جديد."
                    : "Manage permissions for all departments (Admin, Accounting, Sales, Cashier, Purchasing, HR...) or add a new department."}
                </p>
              </div>
              <button
                type="button"
                className="primary-btn"
                onClick={() => setShowNewRole((v) => !v)}
              >
                <AppIcon name="fa-solid fa-plus" size={14} />
                <span>{ar ? "إضافة قسم / مجموعة" : "Add Department"}</span>
              </button>
            </div>

            {showNewRole && (
              <form
                onSubmit={handleCreateRole}
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                  gap: 10,
                  padding: 14,
                  marginBottom: 14,
                  borderRadius: 12,
                  background: "#f8fafc",
                  border: "1px solid #cbd5e1",
                }}
              >
                <label className="customer-form-group">
                  <span>{ar ? "كود القسم (إنجليزي)" : "Department Code"}</span>
                  <input
                    type="text"
                    placeholder="e.g. sales_dept"
                    value={newRole.code}
                    onChange={(e) => setNewRole((p) => ({ ...p, code: e.target.value }))}
                    required
                  />
                </label>
                <label className="customer-form-group">
                  <span>{ar ? "اسم القسم (عربي)" : "Name (AR)"}</span>
                  <input
                    type="text"
                    placeholder={ar ? "مثال: قسم المبيعات" : "Sales Dept"}
                    value={newRole.nameAr}
                    onChange={(e) => setNewRole((p) => ({ ...p, nameAr: e.target.value }))}
                    required
                  />
                </label>
                <label className="customer-form-group">
                  <span>{ar ? "اسم القسم (إنجليزي)" : "Name (EN)"}</span>
                  <input
                    type="text"
                    placeholder="Sales Department"
                    value={newRole.nameEn}
                    onChange={(e) => setNewRole((p) => ({ ...p, nameEn: e.target.value }))}
                  />
                </label>
                <div style={{ display: "flex", gap: 8, alignItems: "end" }}>
                  <button type="submit" className="primary-btn" disabled={creatingRole}>
                    {creatingRole ? (ar ? "جاري الحفظ..." : "Saving...") : ar ? "حفظ" : "Save"}
                  </button>
                  <button type="button" className="secondary-btn" onClick={() => setShowNewRole(false)}>
                    {ar ? "إلغاء" : "Cancel"}
                  </button>
                </div>
              </form>
            )}

            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{ar ? "المجموعة / الدور" : "Work Group"}</th>
                    <th>{ar ? "الكود" : "Code"}</th>
                    <th>{ar ? "عدد الصلاحيات" : "Permissions"}</th>
                    <th>{ar ? "إجراء" : "Action"}</th>
                  </tr>
                </thead>
                <tbody>
                  {roles.map((role) => (
                    <tr key={role.id}>
                      <td>
                        <strong>{ar ? role.nameAr : role.nameEn}</strong>
                      </td>
                      <td>{role.code}</td>
                      <td>
                        {(role.permissions || []).includes("*")
                          ? ar
                            ? "كامل الصلاحيات (*)"
                            : "Full Access (*)"
                          : `${(role.permissions || []).length} ${ar ? "صلاحية" : "permissions"}`}
                      </td>
                      <td>
                        {!(role.permissions || []).includes("*") && (
                          <button
                            type="button"
                            className="pagination-btn"
                            onClick={() => setEditingRole(role)}
                          >
                            <AppIcon name="fa-solid fa-sliders" size={15} />
                            <span>{ar ? "تعديل الصلاحيات" : "Edit Permissions"}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {editingRole && (
              <div
                style={{
                  marginTop: 16,
                  padding: 16,
                  borderRadius: 12,
                  background: "#f8fafc",
                  border: "1px solid #cbd5e1",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 12,
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <strong>
                    {ar
                      ? `تخصيص صلاحيات مجموعة: ${editingRole.nameAr}`
                      : `Customize Permissions: ${editingRole.nameEn}`}
                  </strong>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="primary-btn"
                      disabled={savingRole}
                      onClick={saveRolePermissions}
                    >
                      {savingRole ? (ar ? "جاري الحفظ..." : "Saving...") : ar ? "حفظ الصلاحيات" : "Save"}
                    </button>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => setEditingRole(null)}
                    >
                      {ar ? "إلغاء" : "Cancel"}
                    </button>
                  </div>
                </div>

                <div style={{ display: "grid", gap: 12 }}>
                  {DEPARTMENT_PERMISSION_SECTIONS.map((section) => {
                    const sectionPerms = permissionCatalog.filter((perm) =>
                      section.prefixes.some((prefix) => perm.startsWith(prefix))
                    );
                    if (sectionPerms.length === 0) return null;
                    const allSelected = sectionPerms.every((p) => (editingRole.permissions || []).includes(p));
                    return (
                      <div
                        key={section.id}
                        style={{
                          padding: 12,
                          borderRadius: 10,
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: 8,
                            gap: 8,
                          }}
                        >
                          <strong style={{ fontSize: 13.5, color: "#0f172a" }}>
                            {ar ? section.ar : section.en}
                          </strong>
                          <button
                            type="button"
                            className="pagination-btn"
                            onClick={() => toggleSectionPermissions(sectionPerms)}
                            style={{ fontSize: 12, padding: "4px 10px", minHeight: 28 }}
                          >
                            {allSelected
                              ? ar ? "إلغاء الكل" : "Deselect All"
                              : ar ? "تحديد الكل" : "Select All"}
                          </button>
                        </div>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                            gap: 8,
                          }}
                        >
                          {sectionPerms.map((perm) => {
                            const checked = (editingRole.permissions || []).includes(perm);
                            return (
                              <label
                                key={perm}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 8,
                                  padding: "7px 10px",
                                  background: checked ? "#ecfdf5" : "#f8fafc",
                                  border: `1px solid ${checked ? "#10b981" : "#e2e8f0"}`,
                                  borderRadius: 8,
                                  cursor: "pointer",
                                  fontSize: 13,
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleRolePermission(perm)}
                                />
                                <span>{ar ? PERMISSION_LABELS_AR[perm] || perm : perm}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Create User Form */}
          <form
            onSubmit={submit}
            className="panel"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: 12,
              marginBottom: 18,
            }}
          >
            <label className="customer-form-group">
              <span>{ar ? "الاسم بالكامل" : "Full Name"}</span>
              <input
                type="text"
                value={form.nameAr || ""}
                onChange={(e) => setForm((p) => ({ ...p, nameAr: e.target.value }))}
                required
              />
            </label>

            <label className="customer-form-group">
              <span>{ar ? "البريد الإلكتروني" : "Email"}</span>
              <input
                type="email"
                value={form.email || ""}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                required
              />
            </label>

            <label className="customer-form-group">
              <span>{ar ? "كلمة المرور" : "Password"}</span>
              <input
                type="password"
                minLength={6}
                value={form.password || ""}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                required
              />
            </label>

            <label className="customer-form-group">
              <span>{ar ? "نوع الحساب / الصلاحية" : "Account Role"}</span>
              <select
                value={form.role || "customer"}
                onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
              >
                <option value="customer">{ar ? "عميل (بوابة العميل فقط)" : "Customer (Portal Only)"}</option>
                <option value="company">{ar ? "حساب شركة (بصلاحيات مخصصة)" : "Company Account"}</option>
                <option value="cashier">{ar ? "كاشير (POS والمبيعات)" : "Cashier"}</option>
                <option value="staff">{ar ? "موظف" : "Staff"}</option>
                <option value="accountant">{ar ? "محاسب" : "Accountant"}</option>
                <option value="manager">{ar ? "مدير" : "Manager"}</option>
                <option value="admin">{ar ? "مدير النظام (أدمن)" : "System Admin"}</option>
              </select>
            </label>

            {form.role !== "customer" && (
              <label className="customer-form-group">
                <span>{ar ? "مجموعة العمل المخصصة (اختياري)" : "Custom Work Group"}</span>
                <select
                  value={form.roleId || ""}
                  onChange={(e) => setForm((p) => ({ ...p, roleId: e.target.value }))}
                >
                  <option value="">{ar ? "الصلاحيات الافتراضية للدور" : "Role Default"}</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {ar ? r.nameAr : r.nameEn}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {form.role !== "customer" ? (
              <label className="customer-form-group">
                <span>{ar ? "ربط بمندوب (للكاشير/المبيعات)" : "Linked Representative"}</span>
                <select
                  value={form.representativeId || ""}
                  onChange={(e) => setForm((p) => ({ ...p, representativeId: e.target.value }))}
                >
                  <option value="">{ar ? "— بدون مندوب —" : "— None —"}</option>
                  {representatives.map((rep) => (
                    <option key={rep.id} value={rep.id}>
                      {rep.nameAr}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="customer-form-group">
                <span>{ar ? "ربط بعميل حالي (أو إنشاء تلقائي)" : "Linked Customer"}</span>
                <select
                  value={form.customerId || ""}
                  onChange={(e) => setForm((p) => ({ ...p, customerId: e.target.value }))}
                >
                  <option value="">{ar ? "إنشاء / ربط تلقائي بالإيميل" : "Auto-link by email"}</option>
                  {customersList.map((c, idx) => {
                    const cid = c.id || c._id || `cust-${idx}`;
                    return (
                      <option key={cid} value={c.id || c._id || ""}>
                        {c.name} ({c.email})
                      </option>
                    );
                  })}
                </select>
              </label>
            )}

            <button type="submit" className="primary-btn" style={{ alignSelf: "end" }}>
              <AppIcon name="fa-solid fa-user-plus" size={15} />
              <span>{ar ? "إضافة حساب / مستخدم" : "Add Account / User"}</span>
            </button>
          </form>

          {/* Users Table with Live Role & Active Status Controls */}
          <div className="table-wrapper panel">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{ar ? "الاسم" : "Name"}</th>
                  <th>{ar ? "البريد الإلكتروني" : "Email"}</th>
                  <th>{ar ? "نوع الحساب / الصلاحية" : "Role"}</th>
                  <th>{ar ? "القسم / المجموعة" : "Department"}</th>
                  <th>{ar ? "المندوب / العميل المرتبط" : "Linked Entity"}</th>
                  <th>{ar ? "المميزات الظاهرة" : "Visible Features"}</th>
                  <th>{ar ? "الحالة" : "Status"}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.name}</strong>
                    </td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        className="form-input"
                        value={u.role}
                        onChange={(e) => handleQuickUserUpdate(u, { role: e.target.value })}
                      >
                        {Object.entries(ROLE_LABELS).map(([roleKey, labels]) => (
                          <option key={roleKey} value={roleKey}>
                            {ar ? labels.ar : labels.en}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        className="form-input"
                        value={u.roleId?._id || u.roleId?.id || (typeof u.roleId === "string" ? u.roleId : "") || ""}
                        onChange={(e) => handleQuickUserUpdate(u, { roleId: e.target.value || null })}
                      >
                        <option value="">{ar ? "— افتراضي —" : "— Default —"}</option>
                        {roles.map((r) => (
                          <option key={r.id || r._id} value={r.id || r._id}>
                            {ar ? r.nameAr : r.nameEn}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {u.role === "customer"
                        ? u.customerId?.name || (ar ? "عميل مرتبط تلقائياً" : "Linked Customer")
                        : u.representativeId?.nameAr || "—"}
                    </td>
                    <td>
                      {u.role === "admin" ? (
                        <span className="status-badge status-paid">
                          {ar ? "كامل الصلاحيات" : "Full Access"}
                        </span>
                      ) : u.role === "customer" ? (
                        <span style={{ fontSize: "12px", color: "#64748b" }}>
                          {ar ? "بوابة العميل فقط" : "Portal Only"}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="pagination-btn"
                          onClick={() => openUserFeaturesModal(u)}
                        >
                          <AppIcon name="fa-solid fa-sliders" size={14} />
                          <span>
                            {Array.isArray(u.customPermissions) && u.customPermissions.length > 0
                              ? ar
                                ? `مخصص (${u.customPermissions.length})`
                                : `Custom (${u.customPermissions.length})`
                              : ar
                                ? "تخصيص المميزات"
                                : "Customize"}
                          </span>
                        </button>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(u.isActive)}
                        onClick={() => handleQuickUserUpdate(u, { isActive: !u.isActive })}
                        title={
                          u.isActive
                            ? ar ? "اضغط لإيقاف الحساب" : "Click to disable"
                            : ar ? "اضغط لتفعيل الحساب" : "Click to enable"
                        }
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          border: "none",
                          background: "transparent",
                          padding: "4px 6px",
                          cursor: "pointer",
                        }}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            position: "relative",
                            width: 38,
                            height: 22,
                            borderRadius: 999,
                            background: u.isActive ? "#10b981" : "#cbd5e1",
                            transition: "background 0.2s ease",
                            display: "inline-block",
                            flexShrink: 0,
                          }}
                        >
                          <span
                            style={{
                              position: "absolute",
                              top: 3,
                              insetInlineStart: u.isActive ? 19 : 3,
                              width: 16,
                              height: 16,
                              borderRadius: "50%",
                              background: "#ffffff",
                              boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                              transition: "inset-inline-start 0.2s ease",
                            }}
                          />
                        </span>
                        <span
                          style={{
                            fontSize: 12.5,
                            fontWeight: 700,
                            color: u.isActive ? "#047857" : "#64748b",
                          }}
                        >
                          {u.isActive ? (ar ? "نشط" : "Active") : ar ? "موقوف" : "Disabled"}
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab !== "users" && (
        <>
          <form
            onSubmit={submit}
            className="panel"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: 12,
              marginBottom: 16,
            }}
          >
            <label className="customer-form-group">
              <span>{ar ? "الكود" : "Code"}</span>
              <input
                type="text"
                value={form.code || ""}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                required
              />
            </label>

            <label className="customer-form-group">
              <span>{ar ? "الاسم" : "Name"}</span>
              <input
                type="text"
                value={form.nameAr || ""}
                onChange={(e) => setForm((p) => ({ ...p, nameAr: e.target.value }))}
                required
              />
            </label>

            {tab === "employees" ? (
              <>
                <label className="customer-form-group">
                  <span>{ar ? "الرقم القومي (14 رقم)" : "National ID"}</span>
                  <input
                    type="text"
                    value={form.nationalId || ""}
                    onChange={(e) => setForm((p) => ({ ...p, nationalId: e.target.value }))}
                    required
                  />
                </label>
                <label className="customer-form-group">
                  <span>{ar ? "المسمى الوظيفي" : "Job Title"}</span>
                  <input
                    type="text"
                    value={form.jobTitle || ""}
                    onChange={(e) => setForm((p) => ({ ...p, jobTitle: e.target.value }))}
                  />
                </label>
                <label className="customer-form-group">
                  <span>{ar ? "الراتب الأساسي" : "Basic Salary"}</span>
                  <input
                    type="number"
                    value={form.basicSalary || ""}
                    onChange={(e) => setForm((p) => ({ ...p, basicSalary: e.target.value }))}
                  />
                </label>
              </>
            ) : (
              <>
                <label className="customer-form-group">
                  <span>{ar ? "رقم الهاتف" : "Phone"}</span>
                  <input
                    type="text"
                    value={form.phone || ""}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                </label>
                <label className="customer-form-group">
                  <span>{ar ? "البريد الإلكتروني" : "Email"}</span>
                  <input
                    type="email"
                    value={form.email || ""}
                    onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  />
                </label>
              </>
            )}

            <button type="submit" className="primary-btn" style={{ alignSelf: "end" }}>
              {ar ? "إضافة" : "Add"}
            </button>
          </form>

          <div className="table-wrapper panel">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{ar ? "الكود" : "Code"}</th>
                  <th>{ar ? "الاسم" : "Name"}</th>
                  <th>{ar ? "التفاصيل" : "Details"}</th>
                </tr>
              </thead>
              <tbody>
                {(tab === "suppliers"
                  ? suppliers
                  : tab === "employees"
                    ? employees
                    : representatives
                ).map((row) => (
                  <tr key={row.id}>
                    <td>{row.code || row.employeeCode || "-"}</td>
                    <td>{row.nameAr || row.name || "-"}</td>
                    <td>{row.phone || row.email || row.jobTitle || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {editingUserFeatures && (
        <div
          className="modal-overlay"
          onClick={() => !savingUserFeatures && setEditingUserFeatures(null)}
        >
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "620px", width: "95%", maxHeight: "88vh", overflowY: "auto" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0 }}>
                  {ar
                    ? `تخصيص المميزات الظاهرة: ${editingUserFeatures.name}`
                    : `Customize Features: ${editingUserFeatures.name}`}
                </h3>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "#64748b" }}>
                  {ar
                    ? "اختر المميزات التي تريد إظهارها لهذا الحساب فقط. لو تركت الكل فارغاً سيستخدم صلاحيات الدور الافتراضية."
                    : "Choose which features appear for this account. Leaving all unchecked uses role defaults."}
                </p>
              </div>
              <button
                type="button"
                className="pagination-btn"
                onClick={() => setEditingUserFeatures(null)}
                aria-label={ar ? "إغلاق" : "Close"}
              >
                <AppIcon name="fa-solid fa-xmark" size={16} />
              </button>
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
              <button
                type="button"
                className="pagination-btn"
                onClick={() =>
                  setEditingUserFeatures((prev) => ({
                    ...prev,
                    selectedPerms: [...BASIC_PRESET_PERMS],
                  }))
                }
              >
                {ar ? "الأساسيات فقط" : "Basics Only"}
              </button>
              <button
                type="button"
                className="pagination-btn"
                onClick={() =>
                  setEditingUserFeatures((prev) => ({
                    ...prev,
                    selectedPerms: [],
                  }))
                }
              >
                {ar ? "إعادة للوضع الافتراضي" : "Reset to Role Default"}
              </button>
            </div>

            <div style={{ display: "grid", gap: 12 }}>
              {FEATURE_GROUPS.map((group) => (
                <div
                  key={group.id}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: 10,
                    padding: 12,
                    background: "#f8fafc",
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 8, color: "#0f172a" }}>
                    {ar ? group.ar : group.en}
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                      gap: 8,
                    }}
                  >
                    {group.items.map((item) => {
                      const checked = item.perms.every((p) =>
                        editingUserFeatures.selectedPerms.includes(p)
                      );
                      return (
                        <label
                          key={item.key}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            padding: "8px 10px",
                            borderRadius: 8,
                            border: `1px solid ${checked ? "#2563eb" : "#e2e8f0"}`,
                            background: checked ? "#eff6ff" : "#ffffff",
                            cursor: "pointer",
                            fontSize: 13,
                            fontWeight: 600,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleUserFeature(item.perms)}
                          />
                          <span>{ar ? item.ar : item.en}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button
                type="button"
                className="pagination-btn"
                onClick={() => setEditingUserFeatures(null)}
                disabled={savingUserFeatures}
              >
                {ar ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={saveUserFeatures}
                disabled={savingUserFeatures}
              >
                {savingUserFeatures
                  ? ar ? "جاري الحفظ..." : "Saving..."
                  : ar ? "حفظ المميزات" : "Save Features"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
