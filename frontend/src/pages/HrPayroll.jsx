import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useState } from "react";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";
import ExportMenu from "../components/ExportMenu";

export default function HrPayroll() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("employees");
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [runs, setRuns] = useState([]);
  const [settings, setSettings] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [showEmpModal, setShowEmpModal] = useState(false);
  const [empForm, setEmpForm] = useState({
    employeeCode: "",
    nameAr: "",
    nationalId: "",
    department: "الإدارة العامة",
    jobTitle: "",
    basicSalary: "",
    allowances: 0,
    insurableWage: "",
    iban: "",
  });

  const [runMonth, setRunMonth] = useState(new Date().getMonth() + 1);
  const [runYear, setRunYear] = useState(new Date().getFullYear());

  const fetchAll = useCallback(async () => {
    const [empRes, runRes, setRes] = await Promise.all([
      api.get("/hr/employees"),
      api.get("/hr/payroll-runs"),
      api.get("/hr/payroll-settings"),
    ]);
    return {
      employees: empRes.data || [],
      runs: runRes.data || [],
      settings: setRes.data || null,
    };
  }, []);

  const reloadAll = useCallback(async () => {
    try {
      const data = await fetchAll();
      setEmployees(data.employees);
      setRuns(data.runs);
      setSettings(data.settings);
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  }, [fetchAll, isArabic, toast]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setEmployees(data.employees);
        setRuns(data.runs);
        setSettings(data.settings);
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

  const handleAddEmployee = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/hr/employees", {
        ...empForm,
        basicSalary: Number(empForm.basicSalary),
        allowances: Number(empForm.allowances) || 0,
        insurableWage: Number(empForm.insurableWage || empForm.basicSalary) || 0,
      });
      toast.success(isArabic ? "تمت إضافة الموظف بنجاح" : "Employee added");
      setShowEmpModal(false);
      setEmpForm({ employeeCode: "", nameAr: "", nationalId: "", department: "الإدارة العامة", jobTitle: "", basicSalary: "", allowances: 0, insurableWage: "", iban: "" });
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunPayroll = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/hr/payroll-runs", {
        periodYear: Number(runYear),
        periodMonth: Number(runMonth),
        postImmediately: true,
      });
      toast.success(isArabic ? "تم إصدار مسير الرواتب وترحيل قيد المرتبات والتأمينات بنجاح" : "Monthly payroll posted");
      await reloadAll();
      setActiveTab("payroll");
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.put("/hr/payroll-settings", {
        employeeSocialInsuranceRate: Number(settings.employeeSocialInsuranceRate),
        employerSocialInsuranceRate: Number(settings.employerSocialInsuranceRate),
        socialInsuranceMinWage: Number(settings.socialInsuranceMinWage),
        socialInsuranceMaxWage: Number(settings.socialInsuranceMaxWage),
        personalExemptionAnnual: Number(settings.personalExemptionAnnual),
        stampDutyRate: Number(settings.stampDutyRate),
      });
      toast.success(isArabic ? "تم تحديث إعدادات التأمينات والضرائب بنجاح" : "Payroll settings updated");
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
        <span>{isArabic ? "جاري تحميل الموارد البشرية والرواتب..." : "Loading HR & Payroll..."}</span>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 className="page-title">{isArabic ? "الموارد البشرية والرواتب المصرية" : "Egyptian HR & Payroll"}</h1>
          <p className="page-subtitle">
            {isArabic
              ? "ملفات الموظفين (رقم قومي 14 رقم)، التأمينات الاجتماعية (قانون 148)، ضريبة كسب العمل بالشرائح، وقيد الرواتب الآلي"
              : "Employees (14-digit National ID), Law 148 Social Insurance, Progressive Income Tax & Auto Payroll Journal"}
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <ExportMenu
            rows={employees.map((e) => ({
              [isArabic ? "الكود" : "Code"]: e.employeeCode,
              [isArabic ? "الاسم" : "Name"]: e.nameAr,
              [isArabic ? "الرقم القومي" : "National ID"]: e.nationalId,
              [isArabic ? "الوظيفة" : "Title"]: e.jobTitle,
              [isArabic ? "الأساسي" : "Basic"]: e.basicSalary,
            }))}
            fileName="NEXORA-Employees"
            title={isArabic ? "كشف الموظفين والرواتب" : "HR & Employees Report"}
          />
          <button type="button" className="primary-btn" onClick={() => setShowEmpModal(true)}>
            + {isArabic ? "موظف جديد" : "New Employee"}
          </button>
        </div>
      </div>

      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
        {[
          { id: "employees", ar: `الموظفون (${employees.length})`, en: `Employees (${employees.length})`, icon: "fa-id-card" },
          { id: "payroll", ar: `مسيرات الرواتب (${runs.length})`, en: `Payroll Runs (${runs.length})`, icon: "fa-money-check-dollar" },
          { id: "settings", ar: "إعدادات التأمينات وكسب العمل", en: "Law 148 & Tax Settings", icon: "fa-sliders" },
        ].map((t) => (
          <button key={t.id} type="button" className={activeTab === t.id ? "primary-btn" : "pagination-btn"} onClick={() => setActiveTab(t.id)}>
            <AppIcon name={t.icon} size={14} /> {isArabic ? t.ar : t.en}
          </button>
        ))}
      </div>

      {activeTab === "employees" && (
        <div className="card" style={{ padding: "16px" }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "الكود" : "Code"}</th>
                  <th>{isArabic ? "الاسم" : "Name"}</th>
                  <th>{isArabic ? "الرقم القومي" : "National ID"}</th>
                  <th>{isArabic ? "القسم / الوظيفة" : "Dept / Title"}</th>
                  <th>{isArabic ? "الأساسي" : "Basic"}</th>
                  <th>{isArabic ? "الأجر التأميني" : "Insurable"}</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((emp) => (
                  <tr key={emp.id}>
                    <td>{emp.employeeCode}</td>
                    <td style={{ fontWeight: 600 }}>{emp.nameAr}</td>
                    <td><code>{emp.nationalId}</code></td>
                    <td>{emp.department} — {emp.jobTitle}</td>
                    <td>{formatLocalizedMoney(emp.basicSalary, isArabic, { minDecimals: 2 })}</td>
                    <td>{formatLocalizedMoney(emp.insurableWage || emp.basicSalary, isArabic, { minDecimals: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "payroll" && (
        <div style={{ display: "grid", gap: "16px" }}>
          <div className="card" style={{ padding: "16px" }}>
            <form onSubmit={handleRunPayroll} style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "end" }}>
              <div>
                <label>{isArabic ? "السنة" : "Year"}</label>
                <input type="number" className="form-input" style={{ width: "110px" }} value={runYear} onChange={(e) => setRunYear(e.target.value)} />
              </div>
              <div>
                <label>{isArabic ? "الشهر" : "Month"}</label>
                <input type="number" min="1" max="12" className="form-input" style={{ width: "90px" }} value={runMonth} onChange={(e) => setRunMonth(e.target.value)} />
              </div>
              <button type="submit" className="primary-btn" disabled={submitting}>
                {isArabic ? "تشغيل وترحيل مسير الرواتب" : "Run & Post Payroll"}
              </button>
            </form>
          </div>

          <div className="card" style={{ padding: "16px" }}>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{isArabic ? "رقم المسير" : "Run #"}</th>
                    <th>{isArabic ? "الفترة" : "Period"}</th>
                    <th>{isArabic ? "الإجمالي" : "Gross"}</th>
                    <th>{isArabic ? "تأمينات (موظف)" : "Emp SI"}</th>
                    <th>{isArabic ? "تأمينات (منشأة)" : "Comp SI"}</th>
                    <th>{isArabic ? "ضريبة كسب العمل" : "Income Tax"}</th>
                    <th>{isArabic ? "صافي المرتبات" : "Net Payroll"}</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id}>
                      <td style={{ fontWeight: 600 }}>{r.runNumber}</td>
                      <td>{r.periodYear}-{String(r.periodMonth).padStart(2, "0")}</td>
                      <td>{formatLocalizedMoney(r.totalGross, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(r.totalEmployeeSocialInsurance, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(r.totalEmployerSocialInsurance, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(r.totalIncomeTax, isArabic, { minDecimals: 2 })}</td>
                      <td style={{ fontWeight: 700, color: "#15803d" }}>{formatLocalizedMoney(r.totalNetSalary, isArabic, { minDecimals: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === "settings" && settings && (
        <div className="card" style={{ padding: "18px", maxWidth: "620px" }}>
          <h3 style={{ marginTop: 0 }}>{isArabic ? "حدود التأمينات الاجتماعية (قانون 148) والإعفاء الشخصي" : "Law 148 Social Insurance & Tax Settings"}</h3>
          <form onSubmit={handleSaveSettings} style={{ display: "grid", gap: "10px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div>
                <label>{isArabic ? "حصة الموظف تأمينات %" : "Employee SI %"}</label>
                <input type="number" step="0.25" className="form-input" value={settings.employeeSocialInsuranceRate} onChange={(e) => setSettings((p) => ({ ...p, employeeSocialInsuranceRate: e.target.value }))} />
              </div>
              <div>
                <label>{isArabic ? "حصة صاحب العمل تأمينات %" : "Employer SI %"}</label>
                <input type="number" step="0.25" className="form-input" value={settings.employerSocialInsuranceRate} onChange={(e) => setSettings((p) => ({ ...p, employerSocialInsuranceRate: e.target.value }))} />
              </div>
              <div>
                <label>{isArabic ? "الحد الأدنى للأجر التأميني (جنيه)" : "SI Min Wage (EGP)"}</label>
                <input type="number" className="form-input" value={settings.socialInsuranceMinWage} onChange={(e) => setSettings((p) => ({ ...p, socialInsuranceMinWage: e.target.value }))} />
              </div>
              <div>
                <label>{isArabic ? "الحد الأقصى للأجر التأميني (جنيه)" : "SI Max Wage (EGP)"}</label>
                <input type="number" className="form-input" value={settings.socialInsuranceMaxWage} onChange={(e) => setSettings((p) => ({ ...p, socialInsuranceMaxWage: e.target.value }))} />
              </div>
              <div>
                <label>{isArabic ? "الإعفاء الشخصي السنوي (جنيه)" : "Annual Personal Exemption"}</label>
                <input type="number" className="form-input" value={settings.personalExemptionAnnual} onChange={(e) => setSettings((p) => ({ ...p, personalExemptionAnnual: e.target.value }))} />
              </div>
              <div>
                <label>{isArabic ? "نسبة ضريبة الدمغة %" : "Stamp Duty %"}</label>
                <input type="number" step="0.01" className="form-input" value={settings.stampDutyRate} onChange={(e) => setSettings((p) => ({ ...p, stampDutyRate: e.target.value }))} />
              </div>
            </div>
            <button type="submit" className="primary-btn" disabled={submitting}>{isArabic ? "حفظ الإعدادات" : "Save Settings"}</button>
          </form>
        </div>
      )}

      {showEmpModal && (
        <div className="customer-modal-overlay" role="dialog" aria-modal="true">
          <div className="customer-modal-card" style={{ maxWidth: "520px", width: "95%" }}>
            <div className="customer-modal-header">
              <h2>{isArabic ? "إضافة موظف جديد" : "New Employee"}</h2>
              <button type="button" className="customer-modal-close" onClick={() => setShowEmpModal(false)}>×</button>
            </div>
            <form onSubmit={handleAddEmployee} style={{ padding: "16px", display: "grid", gap: "10px" }}>
              <input className="form-input" placeholder={isArabic ? "كود الموظف (مثال: EMP-001)" : "Code"} required value={empForm.employeeCode} onChange={(e) => setEmpForm((p) => ({ ...p, employeeCode: e.target.value }))} />
              <input className="form-input" placeholder={isArabic ? "الاسم الكامل" : "Full Name"} required value={empForm.nameAr} onChange={(e) => setEmpForm((p) => ({ ...p, nameAr: e.target.value }))} />
              <input className="form-input" placeholder={isArabic ? "الرقم القومي (14 رقمًا)" : "14-digit National ID"} required value={empForm.nationalId} onChange={(e) => setEmpForm((p) => ({ ...p, nationalId: e.target.value }))} />
              <input className="form-input" placeholder={isArabic ? "الوظيفة" : "Job Title"} value={empForm.jobTitle} onChange={(e) => setEmpForm((p) => ({ ...p, jobTitle: e.target.value }))} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <input type="number" className="form-input" placeholder={isArabic ? "الراتب الأساسي" : "Basic Salary"} required value={empForm.basicSalary} onChange={(e) => setEmpForm((p) => ({ ...p, basicSalary: e.target.value }))} />
                <input type="number" className="form-input" placeholder={isArabic ? "الأجر التأميني" : "Insurable Wage"} value={empForm.insurableWage} onChange={(e) => setEmpForm((p) => ({ ...p, insurableWage: e.target.value }))} />
              </div>
              <button type="submit" className="primary-btn" disabled={submitting}>{isArabic ? "حفظ الموظف" : "Save Employee"}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
