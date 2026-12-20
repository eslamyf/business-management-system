import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useState } from "react";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { useData } from "../context/dataContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";
import ExportMenu from "../components/ExportMenu";

const DOC_LABELS = {
  PR: { ar: "طلب شراء", en: "Purchase Request" },
  PO: { ar: "أمر شراء", en: "Purchase Order" },
  GRN: { ar: "إذن استلام مخزني (GRN)", en: "Goods Receipt (GRN)" },
  SUPPLIER_INVOICE: { ar: "فاتورة مورد", en: "Supplier Invoice" },
  PURCHASE_RETURN: { ar: "مرتجع مشتريات", en: "Purchase Return" },
};

export default function PurchasingErp() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const toast = useToast();
  const { products } = useData();

  const [activeTab, setActiveTab] = useState("documents");
  const [loading, setLoading] = useState(true);
  const [suppliers, setSuppliers] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [lcs, setLcs] = useState([]);
  const [form41, setForm41] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [supForm, setSupForm] = useState({
    code: "",
    nameAr: "",
    taxRegistrationNumber: "",
    bankName: "",
    iban: "",
    defaultWhtRate: 1,
  });

  const [showDocModal, setShowDocModal] = useState(false);
  const [docForm, setDocForm] = useState({
    documentType: "SUPPLIER_INVOICE",
    supplierId: "",
    paymentType: "CREDIT",
    productId: "",
    description: "",
    quantity: 1,
    unitCost: "",
    vatRate: 14,
    whtRate: 1,
    landedCostAmount: 0,
  });

  const fetchAll = useCallback(async () => {
    const [supRes, docRes, lcRes, f41Res] = await Promise.all([
      api.get("/purchasing/suppliers"),
      api.get("/purchasing/documents"),
      api.get("/purchasing/lcs"),
      api.get("/purchasing/form-41"),
    ]);
    return {
      suppliers: Array.isArray(supRes.data) ? supRes.data : [],
      documents: Array.isArray(docRes.data) ? docRes.data : [],
      lcs: Array.isArray(lcRes.data) ? lcRes.data : [],
      form41: f41Res.data && typeof f41Res.data === "object" ? { ...f41Res.data, rows: Array.isArray(f41Res.data.rows) ? f41Res.data.rows : [] } : null,
    };
  }, []);

  const reloadAll = useCallback(async () => {
    try {
      const data = await fetchAll();
      setSuppliers(data.suppliers);
      setDocuments(data.documents);
      setLcs(data.lcs);
      setForm41(data.form41);
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  }, [fetchAll, isArabic, toast]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setSuppliers(data.suppliers);
        setDocuments(data.documents);
        setLcs(data.lcs);
        setForm41(data.form41);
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

  const handleAddSupplier = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/purchasing/suppliers", {
        ...supForm,
        defaultWhtRate: Number(supForm.defaultWhtRate) || 0,
      });
      toast.success(isArabic ? "تمت إضافة المورد بنجاح" : "Supplier added");
      setShowSupplierModal(false);
      setSupForm({ code: "", nameAr: "", taxRegistrationNumber: "", bankName: "", iban: "", defaultWhtRate: 1 });
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateDoc = async (e) => {
    e.preventDefault();
    const qty = Number(docForm.quantity);
    const cost = Number(docForm.unitCost);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error(isArabic ? "يرجى إدخال كمية صحيحة أكبر من صفر." : "Please enter a valid positive quantity.");
      return;
    }
    if (!Number.isFinite(cost) || cost <= 0) {
      toast.error(isArabic ? "يرجى إدخال سعر تكلفة صحيح أكبر من صفر." : "Please enter a valid positive unit cost.");
      return;
    }
    setSubmitting(true);
    try {
      const prod = products.find((p) => String(p.id || p._id) === String(docForm.productId));
      const sup = suppliers.find((s) => String(s.id || s._id) === String(docForm.supplierId));
      await api.post("/purchasing/documents", {
        documentType: docForm.documentType,
        supplierId: docForm.supplierId || null,
        supplierName: sup?.nameAr || "مورد عام",
        paymentType: docForm.paymentType,
        lines: [
          {
            productId: docForm.productId || null,
            description: docForm.description || prod?.name || "بند مشتريات",
            quantity: qty,
            unitCost: cost,
            vatRate: Number(docForm.vatRate) || 0,
            whtRate: Number(docForm.whtRate) || 0,
          },
        ],
        landedCosts:
          Number(docForm.landedCostAmount) > 0
            ? [{ type: "SHIPPING", description: "شحن وتخليص", amount: Number(docForm.landedCostAmount) }]
            : [],
      });
      toast.success(isArabic ? "تم حفظ مستند المشتريات وترحيل القيد بنجاح" : "Purchase document posted");
      setShowDocModal(false);
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSettleLc = async (lcId) => {
    try {
      await api.post(`/purchasing/lcs/${lcId}/settle`);
      toast.success(isArabic ? "تمت تسوية الاعتماد المستندي وإضافته للمخزون" : "LC settled to inventory");
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  if (loading) {
    return (
      <div className="fullpage-loader" role="status">
        <AppIcon name="fa-solid fa-spinner fa-spin" size={15} />
        <span>{isArabic ? "جاري تحميل المشتريات والموردين..." : "Loading Purchasing..."}</span>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 className="page-title">{isArabic ? "المشتريات والموردين والاعتمادات (ERP)" : "Purchasing, Suppliers & LCs"}</h1>
          <p className="page-subtitle">
            {isArabic
              ? "دورة الشراء الكاملة (PO ← GRN ← فاتورة مورد)، المطابقة الثلاثية، Landed Cost، الاعتمادات المستندية، ونموذج 41"
              : "PO -> GRN -> Supplier Invoice, 3-Way Match, Landed Cost, Letters of Credit & Form 41 WHT"}
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <ExportMenu
            rows={documents.map((d) => ({
              [isArabic ? "الرقم" : "Number"]: d.documentNumber,
              [isArabic ? "النوع" : "Type"]: d.documentType,
              [isArabic ? "المورد" : "Supplier"]: d.supplierName,
              [isArabic ? "ض.ق.م" : "VAT"]: d.vatInputTotal,
              [isArabic ? "خصم وإضافة" : "WHT"]: d.whtTotal,
              [isArabic ? "الصافي" : "Net Payable"]: d.netPayableToSupplier,
            }))}
            fileName="NEXORA-Purchasing"
            title={isArabic ? "تقرير المشتريات والموردين" : "Purchasing Report"}
          />
          <button type="button" className="pagination-btn" onClick={() => setShowSupplierModal(true)}>
            + {isArabic ? "مورد جديد" : "New Supplier"}
          </button>
          <button type="button" className="primary-btn" onClick={() => setShowDocModal(true)}>
            + {isArabic ? "فاتورة / أمر شراء" : "New Bill / PO"}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
        {[
          { id: "documents", ar: `المستندات (${documents.length})`, en: `Documents (${documents.length})`, icon: "fa-file-invoice" },
          { id: "suppliers", ar: `الموردون (${suppliers.length})`, en: `Suppliers (${suppliers.length})`, icon: "fa-truck" },
          { id: "form41", ar: "كشف نموذج 41 (خصم وإضافة)", en: "Form 41 (WHT)", icon: "fa-percent" },
          { id: "lcs", ar: `الاعتمادات المستندية (${lcs.length})`, en: `LCs (${lcs.length})`, icon: "fa-ship" },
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

      {activeTab === "documents" && (
        <div className="card" style={{ padding: "16px" }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "الرقم" : "Number"}</th>
                  <th>{isArabic ? "النوع" : "Type"}</th>
                  <th>{isArabic ? "المورد" : "Supplier"}</th>
                  <th>{isArabic ? "ض.ق.م مدخلات" : "VAT In"}</th>
                  <th>{isArabic ? "خصم وإضافة" : "WHT"}</th>
                  <th>{isArabic ? "صافي المستحق" : "Net Payable"}</th>
                  <th>{isArabic ? "مطابقة ثلاثية" : "3-Way Match"}</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((d, idx) => (
                  <tr key={d.id || d._id || d.documentNumber || `doc-${idx}`}>
                    <td style={{ fontWeight: 600 }}>{d.documentNumber}</td>
                    <td>{DOC_LABELS[d.documentType]?.[isArabic ? "ar" : "en"] || d.documentType}</td>
                    <td>{d.supplierName}</td>
                    <td>{formatLocalizedMoney(d.vatInputTotal, isArabic, { minDecimals: 2 })}</td>
                    <td>{formatLocalizedMoney(d.whtTotal, isArabic, { minDecimals: 2 })}</td>
                    <td style={{ fontWeight: 700 }}>{formatLocalizedMoney(d.netPayableToSupplier, isArabic, { minDecimals: 2 })}</td>
                    <td>{d.threeWayMatchStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "suppliers" && (
        <div className="card" style={{ padding: "16px" }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "الكود" : "Code"}</th>
                  <th>{isArabic ? "اسم المورد" : "Supplier"}</th>
                  <th>{isArabic ? "الرقم الضريبي" : "Tax ID"}</th>
                  <th>{isArabic ? "البنك" : "Bank"}</th>
                  <th>IBAN</th>
                  <th>{isArabic ? "نسبة الخصم والإضافة" : "WHT %"}</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s, idx) => (
                  <tr key={s.id || s._id || s.code || `sup-row-${idx}`}>
                    <td>{s.code}</td>
                    <td style={{ fontWeight: 600 }}>{s.nameAr}</td>
                    <td>{s.taxRegistrationNumber || "—"}</td>
                    <td>{s.bankName || "—"}</td>
                    <td><code>{s.iban || "—"}</code></td>
                    <td>{s.defaultWhtRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "form41" && form41 && (
        <div className="card" style={{ padding: "16px" }}>
          <div style={{ marginBottom: "12px", fontWeight: 700 }}>
            {isArabic
              ? `إجمالي ضريبة الخصم والإضافة المستقطعة (نموذج 41): ${formatLocalizedMoney(form41.totalWhtDeducted, isArabic, { minDecimals: 2 })}`
              : `Total Withholding Tax (Form 41): ${formatLocalizedMoney(form41.totalWhtDeducted, isArabic, { minDecimals: 2 })}`}
          </div>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "رقم الفاتورة" : "Bill #"}</th>
                  <th>{isArabic ? "التاريخ" : "Date"}</th>
                  <th>{isArabic ? "المورد" : "Supplier"}</th>
                  <th>{isArabic ? "الرقم الضريبي" : "Tax ID"}</th>
                  <th>{isArabic ? "القيمة الخاضعة" : "Taxable"}</th>
                  <th>{isArabic ? "قيمة الخصم والإضافة" : "WHT Deducted"}</th>
                </tr>
              </thead>
              <tbody>
                {(Array.isArray(form41?.rows) ? form41.rows : []).map((r, idx) => (
                  <tr key={r.documentNumber || `f41-${idx}`}>
                    <td>{r.documentNumber}</td>
                    <td>{String(r.documentDate).slice(0, 10)}</td>
                    <td>{r.supplierName}</td>
                    <td>{r.supplierTaxNumber}</td>
                    <td>{formatLocalizedMoney(r.taxableAmount, isArabic, { minDecimals: 2 })}</td>
                    <td style={{ fontWeight: 700 }}>{formatLocalizedMoney(r.whtAmount, isArabic, { minDecimals: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "lcs" && (
        <div className="card" style={{ padding: "16px" }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "رقم الاعتماد" : "LC #"}</th>
                  <th>{isArabic ? "البنك" : "Bank"}</th>
                  <th>{isArabic ? "المورد" : "Supplier"}</th>
                  <th>{isArabic ? "المبلغ" : "Amount"}</th>
                  <th>{isArabic ? "الحالة" : "Status"}</th>
                  <th>{isArabic ? "إجراء" : "Action"}</th>
                </tr>
              </thead>
              <tbody>
                {lcs.map((lc, idx) => (
                  <tr key={lc.id || lc._id || lc.lcNumber || `lc-${idx}`}>
                    <td style={{ fontWeight: 600 }}>{lc.lcNumber}</td>
                    <td>{lc.bankName}</td>
                    <td>{lc.supplierName}</td>
                    <td>{lc.amount} {lc.currency} ({formatLocalizedMoney(lc.amountBase, isArabic, { minDecimals: 2 })})</td>
                    <td>{lc.status}</td>
                    <td>
                      {lc.status !== "SETTLED" && (
                        <button type="button" className="primary-btn" style={{ padding: "4px 8px", fontSize: "0.78rem" }} onClick={() => handleSettleLc(lc.id)}>
                          {isArabic ? "تسوية بالمخزون" : "Settle"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: ADD SUPPLIER */}
      {showSupplierModal && (
        <div className="customer-modal-overlay" role="dialog" aria-modal="true">
          <div className="customer-modal-card" style={{ maxWidth: "520px", width: "95%" }}>
            <div className="customer-modal-header">
              <h2>{isArabic ? "إضافة مورد جديد" : "Add Supplier"}</h2>
              <button type="button" className="customer-modal-close" onClick={() => setShowSupplierModal(false)}>×</button>
            </div>
            <form onSubmit={handleAddSupplier} style={{ padding: "16px", display: "grid", gap: "10px" }}>
              <input className="form-input" placeholder={isArabic ? "كود المورد (مثال: SUP-001)" : "Code"} required value={supForm.code} onChange={(e) => setSupForm((p) => ({ ...p, code: e.target.value }))} />
              <input className="form-input" placeholder={isArabic ? "اسم المورد بالعربية" : "Supplier Name"} required value={supForm.nameAr} onChange={(e) => setSupForm((p) => ({ ...p, nameAr: e.target.value }))} />
              <input className="form-input" placeholder={isArabic ? "الرقم الضريبي (9 أرقام)" : "Tax ID (9 digits)"} value={supForm.taxRegistrationNumber} onChange={(e) => setSupForm((p) => ({ ...p, taxRegistrationNumber: e.target.value }))} />
              <input className="form-input" placeholder={isArabic ? "اسم البنك" : "Bank Name"} value={supForm.bankName} onChange={(e) => setSupForm((p) => ({ ...p, bankName: e.target.value }))} />
              <input className="form-input" placeholder="IBAN (EG + 27 digits)" value={supForm.iban} onChange={(e) => setSupForm((p) => ({ ...p, iban: e.target.value }))} />
              <input type="number" step="0.5" className="form-input" placeholder={isArabic ? "نسبة الخصم والإضافة %" : "Default WHT %"} value={supForm.defaultWhtRate} onChange={(e) => setSupForm((p) => ({ ...p, defaultWhtRate: e.target.value }))} />
              <button type="submit" className="primary-btn" disabled={submitting}>{isArabic ? "حفظ المورد" : "Save Supplier"}</button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NEW PURCHASE DOCUMENT */}
      {showDocModal && (
        <div className="customer-modal-overlay" role="dialog" aria-modal="true">
          <div className="customer-modal-card" style={{ maxWidth: "580px", width: "95%" }}>
            <div className="customer-modal-header">
              <h2>{isArabic ? "مستند مشتريات جديد" : "New Purchase Document"}</h2>
              <button type="button" className="customer-modal-close" onClick={() => setShowDocModal(false)}>×</button>
            </div>
            <form onSubmit={handleCreateDoc} style={{ padding: "16px", display: "grid", gap: "10px" }}>
              <select className="form-input" value={docForm.documentType} onChange={(e) => setDocForm((p) => ({ ...p, documentType: e.target.value }))}>
                {Object.entries(DOC_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{isArabic ? v.ar : v.en}</option>
                ))}
              </select>
              <select className="form-input" value={docForm.supplierId} onChange={(e) => setDocForm((p) => ({ ...p, supplierId: e.target.value }))}>
                <option value="">{isArabic ? "اختر المورد..." : "Select supplier..."}</option>
                {suppliers.map((s, idx) => {
                  const sid = s.id || s._id || `sup-${idx}`;
                  return <option key={sid} value={s.id || s._id || ""}>{s.nameAr}</option>;
                })}
              </select>
              <select className="form-input" value={docForm.productId} onChange={(e) => setDocForm((p) => ({ ...p, productId: e.target.value }))}>
                <option value="">{isArabic ? "اختر الصنف (أو اتركه لخدمة)..." : "Select product..."}</option>
                {(Array.isArray(products) ? products : []).map((pr, idx) => {
                  const pid = pr.id || pr._id || `prod-${idx}`;
                  return <option key={pid} value={pr.id || pr._id || ""}>{pr.name}</option>;
                })}
              </select>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <input type="number" min="1" className="form-input" placeholder={isArabic ? "الكمية" : "Qty"} required value={docForm.quantity} onChange={(e) => setDocForm((p) => ({ ...p, quantity: e.target.value }))} />
                <input type="number" step="0.01" min="0" className="form-input" placeholder={isArabic ? "سعر التكلفة" : "Unit Cost"} required value={docForm.unitCost} onChange={(e) => setDocForm((p) => ({ ...p, unitCost: e.target.value }))} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
                <input type="number" step="0.5" className="form-input" placeholder="VAT %" value={docForm.vatRate} onChange={(e) => setDocForm((p) => ({ ...p, vatRate: e.target.value }))} />
                <input type="number" step="0.5" className="form-input" placeholder="WHT %" value={docForm.whtRate} onChange={(e) => setDocForm((p) => ({ ...p, whtRate: e.target.value }))} />
                <input type="number" step="0.01" className="form-input" placeholder={isArabic ? "تكلفة شحن/جمارك" : "Landed Cost"} value={docForm.landedCostAmount} onChange={(e) => setDocForm((p) => ({ ...p, landedCostAmount: e.target.value }))} />
              </div>
              <button type="submit" className="primary-btn" disabled={submitting}>{isArabic ? "حفظ وترحيل" : "Save & Post"}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
