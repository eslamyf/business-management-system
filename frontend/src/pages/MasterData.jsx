import { useEffect, useState } from "react";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";

export default function MasterData() {
  const { language } = useLanguage();
  const ar = language === "ar";
  const toast = useToast();
  const [tab, setTab] = useState("suppliers");
  const [suppliers, setSuppliers] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [representatives, setRepresentatives] = useState([]);
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissionCatalog, setPermissionCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({});

  async function reload() {
    const [supplierRes, employeeRes, representativeRes, userRes, roleRes] = await Promise.all([
      api.get("/purchasing/suppliers"),
      api.get("/hr/employees"),
      api.get("/org/representatives"),
      api.get("/org/users"),
      api.get("/org/roles"),
    ]);
    setSuppliers(supplierRes.data || []);
    setEmployees(employeeRes.data || []);
    setRepresentatives(representativeRes.data || []);
    setUsers(userRes.data?.users || []);
    setRoles(roleRes.data?.roles || []);
    setPermissionCatalog(roleRes.data?.permissionCatalog || []);
  }

  useEffect(() => {
    let active = true;
    reload().finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function submit(e) {
    e.preventDefault();
    try {
      if (tab === "suppliers") {
        await api.post("/purchasing/suppliers", { code: form.code, nameAr: form.nameAr, phone: form.phone, email: form.email });
      } else if (tab === "employees") {
        await api.post("/hr/employees", {
          employeeCode: form.code,
          nameAr: form.nameAr,
          nationalId: form.nationalId,
          jobTitle: form.jobTitle,
          basicSalary: Number(form.basicSalary || 0),
        });
      } else if (tab === "representatives") {
        await api.post("/org/representatives", { code: form.code, nameAr: form.nameAr, phone: form.phone, email: form.email });
      } else if (tab === "users") {
        await api.post("/org/users", {
          name: form.nameAr,
          email: form.email,
          password: form.password,
          role: form.role || "staff",
          roleId: form.roleId || null,
          representativeId: form.representativeId || null,
        });
      }
      toast.success(ar ? "تم الحفظ بنجاح" : "Saved successfully");
      setForm({});
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar));
    }
  }

  const rows =
    tab === "suppliers" ? suppliers :
    tab === "employees" ? employees :
    tab === "representatives" ? representatives : users;

  if (loading) return <div className="fullpage-loader">{ar ? "جاري التحميل..." : "Loading..."}</div>;

  return (
    <div className="page-container" dir={ar ? "rtl" : "ltr"}>
      <div className="page-header">
        <h1 className="page-title">{ar ? "البيانات الأساسية والمستخدمون والصلاحيات" : "Master Data, Users & Permissions"}</h1>
      </div>
      <div className="tabs-bar" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {[
          ["suppliers", ar ? "الموردون" : "Suppliers"],
          ["employees", ar ? "الموظفون" : "Employees"],
          ["representatives", ar ? "المناديب" : "Representatives"],
          ["users", ar ? "مجموعات العمل والمستخدمون والصلاحيات" : "Teams, Users & Permissions"],
        ].map(([id, label]) => (
          <button key={id} type="button" className={tab === id ? "primary-btn" : "secondary-btn"} onClick={() => { setTab(id); setForm({}); }}>
            {label}
          </button>
        ))}
      </div>

      {tab === "users" ? (
        <section className="panel">
          <h3>{ar ? "مجموعات العمل والأدوار" : "Work groups and roles"}</h3>
          <div className="table-wrapper">
            <table className="data-table">
              <thead><tr><th>{ar ? "المجموعة" : "Group"}</th><th>{ar ? "الصلاحيات" : "Permissions"}</th></tr></thead>
              <tbody>
                {roles.map((role) => <tr key={role.id}><td>{ar ? role.nameAr : role.nameEn}</td><td>{(role.permissions || []).length}</td></tr>)}
              </tbody>
            </table>
          </div>
          <p>{ar ? "الصلاحيات المتاحة:" : "Available permissions:"} {(permissionCatalog || []).join("، ")}</p>
        </section>
      ) : null}

      <form onSubmit={submit} className="panel" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12, marginBottom: 16 }}>
        {(tab === "users"
          ? ["nameAr", "email", "password", "role", "roleId", "representativeId"]
          : tab === "employees"
          ? ["code", "nameAr", "nationalId", "jobTitle", "basicSalary"]
          : ["code", "nameAr", "phone", "email"]
        ).map((field) => (
          <label key={field} className="customer-form-group">
            <span>{field}</span>
            {field === "role" ? (
              <select value={form.role || "staff"} onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}>
                <option value="admin">الإدارة</option>
                <option value="manager">الحسابات</option>
                <option value="cashier">الكاشير</option>
                <option value="staff">المستخدمون</option>
              </select>
            ) : (
              <input
                type={field === "password" ? "password" : field === "email" ? "email" : field === "basicSalary" ? "number" : "text"}
                value={form[field] || ""}
                onChange={(e) => setForm((p) => ({ ...p, [field]: e.target.value }))}
                required={["nameAr", "code", "nationalId", "email", "password"].includes(field)}
              />
            )}
          </label>
        ))}
        {tab === "users" && (
          <>
            <label className="customer-form-group"><span>{ar ? "مجموعة العمل" : "Role"}</span>
              <select value={form.roleId || ""} onChange={(e) => setForm((p) => ({ ...p, roleId: e.target.value }))}>
                <option value="">-</option>
                {roles.map((role) => <option key={role.id} value={role.id}>{ar ? role.nameAr : role.nameEn}</option>)}
              </select>
            </label>
            <label className="customer-form-group"><span>{ar ? "المندوب" : "Representative"}</span>
              <select value={form.representativeId || ""} onChange={(e) => setForm((p) => ({ ...p, representativeId: e.target.value }))}>
                <option value="">-</option>
                {representatives.map((item) => <option key={item.id} value={item.id}>{item.nameAr}</option>)}
              </select>
            </label>
          </>
        )}
        <button type="submit" className="primary-btn" style={{ alignSelf: "end" }}>{ar ? "إضافة" : "Add"}</button>
      </form>

      <div className="table-wrapper panel">
        <table className="data-table">
          <thead><tr><th>{ar ? "الكود" : "Code"}</th><th>{ar ? "الاسم" : "Name"}</th><th>{ar ? "تفاصيل" : "Details"}</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.code || row.employeeCode || "-"}</td>
                <td>{row.nameAr || row.name || "-"}</td>
                <td>{row.email || row.phone || row.jobTitle || row.role || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
