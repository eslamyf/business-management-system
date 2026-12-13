import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";

const STAGES = [
  { id: "NEW", ar: "جديد", en: "New" },
  { id: "QUALIFIED", ar: "مؤهل", en: "Qualified" },
  { id: "PROPOSAL", ar: "عرض سعر", en: "Proposal" },
  { id: "NEGOTIATION", ar: "تفاوض", en: "Negotiation" },
  { id: "WON", ar: "تم الفوز", en: "Won" },
  { id: "LOST", ar: "مفقود", en: "Lost" },
];

export default function CrmAndDesigner() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("kpis");
  const [loading, setLoading] = useState(true);
  const [kpis, setKpis] = useState(null);
  const [leads, setLeads] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const [leadForm, setLeadForm] = useState({
    title: "",
    contactName: "",
    phone: "",
    email: "",
    estimatedValue: "",
    source: "CALL",
  });

  const fetchAll = useCallback(async () => {
    const [kpiRes, leadRes, tplRes] = await Promise.all([
      api.get("/erp/dashboard-kpis"),
      api.get("/erp/crm/leads"),
      api.get("/erp/document-templates"),
    ]);
    return {
      kpis: kpiRes.data || null,
      leads: leadRes.data || [],
      templates: tplRes.data || [],
    };
  }, []);

  const reloadAll = useCallback(async () => {
    try {
      const data = await fetchAll();
      setKpis(data.kpis);
      setLeads(data.leads);
      setTemplates(data.templates);
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  }, [fetchAll, isArabic, toast]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setKpis(data.kpis);
        setLeads(data.leads);
        setTemplates(data.templates);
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

  const handleAddLead = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/erp/crm/leads", {
        ...leadForm,
        estimatedValue: Number(leadForm.estimatedValue) || 0,
      });
      toast.success(isArabic ? "تمت إضافة الفرصة البيعية بنجاح" : "CRM lead added");
      setLeadForm({ title: "", contactName: "", phone: "", email: "", estimatedValue: "", source: "CALL" });
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateLead = async (id, body) => {
    try {
      await api.patch(`/erp/crm/leads/${id}`, body);
      toast.success(isArabic ? "تم تحديث الفرصة البيعية بنجاح" : "Lead updated");
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  const handleSaveTemplate = async (tpl) => {
    try {
      await api.put(`/erp/document-templates/${tpl.docType}`, {
        nameAr: tpl.nameAr,
        primaryColor: tpl.primaryColor,
        footerNote: tpl.footerNote,
        showQr: tpl.showQr,
        showTafqeet: tpl.showTafqeet,
        showEnglish: tpl.showEnglish,
        showSignatures: tpl.showSignatures,
      });
      toast.success(isArabic ? "تم حفظ قالب الطباعة بنجاح" : "Template saved");
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  if (loading) {
    return (
      <div className="fullpage-loader" role="status">
        <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
        <span>{isArabic ? "جاري تحميل لوحة ERP و CRM..." : "Loading ERP & CRM..."}</span>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <h1 className="page-title">{isArabic ? "لوحة مؤشرات ERP المصري و CRM وتصميم المستندات" : "Egyptian ERP KPIs, CRM & Document Designer"}</h1>
        <p className="page-subtitle">
          {isArabic
            ? "تنبيهات ETA والشيكات وض.ق.م + قمع المبيعات (CRM) + تخصيص قوالب الطباعة"
            : "ETA & Check Alerts, CRM Sales Pipeline, and Print Document Designer"}
        </p>
      </div>

      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
        {[
          { id: "kpis", ar: "مؤشرات وتنبيهات ERP المصري", en: "Egyptian ERP KPIs", icon: "fa-gauge-high" },
          { id: "crm", ar: `CRM والفرص البيعية (${leads.length})`, en: `CRM Pipeline (${leads.length})`, icon: "fa-handshake" },
          { id: "designer", ar: "تصميم المستندات", en: "Document Designer", icon: "fa-palette" },
        ].map((t) => (
          <button key={t.id} type="button" className={activeTab === t.id ? "primary-btn" : "pagination-btn"} onClick={() => setActiveTab(t.id)}>
            <i className={`fa-solid ${t.icon}`} aria-hidden="true" /> {isArabic ? t.ar : t.en}
          </button>
        ))}
      </div>

      {/* TAB 1: EGYPTIAN ERP KPIs (Section 5.2) */}
      {activeTab === "kpis" && kpis && (
        <div style={{ display: "grid", gap: "16px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "12px" }}>
            <Link to="/tax-eta" className="card" style={{ padding: "14px", textDecoration: "none", color: "inherit", borderInlineStart: "4px solid #b91c1c" }}>
              <div style={{ fontSize: "0.85rem", color: "#475569" }}>{isArabic ? "فواتير ETA معلقة / مرفوضة" : "Pending/Rejected ETA"}</div>
              <div style={{ fontSize: "1.5rem", fontWeight: 800, marginTop: "6px" }}>{kpis.egyptianAlerts.etaPendingOrRejected}</div>
            </Link>
            <Link to="/tax-eta" className="card" style={{ padding: "14px", textDecoration: "none", color: "inherit", borderInlineStart: "4px solid #1e3a8a" }}>
              <div style={{ fontSize: "0.85rem", color: "#475569" }}>{isArabic ? "صافي ض.ق.م المستحقة" : "Net VAT Payable"}</div>
              <div style={{ fontSize: "1.35rem", fontWeight: 800, marginTop: "6px" }}>{formatLocalizedMoney(kpis.egyptianAlerts.vatNetPayable, isArabic, { minDecimals: 2 })}</div>
            </Link>
            <Link to="/treasury" className="card" style={{ padding: "14px", textDecoration: "none", color: "inherit", borderInlineStart: "4px solid #b45309" }}>
              <div style={{ fontSize: "0.85rem", color: "#475569" }}>{isArabic ? "شيكات مستحقة خلال 7 أيام" : "Checks Due in 7 Days"}</div>
              <div style={{ fontSize: "1.35rem", fontWeight: 800, marginTop: "6px" }}>
                {kpis.egyptianAlerts.checksDueWithin7DaysCount} ({formatLocalizedMoney(kpis.egyptianAlerts.checksDueWithin7DaysTotal, isArabic)})
              </div>
            </Link>
            <Link to="/general-ledger" className="card" style={{ padding: "14px", textDecoration: "none", color: "inherit", borderInlineStart: `4px solid ${kpis.egyptianAlerts.trialBalanceBalanced ? "#16a34a" : "#dc2626"}` }}>
              <div style={{ fontSize: "0.85rem", color: "#475569" }}>{isArabic ? "حالة ميزان المراجعة" : "Trial Balance Health"}</div>
              <div style={{ fontSize: "1.2rem", fontWeight: 800, marginTop: "6px", color: kpis.egyptianAlerts.trialBalanceBalanced ? "#15803d" : "#b91c1c" }}>
                {kpis.egyptianAlerts.trialBalanceBalanced ? (isArabic ? "✅ متزن 100%" : "✅ Balanced") : "❌ Unbalanced"}
              </div>
            </Link>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: "10px" }}>
            {[
              { label: isArabic ? "قيود اليومية" : "Journals", val: kpis.counts.journals, to: "/general-ledger" },
              { label: isArabic ? "سندات الصرف" : "Payment Vouchers", val: kpis.counts.paymentVouchers, to: "/treasury" },
              { label: isArabic ? "سندات القبض" : "Receipt Vouchers", val: kpis.counts.receiptVouchers, to: "/treasury" },
              { label: isArabic ? "الفواتير الضريبية" : "Tax Invoices", val: kpis.counts.salesInvoices, to: "/sales-erp" },
              { label: isArabic ? "فواتير الموردين" : "Supplier Bills", val: kpis.counts.purchaseBills, to: "/purchasing-erp" },
              { label: isArabic ? "الموردون" : "Suppliers", val: kpis.counts.suppliers, to: "/purchasing-erp" },
              { label: isArabic ? "الموظفون" : "Employees", val: kpis.counts.employees, to: "/hr-payroll" },
              { label: isArabic ? "مستخلصات غير محصّلة" : "Uncollected Billings", val: kpis.counts.uncollectedBillings, to: "/assets-projects" },
              { label: isArabic ? "أصناف بالحد الأدنى" : "Low Stock Items", val: kpis.counts.lowStockProducts, to: "/products" },
            ].map((item) => (
              <Link key={item.label} to={item.to} className="card" style={{ padding: "12px", textDecoration: "none", color: "inherit" }}>
                <div style={{ fontSize: "0.82rem", color: "#64748b" }}>{item.label}</div>
                <div style={{ fontSize: "1.3rem", fontWeight: 700, marginTop: "4px" }}>{item.val}</div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: CRM PIPELINE */}
      {activeTab === "crm" && (
        <div style={{ display: "grid", gap: "16px" }}>
          <div className="card" style={{ padding: "16px" }}>
            <form onSubmit={handleAddLead} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "10px", alignItems: "end" }}>
              <input className="form-input" placeholder={isArabic ? "عنوان الفرصة البيعية" : "Opportunity Title"} required value={leadForm.title} onChange={(e) => setLeadForm((p) => ({ ...p, title: e.target.value }))} />
              <input className="form-input" placeholder={isArabic ? "اسم العميل المحتمل" : "Contact Name"} required value={leadForm.contactName} onChange={(e) => setLeadForm((p) => ({ ...p, contactName: e.target.value }))} />
              <input className="form-input" placeholder={isArabic ? "الهاتف" : "Phone"} value={leadForm.phone} onChange={(e) => setLeadForm((p) => ({ ...p, phone: e.target.value }))} />
              <input type="number" className="form-input" placeholder={isArabic ? "القيمة المتوقعة" : "Est. Value"} value={leadForm.estimatedValue} onChange={(e) => setLeadForm((p) => ({ ...p, estimatedValue: e.target.value }))} />
              <button type="submit" className="primary-btn" disabled={submitting}>+ {isArabic ? "إضافة فرصة" : "Add Lead"}</button>
            </form>
          </div>

          <div className="card" style={{ padding: "16px" }}>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{isArabic ? "الفرصة" : "Opportunity"}</th>
                    <th>{isArabic ? "العميل المحتمل" : "Contact"}</th>
                    <th>{isArabic ? "القيمة المتوقعة" : "Est. Value"}</th>
                    <th>{isArabic ? "المرحلة" : "Stage"}</th>
                    <th>{isArabic ? "إجراء" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((l) => (
                    <tr key={l.id}>
                      <td style={{ fontWeight: 600 }}>{l.title}</td>
                      <td>{l.contactName} {l.phone ? `(${l.phone})` : ""}</td>
                      <td>{formatLocalizedMoney(l.estimatedValue, isArabic)}</td>
                      <td>
                        <select className="form-input" style={{ width: "130px" }} value={l.stage} onChange={(e) => handleUpdateLead(l.id, { stage: e.target.value })}>
                          {STAGES.map((s) => <option key={s.id} value={s.id}>{isArabic ? s.ar : s.en}</option>)}
                        </select>
                      </td>
                      <td>
                        {!l.convertedCustomerId ? (
                          <button type="button" className="primary-btn" style={{ padding: "4px 10px", fontSize: "0.78rem" }} onClick={() => handleUpdateLead(l.id, { convertToCustomer: true })}>
                            {isArabic ? "تحويل لعميل" : "Convert to Customer"}
                          </button>
                        ) : (
                          <span>✅ {isArabic ? "تم التحويل" : "Converted"}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DOCUMENT DESIGNER */}
      {activeTab === "designer" && (
        <div style={{ display: "grid", gap: "12px" }}>
          {templates.map((tpl) => (
            <div key={tpl.docType} className="card" style={{ padding: "14px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px", alignItems: "center" }}>
              <div>
                <strong>{tpl.nameAr}</strong>
                <div style={{ fontSize: "0.78rem", color: "#64748b" }}><code>{tpl.docType}</code></div>
              </div>
              <input
                type="text"
                className="form-input"
                value={tpl.footerNote || ""}
                onChange={(e) =>
                  setTemplates((prev) =>
                    prev.map((item) => (item.docType === tpl.docType ? { ...item, footerNote: e.target.value } : item))
                  )
                }
              />
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", fontSize: "0.85rem" }}>
                <label><input type="checkbox" checked={tpl.showQr} onChange={(e) => setTemplates((prev) => prev.map((item) => (item.docType === tpl.docType ? { ...item, showQr: e.target.checked } : item)))} /> QR</label>
                <label><input type="checkbox" checked={tpl.showTafqeet} onChange={(e) => setTemplates((prev) => prev.map((item) => (item.docType === tpl.docType ? { ...item, showTafqeet: e.target.checked } : item)))} /> {isArabic ? "تفقيط" : "Tafqeet"}</label>
                <label><input type="checkbox" checked={tpl.showEnglish} onChange={(e) => setTemplates((prev) => prev.map((item) => (item.docType === tpl.docType ? { ...item, showEnglish: e.target.checked } : item)))} /> EN</label>
              </div>
              <button type="button" className="primary-btn" onClick={() => handleSaveTemplate(tpl)}>
                {isArabic ? "حفظ القالب" : "Save Template"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
