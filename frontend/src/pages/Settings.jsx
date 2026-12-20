import AppIcon from "../components/AppIcon";
import { useState } from "react";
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
  const roleLabel = ROLE_LABELS[user?.role]?.[ar ? "ar" : "en"] || user?.role || "";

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
    </div>
  );
}
