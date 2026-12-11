import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { useData } from "../context/dataContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";
import { openTaxInvoicePrintWindow } from "../utils/taxInvoicePrintTemplate";
import ExportMenu from "../components/ExportMenu";

const DOC_TYPE_LABELS = {
  TAX_INVOICE: { ar: "فاتورة ضريبية", en: "Tax Invoice" },
  SERVICE_INVOICE: { ar: "فاتورة خدمة", en: "Service Invoice" },
  POS_RECEIPT: { ar: "إيصال POS", en: "POS Receipt" },
  QUOTATION: { ar: "عرض سعر", en: "Quotation" },
  SALES_ORDER: { ar: "أمر بيع", en: "Sales Order" },
  CREDIT_NOTE: { ar: "إشعار دائن (مرتجع)", en: "Credit Note" },
  DEBIT_NOTE: { ar: "إشعار مدين", en: "Debit Note" },
};

const ETA_BADGE = {
  NOT_SUBMITTED: { ar: "غير مرسلة لـ ETA", en: "Not Submitted", bg: "#f1f5f9", color: "#475569" },
  SUBMITTED: { ar: "قيد المراجعة", en: "Submitted", bg: "#dbeafe", color: "#1d4ed8" },
  VALID: { ar: "صالحة (Valid)", en: "Valid", bg: "#dcfce7", color: "#15803d" },
  INVALID: { ar: "غير صالحة", en: "Invalid", bg: "#fee2e2", color: "#b91c1c" },
  REJECTED: { ar: "مرفوضة", en: "Rejected", bg: "#fee2e2", color: "#b91c1c" },
  CANCELLED: { ar: "ملغاة", en: "Cancelled", bg: "#fef3c7", color: "#b45309" },
};

function createLine() {
  return { productId: "", description: "", quantity: 1, bonusQuantity: 0, unitPrice: "", discountRate: 0, vatRate: 14 };
}

export default function SalesErp() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const toast = useToast();
  const { customers, products } = useData();

  const [activeTab, setActiveTab] = useState("documents");
  const [loading, setLoading] = useState(true);
  const [company, setCompany] = useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [balances, setBalances] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [docTypeFilter, setDocTypeFilter] = useState("");
  const [search, setSearch] = useState("");

  // Modal state
  const [showDocModal, setShowDocModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [docForm, setDocForm] = useState({
    documentType: "TAX_INVOICE",
    invoiceDate: new Date().toISOString().slice(0, 10),
    paymentType: "CREDIT",
    customerId: "",
    customerName: "",
    warehouseId: "",
    notes: "",
    lines: [createLine()],
  });

  // Receive Stock form
  const [stockForm, setStockForm] = useState({
    warehouseId: "",
    productId: "",
    quantity: 10,
    unitCost: "",
    batchNumber: "",
  });

  const fetchAll = useCallback(async () => {
    const [orgRes, whRes, balRes, docRes] = await Promise.all([
      api.get("/org/bootstrap"),
      api.get("/erp-sales/warehouses"),
      api.get("/erp-sales/stock-balances"),
      api.get("/erp-sales/documents?limit=150"),
    ]);

    return {
      company: orgRes.data?.company || null,
      warehouses: whRes.data || [],
      balances: balRes.data || [],
      documents: docRes.data?.items || [],
    };
  }, []);

  const filteredDocuments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (docTypeFilter && d.documentType !== docTypeFilter) return false;
      if (!q) return true;
      return (
        (d.invoiceNumber || "").toLowerCase().includes(q) ||
        (d.customerName || "").toLowerCase().includes(q)
      );
    });
  }, [documents, docTypeFilter, search]);

  const exportDocRows = useMemo(
    () =>
      filteredDocuments.map((d) => ({
        [isArabic ? "الرقم" : "Number"]: d.invoiceNumber,
        [isArabic ? "النوع" : "Type"]: d.documentType,
        [isArabic ? "التاريخ" : "Date"]: String(d.invoiceDate).slice(0, 10),
        [isArabic ? "العميل" : "Customer"]: d.customerName,
        [isArabic ? "الضريبة" : "VAT"]: d.vatTotal,
        [isArabic ? "الإجمالي" : "Grand Total"]: d.grandTotal,
        [isArabic ? "حالة ETA" : "ETA Status"]: d.etaStatus,
      })),
    [filteredDocuments, isArabic]
  );

  const reloadAll = useCallback(async () => {
    try {
      const data = await fetchAll();
      setCompany(data.company);
      setWarehouses(data.warehouses);
      setBalances(data.balances);
      setDocuments(data.documents);
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  }, [fetchAll, isArabic, toast]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((data) => {
        if (!active) return;
        setCompany(data.company);
        setWarehouses(data.warehouses);
        setBalances(data.balances);
        setDocuments(data.documents);
        if (data.warehouses.length > 0) {
          setDocForm((p) => (p.warehouseId ? p : { ...p, warehouseId: data.warehouses[0].id }));
          setStockForm((p) => (p.warehouseId ? p : { ...p, warehouseId: data.warehouses[0].id }));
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

  const liveTotals = useMemo(() => {
    let subtotal = 0;
    let discount = 0;
    let vat = 0;
    for (const l of docForm.lines) {
      const gross = (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0);
      const disc = gross * ((Number(l.discountRate) || 0) / 100);
      const taxable = gross - disc;
      const lineVat = taxable * ((Number(l.vatRate) || 0) / 100);
      subtotal += gross;
      discount += disc;
      vat += lineVat;
    }
    return {
      subtotal,
      discount,
      vat,
      grandTotal: subtotal - discount + vat,
    };
  }, [docForm.lines]);

  const handleSelectProduct = (idx, productId) => {
    const prod = products.find((p) => String(p.id) === String(productId));
    setDocForm((prev) => ({
      ...prev,
      lines: prev.lines.map((l, i) =>
        i !== idx
          ? l
          : {
              ...l,
              productId,
              description: prod?.name || l.description,
              unitPrice: prod?.price ?? l.unitPrice,
              vatRate: prod?.vatRate ?? 14,
            }
      ),
    }));
  };

  const handleCreateDocument = async (e, printAfter = false) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data: created } = await api.post("/erp-sales/documents", {
        ...docForm,
        customerId: docForm.customerId || null,
        customerName:
          customers.find((c) => String(c.id) === String(docForm.customerId))?.name ||
          docForm.customerName ||
          "عميل نقدي",
        lines: docForm.lines.map((l) => ({
          productId: l.productId || null,
          description: l.description,
          quantity: Number(l.quantity),
          bonusQuantity: Number(l.bonusQuantity) || 0,
          unitPrice: Number(l.unitPrice) || 0,
          discountRate: Number(l.discountRate) || 0,
          vatRate: Number(l.vatRate) || 0,
        })),
      });
      toast.success(
        isArabic
          ? "تم إصدار المستند وترحيل القيد المحاسبي وقيد التكلفة بنجاح"
          : "Document posted with GL & COGS journals"
      );
      setShowDocModal(false);
      setDocForm((p) => ({ ...p, notes: "", lines: [createLine()] }));
      await reloadAll();
      if (printAfter && created) {
        openTaxInvoicePrintWindow(created, company || {});
      }
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConvertToInvoice = async (doc) => {
    try {
      await api.post(`/erp-sales/documents/${doc.id}/convert`, { targetType: "TAX_INVOICE" });
      toast.success(isArabic ? "تم تحويل المستند إلى فاتورة ضريبية بنجاح" : "Converted to Tax Invoice");
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  const handleReceiveStock = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/erp-sales/stock-receive", {
        ...stockForm,
        quantity: Number(stockForm.quantity),
        unitCost: Number(stockForm.unitCost) || 0,
      });
      toast.success(isArabic ? "تم استلام المخزون وتحديث المتوسط المرجح للتكلفة" : "Stock received & weighted average updated");
      setStockForm((p) => ({ ...p, quantity: 10, unitCost: "", batchNumber: "" }));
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
        <i className="fa-solid fa-spinner fa-spin" aria-hidden="true" />
        <span>{isArabic ? "جاري تحميل المبيعات الضريبية والمخازن..." : "Loading Tax Sales & Warehouses..."}</span>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 className="page-title">{isArabic ? "المبيعات الضريبية والمخازن (ERP)" : "Tax Sales & Warehouses (ERP)"}</h1>
          <p className="page-subtitle">
            {isArabic
              ? "فواتير ضريبية متعددة الأسطر (ض.ق.م 14% + خصم + بونص)، عروض أسعار، إشعارات دائنة، ومخازن بالمتوسط المرجح مع قيد COGS آلي"
              : "Multi-line Egyptian Tax Invoices (14% VAT, Discount, Bonus), Quotations, Credit Notes, Multi-Warehouse & Auto COGS"}
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <ExportMenu
            rows={exportDocRows}
            fileName="NEXORA-Sales-Documents"
            title={isArabic ? "تقرير مستندات المبيعات الضريبية" : "Tax Sales Report"}
          />
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              setDocForm((p) => ({ ...p, documentType: "TAX_INVOICE", paymentType: "CREDIT" }));
              setShowDocModal(true);
            }}
          >
            + {isArabic ? "فاتورة ضريبية" : "Tax Invoice"}
          </button>
          <button
            type="button"
            className="pagination-btn"
            onClick={() => {
              setDocForm((p) => ({ ...p, documentType: "QUOTATION" }));
              setShowDocModal(true);
            }}
          >
            + {isArabic ? "عرض سعر" : "Quotation"}
          </button>
          <button
            type="button"
            className="pagination-btn"
            onClick={() => {
              setDocForm((p) => ({ ...p, documentType: "POS_RECEIPT", paymentType: "CASH" }));
              setShowDocModal(true);
            }}
          >
            <i className="fa-solid fa-cash-register" aria-hidden="true" /> POS
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
        {[
          { id: "documents", ar: `المستندات والفواتير (${documents.length})`, en: `Documents (${documents.length})`, icon: "fa-file-invoice" },
          { id: "warehouses", ar: `المخازن والأرصدة (${balances.length})`, en: `Warehouses & Stock (${balances.length})`, icon: "fa-warehouse" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={activeTab === t.id ? "primary-btn" : "pagination-btn"}
            onClick={() => setActiveTab(t.id)}
          >
            <i className={`fa-solid ${t.icon}`} aria-hidden="true" /> {isArabic ? t.ar : t.en}
          </button>
        ))}
      </div>

      {/* TAB 1: SALES DOCUMENTS */}
      {activeTab === "documents" && (
        <div className="card" style={{ padding: "16px" }}>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "14px" }}>
            <input
              type="text"
              className="form-input"
              style={{ maxWidth: "240px" }}
              placeholder={isArabic ? "بحث برقم الفاتورة أو العميل..." : "Search invoice # or customer..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select className="form-input" style={{ maxWidth: "180px" }} value={docTypeFilter} onChange={(e) => setDocTypeFilter(e.target.value)}>
              <option value="">{isArabic ? "كل المستندات" : "All Types"}</option>
              {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{isArabic ? v.ar : v.en}</option>
              ))}
            </select>
          </div>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "الرقم" : "Number"}</th>
                  <th>{isArabic ? "النوع" : "Type"}</th>
                  <th>{isArabic ? "التاريخ" : "Date"}</th>
                  <th>{isArabic ? "العميل" : "Customer"}</th>
                  <th>{isArabic ? "ض.ق.م" : "VAT"}</th>
                  <th>{isArabic ? "الإجمالي" : "Grand Total"}</th>
                  <th>{isArabic ? "حالة ETA" : "ETA Status"}</th>
                  <th>{isArabic ? "إجراءات" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {filteredDocuments.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: "center", padding: "24px", color: "#64748b" }}>
                      {isArabic ? "لا توجد مستندات مبيعات بعد" : "No sales documents yet"}
                    </td>
                  </tr>
                ) : (
                  filteredDocuments.map((doc) => {
                    const eta = ETA_BADGE[doc.etaStatus] || ETA_BADGE.NOT_SUBMITTED;
                    return (
                      <tr key={doc.id}>
                        <td style={{ fontWeight: 600 }}>{doc.invoiceNumber}</td>
                        <td>{DOC_TYPE_LABELS[doc.documentType]?.[isArabic ? "ar" : "en"] || doc.documentType}</td>
                        <td>{String(doc.invoiceDate).slice(0, 10)}</td>
                        <td>{doc.customerName}</td>
                        <td>{formatLocalizedMoney(doc.vatTotal, isArabic, { minDecimals: 2 })}</td>
                        <td style={{ fontWeight: 700 }}>{formatLocalizedMoney(doc.grandTotal, isArabic, { minDecimals: 2 })}</td>
                        <td>
                          <span style={{ padding: "3px 10px", borderRadius: "999px", fontSize: "0.75rem", fontWeight: 600, background: eta.bg, color: eta.color }}>
                            {isArabic ? eta.ar : eta.en}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "6px" }}>
                            <button
                              type="button"
                              className="pagination-btn"
                              style={{ padding: "4px 8px", fontSize: "0.78rem" }}
                              onClick={() => openTaxInvoicePrintWindow(doc, company || {})}
                            >
                              <i className="fa-solid fa-print" aria-hidden="true" />
                            </button>
                            {(doc.documentType === "QUOTATION" || doc.documentType === "SALES_ORDER") && doc.status !== "CONVERTED" && (
                              <button
                                type="button"
                                className="primary-btn"
                                style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                                onClick={() => handleConvertToInvoice(doc)}
                              >
                                {isArabic ? "تحويل لفاتورة" : "Convert"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: WAREHOUSES & STOCK BALANCES */}
      {activeTab === "warehouses" && (
        <div className="card" style={{ padding: "16px" }}>
          <h3 style={{ marginTop: 0 }}>{isArabic ? "استلام مخزون (تحديث المتوسط المرجح للتكلفة)" : "Receive Stock (Weighted Average Cost)"}</h3>
          <form onSubmit={handleReceiveStock} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "10px", marginBottom: "18px", alignItems: "end" }}>
            <div>
              <label>{isArabic ? "المخزن" : "Warehouse"}</label>
              <select className="form-input" value={stockForm.warehouseId} onChange={(e) => setStockForm((p) => ({ ...p, warehouseId: e.target.value }))}>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.code} — {w.nameAr}</option>
                ))}
              </select>
            </div>
            <div>
              <label>{isArabic ? "الصنف" : "Product"}</label>
              <select className="form-input" required value={stockForm.productId} onChange={(e) => setStockForm((p) => ({ ...p, productId: e.target.value }))}>
                <option value="">{isArabic ? "اختر الصنف..." : "Select product..."}</option>
                {products.map((pr) => (
                  <option key={pr.id} value={pr.id}>{pr.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label>{isArabic ? "الكمية" : "Quantity"}</label>
              <input type="number" min="1" className="form-input" required value={stockForm.quantity} onChange={(e) => setStockForm((p) => ({ ...p, quantity: e.target.value }))} />
            </div>
            <div>
              <label>{isArabic ? "تكلفة الوحدة" : "Unit Cost"}</label>
              <input type="number" step="0.01" min="0" className="form-input" required value={stockForm.unitCost} onChange={(e) => setStockForm((p) => ({ ...p, unitCost: e.target.value }))} />
            </div>
            <button type="submit" className="primary-btn" disabled={submitting}>
              {isArabic ? "استلام بالمخزن" : "Receive"}
            </button>
          </form>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "المخزن" : "Warehouse"}</th>
                  <th>{isArabic ? "الصنف" : "Product"}</th>
                  <th>{isArabic ? "الرصيد المتاح" : "Qty On Hand"}</th>
                  <th>{isArabic ? "متوسط التكلفة" : "Weighted Avg Cost"}</th>
                  <th>{isArabic ? "قيمة المخزون" : "Total Value"}</th>
                </tr>
              </thead>
              <tbody>
                {balances.map((b) => (
                  <tr key={b.id}>
                    <td>{b.warehouseId?.nameAr || "—"}</td>
                    <td>{b.productId?.name || "—"}</td>
                    <td style={{ fontWeight: 700 }}>{b.quantityOnHand}</td>
                    <td>{formatLocalizedMoney(b.averageCost, isArabic, { minDecimals: 2 })}</td>
                    <td style={{ fontWeight: 600 }}>{formatLocalizedMoney(b.totalValue, isArabic, { minDecimals: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: NEW SALES DOCUMENT */}
      {showDocModal && (
        <div className="customer-modal-overlay" role="dialog" aria-modal="true">
          <div className="customer-modal-card" style={{ maxWidth: "900px", width: "96%" }}>
            <div className="customer-modal-header">
              <h2>{DOC_TYPE_LABELS[docForm.documentType]?.[isArabic ? "ar" : "en"] || docForm.documentType}</h2>
              <button type="button" className="customer-modal-close" onClick={() => setShowDocModal(false)}>×</button>
            </div>
            <form onSubmit={(e) => handleCreateDocument(e, false)} style={{ padding: "16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px", marginBottom: "12px" }}>
                <div>
                  <label>{isArabic ? "نوع المستند" : "Document Type"}</label>
                  <select className="form-input" value={docForm.documentType} onChange={(e) => setDocForm((p) => ({ ...p, documentType: e.target.value }))}>
                    {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{isArabic ? v.ar : v.en}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>{isArabic ? "التاريخ" : "Date"}</label>
                  <input type="date" className="form-input" required value={docForm.invoiceDate} onChange={(e) => setDocForm((p) => ({ ...p, invoiceDate: e.target.value }))} />
                </div>
                <div>
                  <label>{isArabic ? "طريقة الدفع" : "Payment"}</label>
                  <select className="form-input" value={docForm.paymentType} onChange={(e) => setDocForm((p) => ({ ...p, paymentType: e.target.value }))}>
                    <option value="CREDIT">{isArabic ? "آجل" : "Credit"}</option>
                    <option value="CASH">{isArabic ? "نقدًا" : "Cash"}</option>
                    <option value="BANK_TRANSFER">{isArabic ? "تحويل بنكي" : "Bank Transfer"}</option>
                    <option value="VISA">{isArabic ? "فيزا / POS" : "Visa / POS"}</option>
                    <option value="INSTAPAY">InstaPay</option>
                  </select>
                </div>
                <div>
                  <label>{isArabic ? "العميل" : "Customer"}</label>
                  <select className="form-input" value={docForm.customerId} onChange={(e) => setDocForm((p) => ({ ...p, customerId: e.target.value }))}>
                    <option value="">{isArabic ? "عميل نقدي" : "Walk-in Customer"}</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="table-responsive" style={{ marginBottom: "12px" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{isArabic ? "الصنف" : "Product"}</th>
                      <th>{isArabic ? "الكمية" : "Qty"}</th>
                      <th>{isArabic ? "بونص" : "Bonus"}</th>
                      <th>{isArabic ? "السعر" : "Price"}</th>
                      <th>{isArabic ? "خصم %" : "Disc %"}</th>
                      <th>{isArabic ? "ض.ق.م %" : "VAT %"}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {docForm.lines.map((line, idx) => (
                      <tr key={idx}>
                        <td>
                          <select className="form-input" value={line.productId} onChange={(e) => handleSelectProduct(idx, e.target.value)}>
                            <option value="">{isArabic ? "بند خدمة / اختر صنف" : "Service / Select item"}</option>
                            {products.map((pr) => (
                              <option key={pr.id} value={pr.id}>{pr.name}</option>
                            ))}
                          </select>
                          {!line.productId && (
                            <input
                              type="text"
                              className="form-input"
                              style={{ marginTop: "4px" }}
                              placeholder={isArabic ? "وصف الخدمة..." : "Service description..."}
                              required
                              value={line.description}
                              onChange={(e) =>
                                setDocForm((p) => ({
                                  ...p,
                                  lines: p.lines.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)),
                                }))
                              }
                            />
                          )}
                        </td>
                        <td>
                          <input type="number" min="1" className="form-input" style={{ width: "70px" }} value={line.quantity} onChange={(e) => setDocForm((p) => ({ ...p, lines: p.lines.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)) }))} />
                        </td>
                        <td>
                          <input type="number" min="0" className="form-input" style={{ width: "65px" }} value={line.bonusQuantity} onChange={(e) => setDocForm((p) => ({ ...p, lines: p.lines.map((l, i) => (i === idx ? { ...l, bonusQuantity: e.target.value } : l)) }))} />
                        </td>
                        <td>
                          <input type="number" step="0.01" min="0" required className="form-input" style={{ width: "100px" }} value={line.unitPrice} onChange={(e) => setDocForm((p) => ({ ...p, lines: p.lines.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l)) }))} />
                        </td>
                        <td>
                          <input type="number" step="0.5" min="0" max="100" className="form-input" style={{ width: "70px" }} value={line.discountRate} onChange={(e) => setDocForm((p) => ({ ...p, lines: p.lines.map((l, i) => (i === idx ? { ...l, discountRate: e.target.value } : l)) }))} />
                        </td>
                        <td>
                          <input type="number" step="0.5" min="0" max="100" className="form-input" style={{ width: "70px" }} value={line.vatRate} onChange={(e) => setDocForm((p) => ({ ...p, lines: p.lines.map((l, i) => (i === idx ? { ...l, vatRate: e.target.value } : l)) }))} />
                        </td>
                        <td>
                          {docForm.lines.length > 1 && (
                            <button type="button" className="pagination-btn" onClick={() => setDocForm((p) => ({ ...p, lines: p.lines.filter((_, i) => i !== idx) }))}>×</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "14px" }}>
                <button type="button" className="pagination-btn" onClick={() => setDocForm((p) => ({ ...p, lines: [...p.lines, createLine()] }))}>
                  + {isArabic ? "إضافة سطر" : "Add Line"}
                </button>
                <div style={{ fontWeight: 700 }}>
                  {isArabic ? "المجموع:" : "Sub:"} {liveTotals.subtotal.toFixed(2)} | {isArabic ? "الضريبة:" : "VAT:"} {liveTotals.vat.toFixed(2)} | {isArabic ? "الصافي:" : "Total:"} {formatLocalizedMoney(liveTotals.grandTotal, isArabic, { minDecimals: 2 })}
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <button type="button" className="pagination-btn" onClick={() => setShowDocModal(false)}>{isArabic ? "إلغاء" : "Cancel"}</button>
                <button type="submit" className="pagination-btn" disabled={submitting}>{isArabic ? "حفظ وترحيل" : "Save & Post"}</button>
                <button type="button" className="primary-btn" disabled={submitting} onClick={(e) => handleCreateDocument(e, true)}>
                  <i className="fa-solid fa-print" aria-hidden="true" /> {isArabic ? "حفظ وطباعة" : "Save & Print"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
