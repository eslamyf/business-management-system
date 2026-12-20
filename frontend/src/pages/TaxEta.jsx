import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useState } from "react";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";

export default function TaxEta() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("eta");
  const [loading, setLoading] = useState(true);
  const [taxConfigs, setTaxConfigs] = useState([]);
  const [vatReturn, setVatReturn] = useState(null);
  const [etaConfig, setEtaConfig] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [pendingInvoices, setPendingInvoices] = useState([]);
  const [saving, setSaving] = useState(false);

  const [configForm, setConfigForm] = useState({
    environment: "PREPROD",
    clientId: "",
    clientSecret: "",
    documentVersion: "1.0",
    signerMode: "MOCK_DEV",
    signerAgentUrl: "http://127.0.0.1:7777/sign",
    b2cNationalIdThreshold: 50000,
    posSerial: "",
  });

  const fetchAll = useCallback(async () => {
    const [cfgRes, vatRes, etaCfgRes, subRes, invRes] = await Promise.all([
      api.get("/tax-eta/configs"),
      api.get("/tax-eta/vat-return"),
      api.get("/tax-eta/eta/config"),
      api.get("/tax-eta/eta/submissions"),
      api.get("/erp-sales/documents?etaStatus=NOT_SUBMITTED&limit=50"),
    ]);
    return {
      taxConfigs: cfgRes.data || [],
      vatReturn: vatRes.data || null,
      etaConfig: etaCfgRes.data || null,
      submissions: subRes.data || [],
      pendingInvoices: (invRes.data?.items || []).filter((d) =>
        ["TAX_INVOICE", "SERVICE_INVOICE", "POS_RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE"].includes(
          d.documentType
        )
      ),
    };
  }, []);

  const reloadAll = useCallback(async () => {
    try {
      const data = await fetchAll();
      setTaxConfigs(data.taxConfigs);
      setVatReturn(data.vatReturn);
      setEtaConfig(data.etaConfig);
      setSubmissions(data.submissions);
      setPendingInvoices(data.pendingInvoices);
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  }, [fetchAll, isArabic, toast]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setTaxConfigs(data.taxConfigs);
        setVatReturn(data.vatReturn);
        setEtaConfig(data.etaConfig);
        setSubmissions(data.submissions);
        setPendingInvoices(data.pendingInvoices);
        if (data.etaConfig) {
          setConfigForm((p) => ({
            ...p,
            environment: data.etaConfig.environment || "PREPROD",
            clientId: data.etaConfig.clientId || "",
            documentVersion: data.etaConfig.documentVersion || "1.0",
            signerMode: data.etaConfig.signerMode || "MOCK_DEV",
            signerAgentUrl: data.etaConfig.signerAgentUrl || "http://127.0.0.1:7777/sign",
            b2cNationalIdThreshold: data.etaConfig.b2cNationalIdThreshold ?? 50000,
            posSerial: data.etaConfig.posSerial || "",
          }));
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

  const handleSubmitToEta = async (invoiceId) => {
    setSaving(true);
    try {
      await api.post(`/tax-eta/eta/submit/${invoiceId}`);
      toast.success(isArabic ? "تم توقيع وإرسال الفاتورة إلى منظومة ETA بنجاح" : "Invoice signed & submitted to ETA");
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSaving(false);
    }
  };

  const handleValidateInvoice = async (invoiceId) => {
    try {
      const { data } = await api.get(`/tax-eta/eta/validate/${invoiceId}`);
      if (data.valid) {
        toast.success(isArabic ? "✅ الفاتورة مطابقة لشروط ETA وجاهزة للإرسال" : "✅ Invoice passed ETA pre-send validation");
      } else {
        toast.error(data.errors.join(" | "));
      }
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  const handleCancelSubmission = async (sub) => {
    const ok = await toast.confirm({
      title: isArabic ? "إلغاء فاتورة إلكترونية" : "Cancel ETA Submission",
      message: isArabic
        ? `هل تريد إلغاء الفاتورة ${sub.invoiceNumber} لدى مصلحة الضرائب؟`
        : `Cancel ETA document ${sub.invoiceNumber}?`,
      confirmText: isArabic ? "تأكيد الإلغاء" : "Cancel Document",
      cancelText: isArabic ? "تراجع" : "Back",
      variant: "danger",
    });
    if (!ok) return;

    try {
      await api.post(`/tax-eta/eta/submissions/${sub.id}/cancel`, { reason: "Issuer cancellation" });
      toast.success(isArabic ? "تم إلغاء المستند بنجاح" : "ETA submission cancelled");
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  const handleSaveEtaConfig = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put("/tax-eta/eta/config", configForm);
      toast.success(isArabic ? "تم حفظ إعدادات الربط مع ETA (مع تشفير المفتاح السري)" : "ETA configuration saved securely");
      setConfigForm((p) => ({ ...p, clientSecret: "" }));
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="fullpage-loader" role="status">
        <AppIcon name="fa-solid fa-spinner fa-spin" size={15} />
        <span>{isArabic ? "جاري تحميل الضرائب والفاتورة الإلكترونية..." : "Loading Taxes & ETA..."}</span>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <h1 className="page-title">{isArabic ? "الضرائب المصرية والفاتورة الإلكترونية (ETA)" : "Egyptian Taxes & ETA e-Invoicing"}</h1>
        <p className="page-subtitle">
          {isArabic
            ? "ضريبة القيمة المضافة 14%، الخصم والإضافة (نموذج 41)، إقرار ض.ق.م، وبوابة الربط مع مصلحة الضرائب المصرية"
            : "VAT 14%, Withholding Tax (Form 41), VAT Return Helper, and ETA e-Invoice / e-Receipt Portal"}
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
        {[
          { id: "eta", ar: `بوابة ETA (${submissions.length})`, en: `ETA Portal (${submissions.length})`, icon: "fa-paper-plane" },
          { id: "vat", ar: "إقرار القيمة المضافة (VAT)", en: "VAT Return", icon: "fa-file-contract" },
          { id: "configs", ar: `إعدادات الضرائب (${taxConfigs.length})`, en: `Tax Rules (${taxConfigs.length})`, icon: "fa-percent" },
          { id: "settings", ar: "إعدادات ربط ETA & Signer", en: "ETA OAuth2 & Signer", icon: "fa-key" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={activeTab === t.id ? "primary-btn" : "pagination-btn"}
            onClick={() => setActiveTab(t.id)}
          >
            <AppIcon name={t.icon} size={14} /> {isArabic ? t.ar : t.en}
          </button>
        ))}
      </div>

      {/* TAB 1: ETA SUBMISSIONS */}
      {activeTab === "eta" && (
        <div style={{ display: "grid", gap: "16px" }}>
          <div className="card" style={{ padding: "16px" }}>
            <h3 style={{ marginTop: 0 }}>
              {isArabic ? `فواتير جاهزة للإرسال إلى ETA (${pendingInvoices.length})` : `Pending Invoices for ETA (${pendingInvoices.length})`}
            </h3>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{isArabic ? "رقم الفاتورة" : "Invoice #"}</th>
                    <th>{isArabic ? "العميل" : "Customer"}</th>
                    <th>{isArabic ? "النوع" : "B2B/B2C"}</th>
                    <th>{isArabic ? "الإجمالي" : "Total"}</th>
                    <th>{isArabic ? "إجراء ETA" : "ETA Action"}</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: "center", padding: "18px", color: "#64748b" }}>
                        {isArabic ? "لا توجد فواتير معلقة للإرسال" : "No pending invoices"}
                      </td>
                    </tr>
                  ) : (
                    pendingInvoices.map((inv) => (
                      <tr key={inv.id}>
                        <td style={{ fontWeight: 600 }}>{inv.invoiceNumber}</td>
                        <td>{inv.customerName}</td>
                        <td>{inv.customerType}</td>
                        <td>{formatLocalizedMoney(inv.grandTotal, isArabic, { minDecimals: 2 })}</td>
                        <td>
                          <div style={{ display: "flex", gap: "6px" }}>
                            <button type="button" className="pagination-btn" style={{ padding: "4px 8px", fontSize: "0.78rem" }} onClick={() => handleValidateInvoice(inv.id)}>
                              {isArabic ? "فحص" : "Validate"}
                            </button>
                            <button type="button" className="primary-btn" style={{ padding: "4px 10px", fontSize: "0.78rem" }} disabled={saving} onClick={() => handleSubmitToEta(inv.id)}>
                              {isArabic ? "توقيع وإرسال لـ ETA" : "Sign & Submit"}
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

          <div className="card" style={{ padding: "16px" }}>
            <h3 style={{ marginTop: 0 }}>{isArabic ? "سجل الفواتير المرسلة إلى ETA" : "Submitted ETA Documents"}</h3>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{isArabic ? "رقم الفاتورة" : "Invoice #"}</th>
                    <th>{isArabic ? "البيئة" : "Env"}</th>
                    <th>UUID</th>
                    <th>{isArabic ? "الحالة" : "Status"}</th>
                    <th>{isArabic ? "إجراء" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((sub) => (
                    <tr key={sub.id}>
                      <td style={{ fontWeight: 600 }}>{sub.invoiceNumber}</td>
                      <td>{sub.environment}</td>
                      <td><code style={{ fontSize: "0.78rem" }}>{sub.etaUuid || "—"}</code></td>
                      <td style={{ fontWeight: 600 }}>{sub.status}</td>
                      <td>
                        {sub.status === "VALID" && (
                          <button type="button" className="pagination-btn" style={{ padding: "4px 8px", fontSize: "0.75rem" }} onClick={() => handleCancelSubmission(sub)}>
                            {isArabic ? "إلغاء" : "Cancel"}
                          </button>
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

      {/* TAB 2: VAT RETURN */}
      {activeTab === "vat" && vatReturn && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
          <div className="card" style={{ padding: "16px" }}>
            <div style={{ color: "#475569" }}>{isArabic ? "ضريبة مخرجات (مبيعات 210201)" : "VAT Output (Sales)"}</div>
            <div style={{ fontSize: "1.4rem", fontWeight: 700, marginTop: "8px", color: "#1e3a8a" }}>
              {formatLocalizedMoney(vatReturn.vatOutput, isArabic, { minDecimals: 2 })}
            </div>
          </div>
          <div className="card" style={{ padding: "16px" }}>
            <div style={{ color: "#475569" }}>{isArabic ? "ضريبة مدخلات (مشتريات 110401)" : "VAT Input (Purchases)"}</div>
            <div style={{ fontSize: "1.4rem", fontWeight: 700, marginTop: "8px", color: "#15803d" }}>
              {formatLocalizedMoney(vatReturn.vatInput, isArabic, { minDecimals: 2 })}
            </div>
          </div>
          <div className="card" style={{ padding: "16px" }}>
            <div style={{ color: "#475569" }}>{isArabic ? "صافي ض.ق.م المستحق للسداد" : "Net VAT Payable"}</div>
            <div style={{ fontSize: "1.4rem", fontWeight: 700, marginTop: "8px", color: "#b91c1c" }}>
              {formatLocalizedMoney(vatReturn.netVatPayable, isArabic, { minDecimals: 2 })}
            </div>
          </div>
          <div className="card" style={{ padding: "16px" }}>
            <div style={{ color: "#475569" }}>{isArabic ? "ضريبة الخصم والإضافة المستحقة (نموذج 41)" : "Withholding Tax Payable"}</div>
            <div style={{ fontSize: "1.4rem", fontWeight: 700, marginTop: "8px", color: "#b45309" }}>
              {formatLocalizedMoney(vatReturn.withholdingTaxPayable, isArabic, { minDecimals: 2 })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TAX CONFIGS */}
      {activeTab === "configs" && (
        <div className="card" style={{ padding: "16px" }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "الكود" : "Code"}</th>
                  <th>{isArabic ? "اسم الضريبة" : "Tax Name"}</th>
                  <th>{isArabic ? "التصنيف" : "Category"}</th>
                  <th>ETA Type / SubType</th>
                  <th>{isArabic ? "النسبة %" : "Rate %"}</th>
                  <th>{isArabic ? "الحد الأدنى" : "Min Threshold"}</th>
                </tr>
              </thead>
              <tbody>
                {taxConfigs.map((cfg) => (
                  <tr key={cfg.id}>
                    <td><code>{cfg.code}</code></td>
                    <td>{isArabic ? cfg.nameAr : cfg.nameEn || cfg.nameAr}</td>
                    <td>{cfg.category}</td>
                    <td><code>{cfg.etaTaxType} / {cfg.etaSubType}</code></td>
                    <td style={{ fontWeight: 700 }}>{cfg.rate}%</td>
                    <td>{formatLocalizedMoney(cfg.minThreshold, isArabic, { minDecimals: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: ETA SETTINGS */}
      {activeTab === "settings" && (
        <div className="card" style={{ padding: "18px", maxWidth: "680px" }}>
          <h3 style={{ marginTop: 0 }}>{isArabic ? "إعدادات الاتصال بمصلحة الضرائب المصرية (ETA)" : "ETA OAuth2 & Digital Signer Settings"}</h3>
          <form onSubmit={handleSaveEtaConfig} style={{ display: "grid", gap: "12px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div>
                <label>{isArabic ? "البيئة (Environment)" : "Environment"}</label>
                <select className="form-input" value={configForm.environment} onChange={(e) => setConfigForm((p) => ({ ...p, environment: e.target.value }))}>
                  <option value="PREPROD">Pre-Production (اختبار)</option>
                  <option value="PRODUCTION">Production (فعلي)</option>
                </select>
              </div>
              <div>
                <label>{isArabic ? "وضع التوقيع الإلكتروني (Signer)" : "Digital Signer Mode"}</label>
                <select className="form-input" value={configForm.signerMode} onChange={(e) => setConfigForm((p) => ({ ...p, signerMode: e.target.value }))}>
                  <option value="MOCK_DEV">MOCK_DEV (تجريبي / Pre-Prod)</option>
                  <option value="LOCAL_AGENT">LOCAL_AGENT (USB Token محلي)</option>
                  <option value="HSM">HSM (خادم توقيع مركزي)</option>
                </select>
              </div>
            </div>

            <div>
              <label>ETA Client ID</label>
              <input type="text" className="form-input" value={configForm.clientId} onChange={(e) => setConfigForm((p) => ({ ...p, clientId: e.target.value }))} />
            </div>
            <div>
              <label>ETA Client Secret ({isArabic ? "يُخزّن مشفرًا بـ AES-256-GCM" : "Stored encrypted with AES-256-GCM"})</label>
              <input type="password" className="form-input" placeholder={etaConfig?.clientId ? "••••••••" : ""} value={configForm.clientSecret} onChange={(e) => setConfigForm((p) => ({ ...p, clientSecret: e.target.value }))} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div>
                <label>{isArabic ? "رابط خدمة التوقيع المحلية" : "Local Signer Agent URL"}</label>
                <input type="text" className="form-input" value={configForm.signerAgentUrl} onChange={(e) => setConfigForm((p) => ({ ...p, signerAgentUrl: e.target.value }))} />
              </div>
              <div>
                <label>{isArabic ? "حد الرقم القومي للأفراد B2C (جنيه)" : "B2C National ID Threshold (EGP)"}</label>
                <input type="number" className="form-input" value={configForm.b2cNationalIdThreshold} onChange={(e) => setConfigForm((p) => ({ ...p, b2cNationalIdThreshold: e.target.value }))} />
              </div>
            </div>
            <div>
              <button type="submit" className="primary-btn" disabled={saving}>
                {saving ? (isArabic ? "جاري الحفظ..." : "Saving...") : isArabic ? "حفظ إعدادات ETA" : "Save ETA Settings"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
