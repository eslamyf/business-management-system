import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/authContext";
import { useData } from "../context/dataContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { hasUserPermission, ROLE_LABELS } from "../utils/permissions";

export default function Settings() {
  const { user, updateProfile } = useAuth();
  const { settings, updateSettings } = useData();
  const { language } = useLanguage();
  const { showToast } = useToast();
  const ar = language === "ar";
  const canEditCompany = hasUserPermission(user, "settings.company.manage");
  const canManageUsers = hasUserPermission(user, "org.roles.manage");
  const roleLabel = ROLE_LABELS[user?.role]?.[ar ? "ar" : "en"] || user?.role || "";

  const [managedUsers, setManagedUsers] = useState([]);
  const [newAccount, setNewAccount] = useState({ name: "", email: "", password: "", companyName: "", role: "customer" });
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");
  const [resettingPwd, setResettingPwd] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingUser, setDeletingUser] = useState(false);

  const loadManagedUsers = useCallback(async () => {
    if (!canManageUsers) return;
    try {
      const { data } = await api.get("/org/users");
      setManagedUsers(data?.users || []);
    } catch {
      // Non-blocking in settings
    }
  }, [canManageUsers]);

  useEffect(() => {
    if (!canManageUsers) return undefined;
    let active = true;
    api
      .get("/org/users")
      .then(({ data }) => {
        if (active) setManagedUsers(data?.users || []);
      })
      .catch(() => {
        // Non-blocking in settings
      });
    return () => {
      active = false;
    };
  }, [canManageUsers]);

  async function handleCreateAccount(e) {
    e.preventDefault();
    const isCompanyType = newAccount.role === "company";
    if (isCompanyType && !newAccount.companyName.trim()) {
      showToast(
        ar ? "يرجى إدخال اسم الشركة لهذا الحساب." : "Please enter the company name.",
        "error"
      );
      return;
    }
    const mappedRole =
      newAccount.role === "accountant"
        ? "manager"
        : newAccount.role === "company"
          ? "customer"
          : newAccount.role;

    setCreatingAccount(true);
    try {
      await api.post("/org/users", {
        name: newAccount.name.trim(),
        email: newAccount.email.trim(),
        password: newAccount.password,
        companyName: isCompanyType ? newAccount.companyName.trim() : "",
        role: mappedRole,
        ...(newAccount.role === "accountant"
          ? {
              customPermissions: [
                "accounting.coa.view",
                "accounting.journals.view",
                "accounting.journals.create",
                "accounting.journals.post",
                "accounting.reports.view",
                "treasury.vouchers.view",
                "treasury.vouchers.create",
                "treasury.vouchers.post",
                "expenses.view",
                "expenses.manage",
              ],
            }
          : {}),
      });
      setNewAccount({ name: "", email: "", password: "", companyName: "", role: "customer" });
      showToast(ar ? "تم إنشاء الحساب بنجاح" : "Account created successfully", "success");
      await loadManagedUsers();
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر إنشاء الحساب.", "Failed to create account."), "error");
    } finally {
      setCreatingAccount(false);
    }
  }

  async function handleAdminResetPassword(e) {
    e.preventDefault();
    if (!resetTarget || resetPasswordVal.length < 6) return;
    setResettingPwd(true);
    try {
      await api.put(`/org/users/${resetTarget.id}`, { password: resetPasswordVal });
      showToast(
        ar
          ? `تم تغيير كلمة المرور لحساب ${resetTarget.name} بنجاح`
          : `Password reset for ${resetTarget.name}`,
        "success"
      );
      setResetTarget(null);
      setResetPasswordVal("");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر تغيير كلمة المرور.", "Failed to reset password."), "error");
    } finally {
      setResettingPwd(false);
    }
  }

  async function handleConfirmDeleteUser() {
    if (!deleteTarget) return;
    setDeletingUser(true);
    try {
      await api.delete(`/org/users/${deleteTarget.id}`);
      showToast(
        ar ? `تم حذف حساب ${deleteTarget.name} بنجاح` : `Deleted account ${deleteTarget.name}`,
        "success"
      );
      setDeleteTarget(null);
      await loadManagedUsers();
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حذف الحساب.", "Failed to delete account."), "error");
    } finally {
      setDeletingUser(false);
    }
  }

  const [profileForm, setProfileForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    address: user?.address || "",
    currentPassword: "",
    newPassword: "",
  });

  const [companyForm, setCompanyForm] = useState(() => ({
    companyName: settings?.companyName || "هايبر الرائد",
    companyNameEn: settings?.companyNameEn || "HYPER ELRAED",
    slogan: settings?.slogan || "",
    currency: settings?.currency || "EGP",
    lowStockThreshold: String(settings?.lowStockThreshold ?? 5),
    taxRate: String(settings?.taxRate ?? 0),
  }));

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingCompany, setSavingCompany] = useState(false);

  async function handleProfileSubmit(e) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const payload = {
        name: profileForm.name.trim(),
        phone: profileForm.phone.trim(),
        address: profileForm.address.trim(),
      };
      if (profileForm.newPassword) {
        payload.currentPassword = profileForm.currentPassword;
        payload.newPassword = profileForm.newPassword;
      }
      await updateProfile(payload);
      setProfileForm((prev) => ({ ...prev, currentPassword: "", newPassword: "" }));
      showToast(ar ? "تم تحديث الملف الشخصي بنجاح" : "Profile updated successfully", "success");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر تحديث الملف الشخصي.", "Failed to update profile."), "error");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleCompanySubmit(e) {
    e.preventDefault();
    setSavingCompany(true);
    try {
      await updateSettings({
        companyName: companyForm.companyName.trim(),
        companyNameEn: companyForm.companyNameEn.trim(),
        slogan: companyForm.slogan.trim(),
        currency: companyForm.currency,
        lowStockThreshold: Number(companyForm.lowStockThreshold),
        taxRate: Number(companyForm.taxRate),
      });
      showToast(ar ? "تم حفظ إعدادات النظام بنجاح" : "System settings saved successfully", "success");
    } catch (err) {
      showToast(getLocalizedError(err, ar, "تعذر حفظ الإعدادات.", "Failed to save settings."), "error");
    } finally {
      setSavingCompany(false);
    }
  }

  return (
    <div className="settings-page">
      <div className="page-heading">
        <div>
          <span className="dashboard-eyebrow">
            {canEditCompany
              ? ar ? "تفضيلات النظام" : "SYSTEM PREFERENCES"
              : ar ? "إعدادات الحساب الشخصي" : "PERSONAL ACCOUNT"}
          </span>
          <h1>
            {canEditCompany
              ? ar ? "الإعدادات" : "Settings"
              : ar ? "ملفي الشخصي والأمان" : "My Profile & Security"}
          </h1>
          <p>
            {canEditCompany
              ? ar
                ? "إدارة حسابك الشخصي وإعدادات النشاط التجاري."
                : "Manage your personal account and business configuration."
              : ar
                ? "تحديث بياناتك الشخصية وتأمين كلمة المرور الخاصة بحسابك."
                : "Update your personal details and change your account password."}
          </p>
        </div>
      </div>

      <div className={canEditCompany ? "settings-grid" : ""} style={canEditCompany ? undefined : { maxWidth: "680px" }}>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h3>{ar ? "الملف الشخصي والأمان" : "Profile & Security"}</h3>
              <p>
                {ar
                  ? `الصلاحية الحالية: ${roleLabel} · ${user?.email || ""}`
                  : `Assigned Role: ${roleLabel} · ${user?.email || ""}`}
              </p>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} className="settings-form">
            <div className="customer-form-group">
              <label>{ar ? "الاسم بالكامل" : "Full Name"}</label>
              <input
                value={profileForm.name}
                onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                required
              />
            </div>

            <div className="product-form-row">
              <div className="customer-form-group">
                <label>{ar ? "رقم الهاتف" : "Phone Number"}</label>
                <input
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="010xxxxxxxx"
                />
              </div>

              <div className="customer-form-group">
                <label>{ar ? "العنوان" : "Address"}</label>
                <input
                  value={profileForm.address}
                  onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
                />
              </div>
            </div>

            <div className="customer-form-group">
              <label>{ar ? "كلمة المرور الحالية (لتغييرها)" : "Current Password (to change)"}</label>
              <input
                type="password"
                autoComplete="current-password"
                value={profileForm.currentPassword}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, currentPassword: e.target.value }))
                }
              />
            </div>

            <div className="customer-form-group">
              <label>{ar ? "كلمة المرور الجديدة" : "New Password"}</label>
              <input
                type="password"
                autoComplete="new-password"
                minLength={6}
                value={profileForm.newPassword}
                onChange={(e) => setProfileForm((p) => ({ ...p, newPassword: e.target.value }))}
              />
            </div>

            <button type="submit" className="primary-btn" disabled={savingProfile}>
              <AppIcon name="fa-solid fa-floppy-disk" size={15} />
              <span>
                {savingProfile
                  ? ar ? "جاري الحفظ..." : "Saving..."
                  : ar ? "حفظ الملف الشخصي" : "Save Profile"}
              </span>
            </button>
          </form>
        </section>

        {canEditCompany && (
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h3>{ar ? "إعدادات النشاط التجاري" : "Business Settings"}</h3>
                <p>
                  {ar
                    ? "تعديل بيانات الشركة وحد التنبيه للمخزون المنخفض."
                    : "Configure company info and low-stock alert threshold."}
                </p>
              </div>
            </div>

            <form onSubmit={handleCompanySubmit} className="settings-form">
              <div className="customer-form-group">
                <label>{ar ? "اسم النشاط (عربي)" : "Company Name (Arabic)"}</label>
                <input
                  value={companyForm.companyName}
                  onChange={(e) => setCompanyForm((p) => ({ ...p, companyName: e.target.value }))}
                  required
                />
              </div>

              <div className="customer-form-group">
                <label>{ar ? "اسم النشاط (إنجليزي)" : "Company Name (English)"}</label>
                <input
                  value={companyForm.companyNameEn}
                  onChange={(e) => setCompanyForm((p) => ({ ...p, companyNameEn: e.target.value }))}
                  required
                />
              </div>

              <div className="customer-form-group">
                <label>{ar ? "الشعار النصي" : "Slogan"}</label>
                <input
                  value={companyForm.slogan}
                  onChange={(e) => setCompanyForm((p) => ({ ...p, slogan: e.target.value }))}
                />
              </div>

              <div className="product-form-row">
                <div className="customer-form-group">
                  <label>{ar ? "العملة" : "Currency"}</label>
                  <select
                    value={companyForm.currency}
                    onChange={(e) => setCompanyForm((p) => ({ ...p, currency: e.target.value }))}
                  >
                    <option value="EGP">EGP</option>
                    <option value="USD">USD</option>
                    <option value="SAR">SAR</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>

                <div className="customer-form-group">
                  <label>{ar ? "حد المخزون المنخفض" : "Low Stock Threshold"}</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={companyForm.lowStockThreshold}
                    onChange={(e) =>
                      setCompanyForm((p) => ({ ...p, lowStockThreshold: e.target.value }))
                    }
                  />
                </div>
              </div>

              <button type="submit" className="primary-btn" disabled={savingCompany}>
                <AppIcon name="fa-solid fa-check" size={15} />
                <span>
                  {savingCompany
                    ? ar ? "جاري الحفظ..." : "Saving..."
                    : ar ? "حفظ الإعدادات" : "Save Settings"}
                </span>
              </button>
            </form>
          </section>
        )}
      </div>

      {canManageUsers && (
        <section className="panel" style={{ marginTop: 20 }}>
          <div className="panel-heading" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
            <div>
              <h3>{ar ? "إدارة الحسابات وإعادة تعيين كلمات المرور" : "Accounts & Password Recovery"}</h3>
              <p>
                {ar
                  ? "أضف حساباً جديداً لأي موظف أو عميل بكلمة مرور مؤقتة، أو غيّر كلمة مرور أي مستخدم نسيها فوراً."
                  : "Create employee/customer accounts with a temporary password or reset forgotten passwords immediately."}
              </p>
            </div>
            <Link to="/master-data" className="pagination-btn" style={{ textDecoration: "none" }}>
              <AppIcon name="fa-solid fa-sliders" size={14} />
              <span>{ar ? "تخصيص المميزات والصلاحيات" : "Customize Features & Roles"}</span>
            </Link>
          </div>

          <form
            onSubmit={handleCreateAccount}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 12,
              marginBottom: 18,
              alignItems: "end",
            }}
          >
            <div className="customer-form-group" style={{ margin: 0 }}>
              <label>{ar ? "الاسم بالكامل" : "Full Name"}</label>
              <input
                value={newAccount.name}
                onChange={(e) => setNewAccount((p) => ({ ...p, name: e.target.value }))}
                placeholder={ar ? "اسم الموظف أو العميل" : "Name"}
                required
              />
            </div>

            <div className="customer-form-group" style={{ margin: 0 }}>
              <label>{ar ? "البريد الإلكتروني" : "Email"}</label>
              <input
                type="email"
                value={newAccount.email}
                onChange={(e) => setNewAccount((p) => ({ ...p, email: e.target.value }))}
                placeholder="name@company.com"
                required
              />
            </div>

            <div className="customer-form-group" style={{ margin: 0 }}>
              <label>{ar ? "كلمة المرور المؤقتة" : "Temp Password"}</label>
              <input
                type="password"
                minLength={6}
                value={newAccount.password}
                onChange={(e) => setNewAccount((p) => ({ ...p, password: e.target.value }))}
                placeholder="6+ chars"
                required
              />
            </div>

            <div className="customer-form-group" style={{ margin: 0 }}>
              <label>{ar ? "نوع الحساب" : "Account Type"}</label>
              <select
                value={newAccount.role}
                onChange={(e) => setNewAccount((p) => ({ ...p, role: e.target.value }))}
              >
                <option value="customer">{ar ? "عميل (فرد)" : "Customer (Individual)"}</option>
                <option value="company">{ar ? "حساب شركة" : "Company Account"}</option>
                <option value="staff">{ar ? "موظف" : "Staff"}</option>
                <option value="cashier">{ar ? "كاشير" : "Cashier"}</option>
                <option value="accountant">{ar ? "محاسب" : "Accountant"}</option>
                <option value="manager">{ar ? "مدير" : "Manager"}</option>
                <option value="admin">{ar ? "مدير النظام (أدمن)" : "Admin"}</option>
              </select>
            </div>

            {newAccount.role === "company" && (
              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "اسم الشركة *" : "Company Name *"}</label>
                <input
                  value={newAccount.companyName}
                  onChange={(e) => setNewAccount((p) => ({ ...p, companyName: e.target.value }))}
                  placeholder={ar ? "مثال: شركة النور للتجارة" : "e.g. Al-Noor Trading"}
                  required
                />
              </div>
            )}

            <button type="submit" className="primary-btn" disabled={creatingAccount}>
              <AppIcon name="fa-solid fa-user-plus" size={15} />
              <span>{creatingAccount ? (ar ? "جاري الإضافة..." : "Adding...") : ar ? "إضافة حساب" : "Add Account"}</span>
            </button>
          </form>

          {resetTarget && (
            <form
              onSubmit={handleAdminResetPassword}
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 10,
                alignItems: "center",
                padding: 12,
                marginBottom: 14,
                borderRadius: 10,
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
              }}
            >
              <strong style={{ fontSize: 13 }}>
                {ar
                  ? `تعيين كلمة مرور جديدة لـ ${resetTarget.name} (${resetTarget.email}):`
                  : `New password for ${resetTarget.name}:`}
              </strong>
              <input
                type="password"
                minLength={6}
                required
                className="form-input"
                style={{ maxWidth: 220, background: "#fff" }}
                placeholder={ar ? "كلمة المرور الجديدة (6+ أحرف)" : "New password (6+ chars)"}
                value={resetPasswordVal}
                onChange={(e) => setResetPasswordVal(e.target.value)}
              />
              <button type="submit" className="primary-btn" disabled={resettingPwd || resetPasswordVal.length < 6}>
                {resettingPwd ? (ar ? "جاري التحديث..." : "Saving...") : ar ? "تأكيد التغيير" : "Save Password"}
              </button>
              <button
                type="button"
                className="pagination-btn"
                onClick={() => {
                  setResetTarget(null);
                  setResetPasswordVal("");
                }}
              >
                {ar ? "إلغاء" : "Cancel"}
              </button>
            </form>
          )}

          {deleteTarget && (
            <div
              role="alertdialog"
              aria-label={ar ? "تأكيد حذف الحساب" : "Confirm account deletion"}
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 10,
                alignItems: "center",
                justifyContent: "space-between",
                padding: 12,
                marginBottom: 14,
                borderRadius: 10,
                background: "#fef2f2",
                border: "1px solid #fecaca",
              }}
            >
              <strong style={{ fontSize: 13, color: "#991b1b" }}>
                {ar
                  ? `هل أنت متأكد من حذف حساب "${deleteTarget.name}" (${deleteTarget.email}) نهائياً؟`
                  : `Permanently delete account "${deleteTarget.name}" (${deleteTarget.email})?`}
              </strong>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  onClick={handleConfirmDeleteUser}
                  disabled={deletingUser}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    border: "none",
                    background: "#dc2626",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  {deletingUser ? (ar ? "جاري الحذف..." : "Deleting...") : ar ? "نعم، احذف الحساب" : "Yes, Delete"}
                </button>
                <button
                  type="button"
                  className="pagination-btn"
                  onClick={() => setDeleteTarget(null)}
                  disabled={deletingUser}
                >
                  {ar ? "إلغاء" : "Cancel"}
                </button>
              </div>
            </div>
          )}

          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{ar ? "الاسم" : "Name"}</th>
                  <th>{ar ? "الشركة" : "Company"}</th>
                  <th>{ar ? "البريد الإلكتروني" : "Email"}</th>
                  <th>{ar ? "الدور" : "Role"}</th>
                  <th>{ar ? "الحالة" : "Status"}</th>
                  <th>{ar ? "إجراء" : "Action"}</th>
                </tr>
              </thead>
              <tbody>
                {managedUsers.map((u, idx) => (
                  <tr key={u.id || u._id || `usr-${idx}`}>
                    <td><strong>{u.name}</strong></td>
                    <td>{u.companyName || "—"}</td>
                    <td>{u.email}</td>
                    <td>{ROLE_LABELS[u.role]?.[ar ? "ar" : "en"] || u.role}</td>
                    <td>
                      <span className={`status-badge ${u.isActive ? "status-paid" : "status-pending"}`}>
                        {u.isActive ? (ar ? "نشط" : "Active") : ar ? "موقوف" : "Disabled"}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="pagination-btn"
                          onClick={() => {
                            setDeleteTarget(null);
                            setResetTarget({ id: u.id || u._id, name: u.name, email: u.email });
                            setResetPasswordVal("");
                          }}
                        >
                          <AppIcon name="fa-solid fa-key" size={13} />
                          <span>{ar ? "تغيير كلمة المرور" : "Reset Password"}</span>
                        </button>
                        {String(u.id || u._id) !== String(user?.id || user?._id) && (
                          <button
                            type="button"
                            className="pagination-btn"
                            style={{ color: "#dc2626", borderColor: "#fecaca" }}
                            onClick={() => {
                              setResetTarget(null);
                              setDeleteTarget({ id: u.id || u._id, name: u.name, email: u.email });
                            }}
                          >
                            <AppIcon name="fa-solid fa-trash" size={13} />
                            <span>{ar ? "حذف" : "Delete"}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
