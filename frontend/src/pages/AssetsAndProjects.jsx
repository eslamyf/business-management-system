import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useState } from "react";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";
import ExportMenu from "../components/ExportMenu";

export default function AssetsAndProjects() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("assets");
  const [loading, setLoading] = useState(true);
  const [assets, setAssets] = useState([]);
  const [projects, setProjects] = useState([]);
  const [billings, setBillings] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [showAssetModal, setShowAssetModal] = useState(false);
  const [assetForm, setAssetForm] = useState({
    assetCode: "",
    nameAr: "",
    category: "MACHINERY",
    acquisitionDate: new Date().toISOString().slice(0, 10),
    acquisitionCost: "",
    salvageValue: 0,
    usefulLifeMonths: 60,
    depreciationMethod: "STRAIGHT_LINE",
  });

  const [showProjectModal, setShowProjectModal] = useState(false);
  const [projForm, setProjForm] = useState({
    code: "",
    nameAr: "",
    customerName: "",
    contractValue: "",
    retentionRate: 5,
    whtRate: 1,
    vatRate: 14,
  });

  const [billingForm, setBillingForm] = useState({
    projectId: "",
    workValue: "",
    completionPercentage: 25,
    billingType: "INTERIM",
  });

  const fetchAll = useCallback(async () => {
    const [aRes, pRes] = await Promise.all([
      api.get("/assets-projects/assets"),
      api.get("/assets-projects/projects"),
    ]);
    return {
      assets: aRes.data || [],
      projects: pRes.data?.projects || [],
      billings: pRes.data?.billings || [],
    };
  }, []);

  const reloadAll = useCallback(async () => {
    try {
      const data = await fetchAll();
      setAssets(data.assets);
      setProjects(data.projects);
      setBillings(data.billings);
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  }, [fetchAll, isArabic, toast]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setAssets(data.assets);
        setProjects(data.projects);
        setBillings(data.billings);
        if (data.projects.length > 0) {
          setBillingForm((p) => (p.projectId ? p : { ...p, projectId: data.projects[0].id }));
        }
      })
      .catch((err) => {
        if (active) toast.error(getLocalizedError(err, isArabic));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll, isArabic, toast]);

  const handleAddAsset = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/assets-projects/assets", {
        ...assetForm,
        acquisitionCost: Number(assetForm.acquisitionCost),
        salvageValue: Number(assetForm.salvageValue) || 0,
        usefulLifeMonths: Number(assetForm.usefulLifeMonths),
      });
      toast.success(isArabic ? "تمت إضافة الأصل الثابت بنجاح" : "Fixed asset created");
      setShowAssetModal(false);
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunDepreciation = async () => {
    setSubmitting(true);
    try {
      const { data } = await api.post("/assets-projects/assets/depreciate", {
        year: new Date().getFullYear(),
        month: new Date().getMonth() + 1,
      });
      toast.success(
        isArabic
          ? `تم تشغيل الإهلاك الشهري لعدد ${data.count} أصل بإجمالي ${data.totalDepreciation} ج.م`
          : `Depreciated ${data.count} assets (${data.totalDepreciation} EGP)`
      );
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddProject = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/assets-projects/projects", {
        ...projForm,
        contractValue: Number(projForm.contractValue),
        retentionRate: Number(projForm.retentionRate) || 0,
        whtRate: Number(projForm.whtRate) || 0,
        vatRate: Number(projForm.vatRate) || 0,
      });
      toast.success(isArabic ? "تمت إضافة المشروع بنجاح" : "Project created");
      setShowProjectModal(false);
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateBilling = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/assets-projects/progress-billings", {
        ...billingForm,
        workValue: Number(billingForm.workValue),
        completionPercentage: Number(billingForm.completionPercentage) || 0,
      });
      toast.success(isArabic ? "تم إصدار المستخلص وترحيل القيد والمحتجز بنجاح" : "Progress billing posted");
      setBillingForm((p) => ({ ...p, workValue: "" }));
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="fullpage-loader" role="status">
        <AppIcon name="fa-solid fa-spinner fa-spin" size={15} />
        <span>{isArabic ? "جاري تحميل الأصول والمشاريع..." : "Loading Assets & Projects..."}</span>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 className="page-title">{isArabic ? "الأصول الثابتة والمشاريع والمستخلصات" : "Fixed Assets & Contracting Projects"}</h1>
          <p className="page-subtitle">
            {isArabic
              ? "سجل الأصول الثابتة والإهلاك الشهري الآلي + عقود المقاولات والمستخلصات بمحتجز ضمان الأعمال"
              : "Fixed Assets Registry, Automated Depreciation, Contracting Projects & Progress Billing with Retention"}
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <ExportMenu
            rows={
              activeTab === "assets"
                ? assets.map((a) => ({
                    [isArabic ? "الكود" : "Code"]: a.assetCode,
                    [isArabic ? "الأصل" : "Asset"]: a.nameAr,
                    [isArabic ? "التكلفة" : "Cost"]: a.acquisitionCost,
                    [isArabic ? "مجمع الإهلاك" : "Accum. Dep"]: a.accumulatedDepreciation,
                    [isArabic ? "القيمة الدفترية" : "NBV"]: a.netBookValue,
                    [isArabic ? "الحالة" : "Status"]: a.status,
                  }))
                : billings.map((b) => ({
                    [isArabic ? "المستخلص" : "Cert #"]: b.billingNumber,
                    [isArabic ? "قيمة الأعمال" : "Work Value"]: b.workValue,
                    [isArabic ? "المحتجز" : "Retention"]: b.retentionAmount,
                    [isArabic ? "الضريبة" : "VAT"]: b.vatAmount,
                    [isArabic ? "الصافي" : "Net"]: b.netReceivable,
                  }))
            }
            fileName={`NEXORA-${activeTab}`}
            title={isArabic ? "تقرير الأصول والمشاريع" : "Assets & Projects Report"}
          />
          <button type="button" className="pagination-btn" onClick={() => setShowAssetModal(true)}>+ {isArabic ? "أصل ثابت" : "New Asset"}</button>
          <button type="button" className="pagination-btn" disabled={submitting} onClick={handleRunDepreciation}>{isArabic ? "تشغيل إهلاك الشهر" : "Run Depreciation"}</button>
          <button type="button" className="primary-btn" onClick={() => setShowProjectModal(true)}>+ {isArabic ? "مشروع مقاولات" : "New Project"}</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
        <button type="button" className={activeTab === "assets" ? "primary-btn" : "pagination-btn"} onClick={() => setActiveTab("assets")}>
          <AppIcon name="fa-solid fa-building" size={15} /> {isArabic ? `الأصول الثابتة (${assets.length})` : `Fixed Assets (${assets.length})`}
        </button>
        <button type="button" className={activeTab === "projects" ? "primary-btn" : "pagination-btn"} onClick={() => setActiveTab("projects")}>
          <AppIcon name="fa-solid fa-helmet-safety" size={15} /> {isArabic ? `المشاريع والمستخلصات (${projects.length})` : `Projects & Billings (${projects.length})`}
        </button>
      </div>

      {activeTab === "assets" && (
        <div className="card" style={{ padding: "16px" }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "الكود" : "Code"}</th>
                  <th>{isArabic ? "الأصل" : "Asset"}</th>
                  <th>{isArabic ? "التكلفة" : "Cost"}</th>
                  <th>{isArabic ? "مجمع الإهلاك" : "Accum. Dep"}</th>
                  <th>{isArabic ? "صافي القيمة الدفترية" : "Net Book Value"}</th>
                  <th>{isArabic ? "الحالة" : "Status"}</th>
                </tr>
              </thead>
              <tbody>
                {assets.map((a) => (
                  <tr key={a.id}>
                    <td>{a.assetCode}</td>
                    <td style={{ fontWeight: 600 }}>{a.nameAr}</td>
                    <td>{formatLocalizedMoney(a.acquisitionCost, isArabic, { minDecimals: 2 })}</td>
                    <td>{formatLocalizedMoney(a.accumulatedDepreciation, isArabic, { minDecimals: 2 })}</td>
                    <td style={{ fontWeight: 700 }}>{formatLocalizedMoney(a.netBookValue, isArabic, { minDecimals: 2 })}</td>
                    <td>{a.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "projects" && (
        <div style={{ display: "grid", gap: "16px" }}>
          <div className="card" style={{ padding: "16px" }}>
            <h3 style={{ marginTop: 0 }}>{isArabic ? "إصدار مستخلص مقاولات (جاري / ختامي)" : "Issue Progress Billing"}</h3>
            <form onSubmit={handleCreateBilling} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px", alignItems: "end" }}>
              <div>
                <label>{isArabic ? "المشروع" : "Project"}</label>
                <select className="form-input" required value={billingForm.projectId} onChange={(e) => setBillingForm((p) => ({ ...p, projectId: e.target.value }))}>
                  <option value="">{isArabic ? "اختر المشروع..." : "Select project..."}</option>
                  {projects.map((pr) => <option key={pr.id} value={pr.id}>{pr.code} — {pr.nameAr}</option>)}
                </select>
              </div>
              <div>
                <label>{isArabic ? "قيمة الأعمال المعتمدة" : "Work Value"}</label>
                <input type="number" step="0.01" min="1" required className="form-input" value={billingForm.workValue} onChange={(e) => setBillingForm((p) => ({ ...p, workValue: e.target.value }))} />
              </div>
              <div>
                <label>{isArabic ? "نسبة الإنجاز %" : "Completion %"}</label>
                <input type="number" min="0" max="100" className="form-input" value={billingForm.completionPercentage} onChange={(e) => setBillingForm((p) => ({ ...p, completionPercentage: e.target.value }))} />
              </div>
              <button type="submit" className="primary-btn" disabled={submitting}>{isArabic ? "ترحيل المستخلص" : "Post Billing"}</button>
            </form>
          </div>

          <div className="card" style={{ padding: "16px" }}>
            <h3 style={{ marginTop: 0 }}>{isArabic ? "المستخلصات المرحّلة" : "Posted Progress Billings"}</h3>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{isArabic ? "رقم المستخلص" : "Cert #"}</th>
                    <th>{isArabic ? "المشروع" : "Project"}</th>
                    <th>{isArabic ? "قيمة الأعمال" : "Work Value"}</th>
                    <th>{isArabic ? "محتجز حسن التنفيذ" : "Retention"}</th>
                    <th>{isArabic ? "ض.ق.م" : "VAT"}</th>
                    <th>{isArabic ? "خصم وإضافة" : "WHT"}</th>
                    <th>{isArabic ? "صافي المستحق" : "Net Receivable"}</th>
                  </tr>
                </thead>
                <tbody>
                  {billings.map((b) => (
                    <tr key={b.id}>
                      <td style={{ fontWeight: 600 }}>{b.billingNumber}</td>
                      <td>{b.projectId?.nameAr || "—"}</td>
                      <td>{formatLocalizedMoney(b.workValue, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(b.retentionAmount, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(b.vatAmount, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(b.whtAmount, isArabic, { minDecimals: 2 })}</td>
                      <td style={{ fontWeight: 700 }}>{formatLocalizedMoney(b.netReceivable, isArabic, { minDecimals: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {showAssetModal && (
        <div className="customer-modal-overlay" role="dialog" aria-modal="true">
          <div className="customer-modal-card" style={{ maxWidth: "520px", width: "95%" }}>
            <div className="customer-modal-header">
              <h2>{isArabic ? "إضافة أصل ثابت" : "New Fixed Asset"}</h2>
              <button type="button" className="customer-modal-close" onClick={() => setShowAssetModal(false)}>×</button>
            </div>
            <form onSubmit={handleAddAsset} style={{ padding: "16px", display: "grid", gap: "10px" }}>
              <input className="form-input" placeholder={isArabic ? "كود الأصل (مثال: VEH-001)" : "Code"} required value={assetForm.assetCode} onChange={(e) => setAssetForm((p) => ({ ...p, assetCode: e.target.value }))} />
              <input className="form-input" placeholder={isArabic ? "اسم الأصل" : "Asset Name"} required value={assetForm.nameAr} onChange={(e) => setAssetForm((p) => ({ ...p, nameAr: e.target.value }))} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <input type="number" step="0.01" className="form-input" placeholder={isArabic ? "تكلفة الشراء" : "Cost"} required value={assetForm.acquisitionCost} onChange={(e) => setAssetForm((p) => ({ ...p, acquisitionCost: e.target.value }))} />
                <input type="number" className="form-input" placeholder={isArabic ? "العمر الإنتاجي (بالشهور)" : "Life (Months)"} required value={assetForm.usefulLifeMonths} onChange={(e) => setAssetForm((p) => ({ ...p, usefulLifeMonths: e.target.value }))} />
              </div>
              <button type="submit" className="primary-btn" disabled={submitting}>{isArabic ? "حفظ الأصل" : "Save Asset"}</button>
            </form>
          </div>
        </div>
      )}

      {showProjectModal && (
        <div className="customer-modal-overlay" role="dialog" aria-modal="true">
          <div className="customer-modal-card" style={{ maxWidth: "520px", width: "95%" }}>
            <div className="customer-modal-header">
              <h2>{isArabic ? "إضافة مشروع / عقد مقاولات" : "New Project"}</h2>
              <button type="button" className="customer-modal-close" onClick={() => setShowProjectModal(false)}>×</button>
            </div>
            <form onSubmit={handleAddProject} style={{ padding: "16px", display: "grid", gap: "10px" }}>
              <input className="form-input" placeholder={isArabic ? "كود المشروع (PRJ-01)" : "Code"} required value={projForm.code} onChange={(e) => setProjForm((p) => ({ ...p, code: e.target.value }))} />
              <input className="form-input" placeholder={isArabic ? "اسم المشروع" : "Project Name"} required value={projForm.nameAr} onChange={(e) => setProjForm((p) => ({ ...p, nameAr: e.target.value }))} />
              <input className="form-input" placeholder={isArabic ? "اسم العميل" : "Customer Name"} required value={projForm.customerName} onChange={(e) => setProjForm((p) => ({ ...p, customerName: e.target.value }))} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <input type="number" className="form-input" placeholder={isArabic ? "قيمة العقد" : "Contract Value"} required value={projForm.contractValue} onChange={(e) => setProjForm((p) => ({ ...p, contractValue: e.target.value }))} />
                <input type="number" className="form-input" placeholder={isArabic ? "نسبة حسن التنفيذ %" : "Retention %"} value={projForm.retentionRate} onChange={(e) => setProjForm((p) => ({ ...p, retentionRate: e.target.value }))} />
              </div>
              <button type="submit" className="primary-btn" disabled={submitting}>{isArabic ? "حفظ المشروع" : "Save Project"}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
