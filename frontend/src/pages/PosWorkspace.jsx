import AppIcon from "../components/AppIcon";
import ExportMenu from "../components/ExportMenu";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import { useAuth } from "../context/authContext";
import { useData } from "../context/dataContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";

export default function PosWorkspace() {
  const { user } = useAuth();
  const { products = [] } = useData();
  const { language } = useLanguage();
  const ar = language === "ar";
  const toast = useToast();

  const isCashier = user?.role === "cashier";

  const [tab, setTab] = useState("pos");
  const [shifts, setShifts] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [representatives, setRepresentatives] = useState([]);
  const [selectedRepId, setSelectedRepId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [closingShift, setClosingShift] = useState(null);
  const [closingCash, setClosingCash] = useState("0");
  const [showOpenModal, setShowOpenModal] = useState(false);

  // Live POS Selling state (active when cashier has an OPEN shift)
  const [productSearch, setProductSearch] = useState("");
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState("");
  const [paymentType, setPaymentType] = useState("CASH");
  const [checkingOut, setCheckingOut] = useState(false);

  // POS Return (CREDIT_NOTE) state
  const [returnForm, setReturnForm] = useState({
    originalInvoiceId: "",
    productId: "",
    quantity: "1",
    unitPrice: "",
    paymentType: "CASH",
    reason: "",
  });
  const [returning, setReturning] = useState(false);
  const [expandedShiftId, setExpandedShiftId] = useState(null);
  const [selectedCashier, setSelectedCashier] = useState("ALL");

  const [shiftForm, setShiftForm] = useState({
    name: ar ? "وردية الصباح" : "Morning Shift",
    shiftDate: new Date().toISOString().slice(0, 10),
    startTime: "09:00",
    endTime: "17:00",
    openingCash: "",
  });

  const fetchPosData = useCallback(async () => {
    const params = new URLSearchParams();
    if (fromDate) params.set("fromDate", fromDate);
    if (toDate) params.set("toDate", toDate);
    const [shiftRes, docRes, repsRes] = await Promise.all([
      api.get(`/erp-sales/pos/shifts${params.size ? `?${params}` : ""}`),
      api.get("/erp-sales/documents?limit=300"),
      api.get("/org/representatives").catch(() => ({ data: [] })),
    ]);
    return {
      shifts: Array.isArray(shiftRes.data) ? shiftRes.data : [],
      documents: Array.isArray(docRes.data?.items) ? docRes.data.items : [],
      representatives: Array.isArray(repsRes.data) ? repsRes.data : [],
    };
  }, [fromDate, toDate]);

  const reload = useCallback(async () => {
    const data = await fetchPosData();
    setShifts(data.shifts);
    setDocuments(data.documents);
    setRepresentatives(data.representatives);
  }, [fetchPosData]);

  useEffect(() => {
    let active = true;
    fetchPosData()
      .then((data) => {
        if (active) {
          setShifts(data.shifts);
          setDocuments(data.documents);
          setRepresentatives(data.representatives);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fetchPosData]);

  const matchedRep = useMemo(() => {
    const myId = String(user?.id || user?._id || "");
    if (user?.representativeId) {
      return representatives.find((r) => String(r._id || r.id) === String(user.representativeId)) || { _id: user.representativeId };
    }
    return (
      representatives.find((r) =>
        (r.linkedCashierIds || []).some((u) => String(u._id || u.id || u) === myId)
      ) || null
    );
  }, [representatives, user]);

  const isLinkedRep = Boolean(matchedRep || representatives.length > 0);
  const canOpenShift = isCashier && isLinkedRep;

  const activeShift = useMemo(() => {
    const myId = String(user?.id || user?._id || "");
    return shifts.find(
      (s) =>
        s.status === "OPEN" &&
        String(s.cashierId?.id || s.cashierId?._id || s.cashierId || "") === myId
    ) || null;
  }, [shifts, user]);

  const posStats = useMemo(() => {
    let openCount = 0;
    let totalOpeningCash = 0;
    for (const s of shifts) {
      if (s.status === "OPEN") openCount += 1;
      totalOpeningCash += Number(s.openingCash || 0);
    }
    const posSalesTotal = documents
      .filter((d) => d.shiftId || d.documentType === "POS_RECEIPT")
      .reduce((sum, d) => sum + Number(d.totalAmount || d.grandTotal || 0), 0);
    return { total: shifts.length, openCount, totalOpeningCash, posSalesTotal };
  }, [documents, shifts]);

  const filteredProducts = useMemo(() => {
    const list = Array.isArray(products) ? products : [];
    const q = productSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.sku || "").toLowerCase().includes(q) ||
        String(p.barcode || "").toLowerCase().includes(q) ||
        String(p.category || "").toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + Number(item.unitPrice || 0) * Number(item.quantity || 0), 0),
    [cart]
  );

  function addToCart(product) {
    const pid = String(product.id || product._id);
    if (!pid) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === pid);
      if (existing) {
        return prev.map((i) =>
          i.productId === pid ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productId: pid,
          description: product.name,
          unitPrice: Number(product.price || 0),
          quantity: 1,
          taxRate: product.taxable === false ? 0 : Number(product.vatRate ?? 14),
        },
      ];
    });
  }

  function updateCartQty(productId, delta) {
    setCart((prev) =>
      prev
        .map((i) =>
          i.productId === productId ? { ...i, quantity: i.quantity + delta } : i
        )
        .filter((i) => i.quantity > 0)
    );
  }

  function removeFromCart(productId) {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  }

  async function handleCheckout() {
    if (!activeShift || cart.length === 0) return;
    setCheckingOut(true);
    try {
      await api.post("/erp-sales/documents", {
        documentType: "POS_RECEIPT",
        source: "POS",
        paymentType,
        customerName: customerName.trim() || (ar ? "عميل نقدي" : "Walk-in Customer"),
        shiftId: activeShift.id || activeShift._id,
        lines: cart.map((item) => ({
          productId: item.productId,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          vatRate: item.taxRate,
        })),
      });
      toast.success(
        ar ? "تم إصدار إيصال البيع وإضافته للوردية بنجاح" : "POS receipt issued and linked to shift"
      );
      setCart([]);
      setCustomerName("");
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar, "تعذر إتمام البيع.", "Failed to complete sale."));
    } finally {
      setCheckingOut(false);
    }
  }

  const returnDocuments = useMemo(
    () => documents.filter((d) => d.documentType === "CREDIT_NOTE"),
    [documents]
  );

  const saleInvoices = useMemo(
    () => documents.filter((d) => d.documentType === "POS_RECEIPT" || d.documentType === "TAX_INVOICE"),
    [documents]
  );

  async function handleCreateReturn(e) {
    e.preventDefault();
    const qty = Number(returnForm.quantity);
    if (!returnForm.productId) {
      toast.error(ar ? "يرجى اختيار الصنف المراد إرجاعه." : "Please select the item to return.");
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error(ar ? "يرجى إدخال كمية صحيحة أكبر من صفر." : "Please enter a valid positive quantity.");
      return;
    }
    const prod = products.find((p) => String(p.id || p._id) === String(returnForm.productId));
    const unitPrice = returnForm.unitPrice !== "" ? Number(returnForm.unitPrice) : Number(prod?.price || 0);
    const origInv = saleInvoices.find((d) => String(d.id || d._id) === String(returnForm.originalInvoiceId));

    setReturning(true);
    try {
      await api.post("/erp-sales/documents", {
        documentType: "CREDIT_NOTE",
        source: "POS",
        paymentType: returnForm.paymentType,
        originalInvoiceId: returnForm.originalInvoiceId || null,
        customerName: origInv?.customerName || (ar ? "عميل نقدي" : "Walk-in Customer"),
        shiftId: activeShift?.id || activeShift?._id || null,
        notes: returnForm.reason.trim() || (ar ? "مرتجع نقطة بيع (POS)" : "POS Return"),
        lines: [
          {
            productId: returnForm.productId,
            description: prod?.name || (ar ? "صنف مرتجع" : "Returned item"),
            quantity: qty,
            unitPrice,
            vatRate: prod?.taxable === false ? 0 : Number(prod?.vatRate ?? 14),
          },
        ],
      });
      toast.success(
        ar ? "تم تسجيل المرتجع وإرجاع الكمية للمخزون بنجاح" : "Return recorded and stock restored"
      );
      setReturnForm({
        originalInvoiceId: "",
        productId: "",
        quantity: "1",
        unitPrice: "",
        paymentType: "CASH",
        reason: "",
      });
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar, "تعذر تسجيل المرتجع.", "Failed to record return."));
    } finally {
      setReturning(false);
    }
  }

  const openShift = async (e) => {
    e?.preventDefault();
    if (!isCashier) {
      toast.error(ar ? "يوزر الكاشير فقط هو المخول بفتح الورديات." : "Only a cashier can open shifts.");
      return;
    }
    if (!isLinkedRep) {
      toast.error(
        ar
          ? "يجب ربط حساب الكاشير بمندوب أولاً من شاشة المستخدمين والصلاحيات."
          : "Cashier account must be linked to a representative first."
      );
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/erp-sales/pos/shifts", {
        name: shiftForm.name.trim(),
        shiftDate: shiftForm.shiftDate,
        startTime: shiftForm.startTime,
        endTime: shiftForm.endTime,
        openingCash: Number(shiftForm.openingCash || 0),
        representativeId:
          selectedRepId ||
          String(matchedRep?._id || matchedRep?.id || representatives[0]?._id || representatives[0]?.id || "") ||
          undefined,
      });
      toast.success(ar ? "تم فتح الوردية بنجاح — يمكنك البدء في البيع الآن" : "Shift opened — ready to sell");
      setShiftForm((p) => ({ ...p, openingCash: "" }));
      setShowOpenModal(false);
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar, "تعذر فتح الوردية.", "Failed to open shift."));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmCloseShift = async (e) => {
    e.preventDefault();
    if (!closingShift) return;
    setSubmitting(true);
    try {
      await api.post(`/erp-sales/pos/shifts/${closingShift.id || closingShift._id}/close`, {
        closingCash: Number(closingCash || 0),
      });
      toast.success(
        ar ? "تم إغلاق الوردية ولا يمكن إعادة فتحها" : "Shift closed and cannot be reopened"
      );
      setClosingShift(null);
      setClosingCash("0");
      setCart([]);
      await reload();
    } catch (err) {
      toast.error(getLocalizedError(err, ar, "تعذر إغلاق الوردية.", "Failed to close shift."));
    } finally {
      setSubmitting(false);
    }
  };

  const reports = useMemo(
    () =>
      shifts.map((shift) => {
        const sid = shift.id || shift._id;
        const shiftDocs = documents.filter((doc) => String(doc.shiftId || "") === String(sid));
        const sales = shiftDocs
          .filter((doc) => doc.documentType !== "CREDIT_NOTE")
          .reduce((sum, doc) => sum + Number(doc.grandTotal || 0), 0);
        const returns = shiftDocs
          .filter((doc) => doc.documentType === "CREDIT_NOTE")
          .reduce((sum, doc) => sum + Number(doc.grandTotal || 0), 0);
        return { shift, sales, returns, net: sales - returns, invoices: shiftDocs };
      }),
    [shifts, documents]
  );

  const reportTotals = useMemo(
    () =>
      reports.reduce(
        (acc, r) => ({
          sales: acc.sales + r.sales,
          returns: acc.returns + r.returns,
          net: acc.net + r.net,
        }),
        { sales: 0, returns: 0, net: 0 }
      ),
    [reports]
  );

  const reportExportRows = useMemo(
    () =>
      reports.map(({ shift, sales, returns, net, invoices }) => ({
        [ar ? "الوردية" : "Shift"]: shift.name,
        [ar ? "التاريخ" : "Date"]: shift.shiftDate,
        [ar ? "أوقات العمل" : "Hours"]:
          shift.startTime || shift.endTime ? `${shift.startTime || "—"} – ${shift.endTime || "—"}` : "—",
        [ar ? "الكاشير" : "Cashier"]: shift.cashierName,
        [ar ? "إجمالي المبيعات" : "Total Sales"]: sales,
        [ar ? "إجمالي المرتجعات" : "Total Returns"]: returns,
        [ar ? "الصافي" : "Net"]: net,
        [ar ? "عدد الفواتير" : "Invoices Count"]: invoices.length,
        [ar ? "الحالة" : "Status"]: shift.status === "OPEN" ? (ar ? "مفتوحة" : "Open") : ar ? "مغلقة" : "Closed",
      })),
    [reports, ar]
  );

  const cashierOptions = useMemo(() => {
    const names = new Set();
    for (const s of shifts) if (s.cashierName) names.add(s.cashierName);
    for (const d of documents) if (d.cashierName) names.add(d.cashierName);
    return Array.from(names).sort();
  }, [shifts, documents]);

  const cashierStatement = useMemo(() => {
    const filtered = documents
      .filter((doc) => {
        if (selectedCashier !== "ALL" && String(doc.cashierName || "") !== selectedCashier) {
          return false;
        }
        const day = String(doc.invoiceDate || "").slice(0, 10);
        if (fromDate && day && day < fromDate) return false;
        if (toDate && day && day > toDate) return false;
        return true;
      })
      .sort((a, b) => String(a.invoiceDate || "").localeCompare(String(b.invoiceDate || "")));

    let running = 0;
    let totalSales = 0;
    let totalReturns = 0;
    const rows = [];

    for (const doc of filtered) {
      const isRet = doc.documentType === "CREDIT_NOTE";
      const amount = Number(doc.grandTotal || 0);
      if (isRet) {
        totalReturns += amount;
        running -= amount;
      } else {
        totalSales += amount;
        running += amount;
      }
      rows.push({
        doc,
        isRet,
        salesAmt: isRet ? 0 : amount,
        returnAmt: isRet ? amount : 0,
        runningBalance: running,
      });
    }

    return {
      rows,
      totalSales,
      totalReturns,
      netBalance: totalSales - totalReturns,
    };
  }, [documents, selectedCashier, fromDate, toDate]);

  const cashierExportRows = useMemo(
    () =>
      cashierStatement.rows.map(({ doc, isRet, salesAmt, returnAmt, runningBalance }) => ({
        [ar ? "التاريخ" : "Date"]: String(doc.invoiceDate || "").slice(0, 10),
        [ar ? "رقم المستند" : "Doc #"]: doc.invoiceNumber,
        [ar ? "نوع الحركة" : "Type"]: isRet ? (ar ? "مرتجع" : "Return") : ar ? "بيع" : "Sale",
        [ar ? "الكاشير" : "Cashier"]: doc.cashierName || "—",
        [ar ? "العميل" : "Customer"]: doc.customerName || "—",
        [ar ? "طريقة الدفع" : "Payment"]: doc.paymentType || "—",
        [ar ? "المبيعات (+)" : "Sales (+)"]: salesAmt,
        [ar ? "المرتجعات (-)" : "Returns (-)"]: returnAmt,
        [ar ? "الرصيد التراكمي" : "Running Balance"]: runningBalance,
      })),
    [cashierStatement.rows, ar]
  );

  return (
    <div className="page-container" dir={ar ? "rtl" : "ltr"}>
      <div
        className="page-heading"
        style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12, alignItems: "center" }}
      >
        <div>
          <span className="dashboard-eyebrow">
            {ar ? "نقاط البيع · إدارة الورديات" : "POS · SHIFTS"}
          </span>
          <h1>{ar ? "نقاط البيع والورديات (POS)" : "POS & Shifts"}</h1>
          <p>
            {ar
              ? "افتح الوردية للبدء في البيع المباشر من الأصناف وإصدار الإيصالات المرتبطة بالوردية."
              : "Open a shift to start selling directly from the items grid with linked shift receipts."}
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {!activeShift && (
            <button
              type="button"
              className="primary-btn"
              disabled={!canOpenShift}
              onClick={() => setShowOpenModal(true)}
              title={
                !isCashier
                  ? ar ? "متاح ليوزر الكاشير فقط" : "Cashier only"
                  : !isLinkedRep
                    ? ar ? "يجب ربط الكاشير بمندوب أولاً" : "Link representative first"
                    : ""
              }
            >
              <AppIcon name="fa-solid fa-plus" size={15} />
              <span>{ar ? "إضافة وردية" : "Add Shift"}</span>
            </button>
          )}
          <button
            type="button"
            className={tab === "pos" ? "primary-btn" : "pagination-btn"}
            onClick={() => setTab("pos")}
          >
            {ar ? "نقطة البيع والورديات" : "POS & Shifts"}
          </button>
          <button
            type="button"
            className={tab === "returns" ? "primary-btn" : "pagination-btn"}
            onClick={() => setTab("returns")}
          >
            <AppIcon name="fa-solid fa-rotate-left" size={14} />{" "}
            {ar ? `المرتجع (${returnDocuments.length})` : `Returns (${returnDocuments.length})`}
          </button>
          <button
            type="button"
            className={tab === "reports" ? "primary-btn" : "pagination-btn"}
            onClick={() => setTab("reports")}
          >
            {ar ? "تقارير الورديات" : "Shift Reports"}
          </button>
          <button
            type="button"
            className={tab === "statement" ? "primary-btn" : "pagination-btn"}
            onClick={() => setTab("statement")}
          >
            <AppIcon name="fa-solid fa-file-invoice-dollar" size={14} />{" "}
            {ar ? "كشف حساب الكاشير" : "Cashier Statement"}
          </button>
        </div>
      </div>

      {/* Role / Representative Notice Banner */}
      {!canOpenShift && (
        <div
          role="note"
          style={{
            marginBottom: 16,
            padding: "12px 16px",
            borderRadius: 10,
            border: "1px solid #fde68a",
            background: "#fffbeb",
            color: "#92400e",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <AppIcon name="fa-solid fa-triangle-exclamation" size={15} />{" "}
          {!isCashier
            ? ar
              ? "ملاحظة: يوزر الكاشير فقط هو القادر على فتح وردية جديدة والبيع المباشر (POS). حسابك الحالي للعرض والتقارير فقط."
              : "Note: Only a cashier user can open a POS shift and sell directly. Your current account is read-only here."
            : ar
              ? "تنبيه: يجب إضافة مندوب واحد على الأقل من شاشة المناديب وربطه بحساب الكاشير لتتمكن من فتح وردية."
              : "Warning: Please add a representative in the Representatives screen first before opening a shift."}
        </div>
      )}

      {/* POS KPI SUMMARY STRIP */}
      {tab === "pos" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div
            style={{
              background: activeShift ? "#ecfdf5" : "#f8fafc",
              border: `1px solid ${activeShift ? "#bbf7d0" : "#e2e8f0"}`,
              borderRadius: 14,
              padding: "14px 16px",
              textAlign: "start",
            }}
          >
            <div style={{ fontSize: "0.78rem", fontWeight: 700, color: activeShift ? "#15803d" : "#64748b" }}>
              {ar ? "الوردية النشطة الآن" : "Active Shift"}
            </div>
            <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "#0f172a", marginTop: 4 }}>
              {activeShift ? activeShift.name : ar ? "لا توجد وردية مفتوحة" : "No Open Shift"}
            </div>
          </div>

          <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 14, padding: "14px 16px", textAlign: "start" }}>
            <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1d4ed8" }}>
              {ar ? "إجمالي الورديات" : "Total Shifts"}
            </div>
            <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "#1e3a8a", marginTop: 4 }}>
              {posStats.total} <small style={{ fontSize: "0.78rem", fontWeight: 600 }}>({posStats.openCount} {ar ? "مفتوحة" : "open"})</small>
            </div>
          </div>

          <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 14, padding: "14px 16px", textAlign: "start" }}>
            <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#64748b" }}>
              {ar ? "إجمالي العهد الافتتاحية" : "Total Opening Cash"}
            </div>
            <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#0f172a", marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
              {formatLocalizedMoney(posStats.totalOpeningCash, ar, { minDecimals: 2 })}
            </div>
          </div>

          <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 14, padding: "14px 16px", textAlign: "start" }}>
            <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#64748b" }}>
              {ar ? "مبيعات نقاط البيع" : "POS Sales"}
            </div>
            <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#0f172a", marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
              {formatLocalizedMoney(posStats.posSalesTotal, ar, { minDecimals: 2 })}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE OPEN SHIFT → LIVE SELLING PANEL */}
      {tab === "pos" && activeShift && (
        <section
          className="panel"
          style={{
            marginBottom: 18,
            padding: 18,
            borderRadius: 14,
            border: "1px solid #bbf7d0",
            background: "#f8fafc",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
              marginBottom: 14,
              paddingBottom: 12,
              borderBottom: "1px solid #e2e8f0",
            }}
          >
            <div>
              <span className="status-badge status-paid" style={{ marginInlineEnd: 8 }}>
                {ar ? "وردية مفتوحة الآن" : "Shift Open"}
              </span>
              <strong>{activeShift.name}</strong>
              <span style={{ color: "#64748b", fontSize: 13, marginInlineStart: 8 }}>
                {activeShift.shiftDate}{" "}
                {activeShift.startTime || activeShift.endTime
                  ? `(${activeShift.startTime || "—"} – ${activeShift.endTime || "—"})`
                  : ""}
              </span>
            </div>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setClosingShift(activeShift);
                setClosingCash(String(activeShift.openingCash || 0));
              }}
            >
              {ar ? "إغلاق الوردية" : "Close Shift"}
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1.6fr) minmax(280px, 1fr)",
              gap: 16,
              alignItems: "start",
            }}
          >
            {/* Products Grid */}
            <div>
              <input
                type="search"
                className="form-input"
                style={{ marginBottom: 12, background: "#fff" }}
                placeholder={ar ? "ابحث عن صنف بالاسم أو الباركود..." : "Search item by name or barcode..."}
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
              />

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
                  gap: 10,
                  maxHeight: 420,
                  overflowY: "auto",
                  padding: 2,
                }}
              >
                {filteredProducts.length > 0 ? (
                  filteredProducts.map((product, idx) => {
                    const pid = product.id || product._id || `pos-p-${idx}`;
                    const isService = product.itemType === "service";
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => addToCart(product)}
                        style={{
                          textAlign: ar ? "right" : "left",
                          padding: 10,
                          borderRadius: 12,
                          border: "1px solid #e2e8f0",
                          background: "#ffffff",
                          cursor: "pointer",
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                          boxShadow: "0 1px 2px rgba(15,23,42,0.04)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: "100%",
                            height: 92,
                            borderRadius: 8,
                            background: "#f1f5f9",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            overflow: "hidden",
                          }}
                        >
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              loading="lazy"
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          ) : (
                            <AppIcon name="fa-solid fa-box" size={22} style={{ color: "#94a3b8" }} />
                          )}
                        </div>
                        <strong style={{ fontSize: 13.5, color: "#0f172a" }}>{product.name}</strong>
                        <span style={{ fontSize: 13, fontWeight: 700, color: "#2563eb" }}>
                          {formatLocalizedMoney(product.price, ar, { minDecimals: 2 })}
                        </span>
                        <small style={{ fontSize: 11.5, color: "#64748b" }}>
                          {isService
                            ? ar ? "صنف خدمي" : "Service"
                            : ar ? `المتاح: ${Number(product.stock || 0)}` : `Stock: ${Number(product.stock || 0)}`}
                        </small>
                      </button>
                    );
                  })
                ) : (
                  <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: 24, color: "#64748b" }}>
                    {ar ? "لا توجد أصناف مطابقة." : "No matching items."}
                  </div>
                )}
              </div>
            </div>

            {/* Live Cart */}
            <div
              style={{
                background: "#ffffff",
                borderRadius: 12,
                border: "1px solid #e2e8f0",
                padding: 14,
              }}
            >
              <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>
                <AppIcon name="fa-solid fa-cart-shopping" size={15} />{" "}
                {ar ? `سلة البيع (${cart.length})` : `Cart (${cart.length})`}
              </h3>

              {cart.length > 0 ? (
                <div style={{ display: "grid", gap: 8, maxHeight: 240, overflowY: "auto", marginBottom: 12 }}>
                  {cart.map((item) => (
                    <div
                      key={item.productId}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        padding: 8,
                        borderRadius: 8,
                        background: "#f8fafc",
                        border: "1px solid #e2e8f0",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{item.description}</div>
                        <small style={{ color: "#64748b" }}>
                          {formatLocalizedMoney(item.unitPrice, ar, { minDecimals: 2 })} × {item.quantity}
                        </small>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <button type="button" className="pagination-btn" style={{ padding: "2px 8px" }} onClick={() => updateCartQty(item.productId, -1)}>−</button>
                        <strong style={{ minWidth: 20, textAlign: "center", fontSize: 13 }}>{item.quantity}</strong>
                        <button type="button" className="pagination-btn" style={{ padding: "2px 8px" }} onClick={() => updateCartQty(item.productId, 1)}>+</button>
                        <button
                          type="button"
                          className="pagination-btn"
                          style={{ padding: "2px 6px", color: "#dc2626" }}
                          onClick={() => removeFromCart(item.productId)}
                        >
                          <AppIcon name="fa-solid fa-xmark" size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: 20, textAlign: "center", color: "#64748b", fontSize: 13 }}>
                  {ar ? "اضغط على أي صنف لإضافته للسلة." : "Click any item to add it to cart."}
                </div>
              )}

              <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                <input
                  className="form-input"
                  placeholder={ar ? "اسم العميل (اختياري)" : "Customer name (optional)"}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
                <select
                  className="form-input"
                  value={paymentType}
                  onChange={(e) => setPaymentType(e.target.value)}
                >
                  <option value="CASH">{ar ? "نقدي" : "Cash"}</option>
                  <option value="VISA">{ar ? "فيزا / بطاقة" : "Visa / Card"}</option>
                  <option value="INSTAPAY">InstaPay</option>
                  <option value="BANK_TRANSFER">{ar ? "تحويل بنكي" : "Bank Transfer"}</option>
                </select>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: 12,
                  paddingTop: 10,
                  borderTop: "1px solid #e2e8f0",
                  fontSize: 15,
                }}
              >
                <span>{ar ? "الإجمالي:" : "Total:"}</span>
                <strong>{formatLocalizedMoney(cartTotal, ar, { minDecimals: 2 })}</strong>
              </div>

              <button
                type="button"
                className="primary-btn"
                style={{ width: "100%", marginTop: 10, justifyContent: "center" }}
                disabled={cart.length === 0 || checkingOut}
                onClick={handleCheckout}
              >
                <AppIcon name="fa-solid fa-check" size={15} />
                <span>
                  {checkingOut
                    ? ar ? "جاري الإصدار..." : "Issuing..."
                    : ar ? "إصدار الإيصال / إتمام البيع" : "Complete Sale"}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Date Filter */}
      <div
        className="panel"
        style={{
          display: "flex",
          gap: 12,
          flexWrap: "wrap",
          alignItems: "end",
          marginBottom: 16,
          padding: 14,
        }}
      >
        <div className="customer-form-group" style={{ margin: 0 }}>
          <label>{ar ? "من تاريخ" : "From Date"}</label>
          <input type="date" className="form-input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div className="customer-form-group" style={{ margin: 0 }}>
          <label>{ar ? "إلى تاريخ" : "To Date"}</label>
          <input type="date" className="form-input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
      </div>

      {tab === "pos" ? (
        <>
          {/* Modal for Opening a New Shift */}
          {showOpenModal && (
            <div
              className="modal-overlay"
              role="dialog"
              aria-modal="true"
            >
              <form
                onSubmit={openShift}
                className="modal-card"
                onClick={(e) => e.stopPropagation()}
                style={{ maxWidth: 560, width: "100%" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <h3 style={{ margin: 0, fontSize: 17 }}>
                    {ar ? "فتح وردية جديدة (POS)" : "Open New Shift (POS)"}
                  </h3>
                  <button
                    type="button"
                    className="pagination-btn"
                    onClick={() => setShowOpenModal(false)}
                    aria-label={ar ? "إغلاق" : "Close"}
                  >
                    <AppIcon name="fa-solid fa-xmark" size={15} />
                  </button>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                    gap: 12,
                  }}
                >
                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "اسم الوردية *" : "Shift Name *"}</label>
                    <input
                      style={{ textAlign: "start" }}
                      required
                      value={shiftForm.name}
                      onChange={(e) => setShiftForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder={ar ? "مثال: وردية الصباح" : "e.g. Morning Shift"}
                    />
                  </div>

                  {representatives.length > 0 && (
                    <div className="customer-form-group" style={{ margin: 0 }}>
                      <label>{ar ? "المندوب المرتبط *" : "Representative *"}</label>
                      <select
                        style={{ textAlign: "start" }}
                        value={
                          selectedRepId ||
                          String(matchedRep?._id || matchedRep?.id || representatives[0]?._id || representatives[0]?.id || "")
                        }
                        onChange={(e) => setSelectedRepId(e.target.value)}
                      >
                        {representatives.map((r) => (
                          <option key={r._id || r.id} value={r._id || r.id}>
                            {r.code} — {r.nameAr}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "تاريخ الوردية *" : "Shift Date *"}</label>
                    <input
                      type="date"
                      style={{ textAlign: "start" }}
                      required
                      value={shiftForm.shiftDate}
                      onChange={(e) => setShiftForm((p) => ({ ...p, shiftDate: e.target.value }))}
                    />
                  </div>

                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "وقت البداية *" : "Start Time *"}</label>
                    <input
                      type="time"
                      style={{ textAlign: "start" }}
                      required
                      value={shiftForm.startTime}
                      onChange={(e) => setShiftForm((p) => ({ ...p, startTime: e.target.value }))}
                    />
                  </div>

                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "وقت النهاية *" : "End Time *"}</label>
                    <input
                      type="time"
                      className="form-input"
                      required
                      value={shiftForm.endTime}
                      onChange={(e) => setShiftForm((p) => ({ ...p, endTime: e.target.value }))}
                    />
                  </div>

                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "عهدة الكاشير (الافتتاحي)" : "Opening Cash"}</label>
                    <input
                      type="number"
                      className="form-input"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={shiftForm.openingCash}
                      onChange={(e) => setShiftForm((p) => ({ ...p, openingCash: e.target.value }))}
                    />
                  </div>

                  <div className="customer-form-group" style={{ margin: 0 }}>
                    <label>{ar ? "اسم الكاشير" : "Cashier"}</label>
                    <input className="form-input" value={user?.name || ""} disabled />
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => setShowOpenModal(false)}
                    disabled={submitting}
                  >
                    {ar ? "إلغاء" : "Cancel"}
                  </button>
                  <button type="submit" className="primary-btn" disabled={submitting}>
                    <AppIcon name="fa-solid fa-check" size={15} />
                    <span>{submitting ? (ar ? "جاري الفتح..." : "Opening...") : ar ? "فتح الوردية" : "Open Shift"}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Inline Close Shift Confirmation */}
          {closingShift && (
            <form
              onSubmit={confirmCloseShift}
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 10,
                alignItems: "center",
                padding: 14,
                marginBottom: 14,
                borderRadius: 10,
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
              }}
            >
              <strong style={{ fontSize: 13 }}>
                {ar
                  ? `إغلاق وردية "${closingShift.name}" — أدخل نقد الخزينة عند الإغلاق:`
                  : `Close "${closingShift.name}" — enter closing cash:`}
              </strong>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                className="form-input"
                style={{ maxWidth: 160, background: "#fff" }}
                value={closingCash}
                onChange={(e) => setClosingCash(e.target.value)}
              />
              <button type="submit" className="primary-btn" disabled={submitting}>
                {ar ? "تأكيد الإغلاق" : "Confirm Close"}
              </button>
              <button
                type="button"
                className="pagination-btn"
                onClick={() => setClosingShift(null)}
              >
                {ar ? "إلغاء" : "Cancel"}
              </button>
            </form>
          )}

          <div className="table-wrapper panel">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{ar ? "الوردية" : "Shift"}</th>
                  <th>{ar ? "التاريخ" : "Date"}</th>
                  <th>{ar ? "أوقات العمل" : "Working Hours"}</th>
                  <th>{ar ? "الكاشير" : "Cashier"}</th>
                  <th>{ar ? "العهدة" : "Opening Cash"}</th>
                  <th>{ar ? "الحالة" : "Status"}</th>
                  <th>{ar ? "إجراء" : "Action"}</th>
                </tr>
              </thead>
              <tbody>
                {shifts.length > 0 ? (
                  shifts.map((shift, idx) => {
                    const sid = shift.id || shift._id || `sh-${idx}`;
                    const isOwner =
                      String(shift.cashierId?.id || shift.cashierId?._id || shift.cashierId || "") ===
                      String(user?.id || user?._id || "");
                    return (
                      <tr key={sid}>
                        <td><strong>{shift.name}</strong></td>
                        <td>{shift.shiftDate}</td>
                        <td style={{ direction: "ltr" }}>
                          {shift.startTime || shift.endTime
                            ? `${shift.startTime || "—"} – ${shift.endTime || "—"}`
                            : "—"}
                        </td>
                        <td>{shift.cashierName}</td>
                        <td>{formatLocalizedMoney(shift.openingCash, ar, { minDecimals: 2 })}</td>
                        <td>
                          <span className={`status-badge ${shift.status === "OPEN" ? "status-paid" : "status-pending"}`}>
                            {shift.status === "OPEN" ? (ar ? "مفتوحة" : "Open") : ar ? "مغلقة" : "Closed"}
                          </span>
                        </td>
                        <td>
                          {shift.status === "OPEN" && isOwner ? (
                            <button
                              type="button"
                              className="secondary-btn"
                              onClick={() => {
                                setClosingShift(shift);
                                setClosingCash(String(shift.openingCash || 0));
                              }}
                            >
                              {ar ? "إغلاق الوردية" : "Close Shift"}
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} style={{ textAlign: "center", padding: 28, color: "#64748b" }}>
                      {ar ? "لا توجد ورديات مسجلة بعد." : "No shifts recorded yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : tab === "returns" ? (
        <div style={{ display: "grid", gap: 16 }}>
          <form
            onSubmit={handleCreateReturn}
            className="panel"
            style={{ padding: 18, borderRadius: 14, border: "1px solid #fecaca" }}
          >
            <h3 style={{ margin: "0 0 12px", fontSize: 15, color: "#991b1b" }}>
              <AppIcon name="fa-solid fa-rotate-left" size={15} />{" "}
              {ar ? "تسجيل مرتجع مبيعات (POS)" : "Record POS Return (Credit Note)"}
            </h3>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                gap: 12,
              }}
            >
              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "الفاتورة / الإيصال الأصلي (اختياري)" : "Original Receipt (optional)"}</label>
                <select
                  className="form-input"
                  value={returnForm.originalInvoiceId}
                  onChange={(e) => {
                    const invId = e.target.value;
                    const inv = saleInvoices.find((d) => String(d.id || d._id) === String(invId));
                    const firstLine = inv?.lines?.[0];
                    setReturnForm((p) => ({
                      ...p,
                      originalInvoiceId: invId,
                      productId: firstLine?.productId ? String(firstLine.productId) : p.productId,
                      unitPrice: firstLine?.unitPrice !== undefined ? String(firstLine.unitPrice) : p.unitPrice,
                    }));
                  }}
                >
                  <option value="">{ar ? "بدون تحديد فاتورة" : "No linked receipt"}</option>
                  {saleInvoices.map((inv, idx) => (
                    <option key={inv.id || inv._id || `inv-${idx}`} value={inv.id || inv._id || ""}>
                      {inv.invoiceNumber} — {inv.customerName} ({Number(inv.grandTotal || 0).toFixed(2)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "الصنف المرتجع *" : "Returned Item *"}</label>
                <select
                  className="form-input"
                  required
                  value={returnForm.productId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const prod = products.find((p) => String(p.id || p._id) === String(pid));
                    setReturnForm((p) => ({
                      ...p,
                      productId: pid,
                      unitPrice: prod ? String(prod.price || 0) : p.unitPrice,
                    }));
                  }}
                >
                  <option value="">{ar ? "اختر الصنف..." : "Select item..."}</option>
                  {(Array.isArray(products) ? products : []).map((prod, idx) => (
                    <option key={prod.id || prod._id || `ret-p-${idx}`} value={prod.id || prod._id || ""}>
                      {prod.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "الكمية *" : "Quantity *"}</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  className="form-input"
                  value={returnForm.quantity}
                  onChange={(e) => setReturnForm((p) => ({ ...p, quantity: e.target.value }))}
                />
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "سعر الوحدة" : "Unit Price"}</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-input"
                  value={returnForm.unitPrice}
                  onChange={(e) => setReturnForm((p) => ({ ...p, unitPrice: e.target.value }))}
                />
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "طريقة رد المبلغ" : "Refund Method"}</label>
                <select
                  className="form-input"
                  value={returnForm.paymentType}
                  onChange={(e) => setReturnForm((p) => ({ ...p, paymentType: e.target.value }))}
                >
                  <option value="CASH">{ar ? "نقدي" : "Cash"}</option>
                  <option value="VISA">{ar ? "فيزا / بطاقة" : "Visa / Card"}</option>
                  <option value="INSTAPAY">InstaPay</option>
                  <option value="BANK_TRANSFER">{ar ? "تحويل بنكي" : "Bank Transfer"}</option>
                </select>
              </div>

              <div className="customer-form-group" style={{ margin: 0 }}>
                <label>{ar ? "سبب المرتجع" : "Reason"}</label>
                <input
                  className="form-input"
                  placeholder={ar ? "مثال: عيب صناعة أو استبدال" : "e.g. Defective / exchange"}
                  value={returnForm.reason}
                  onChange={(e) => setReturnForm((p) => ({ ...p, reason: e.target.value }))}
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
              <button
                type="submit"
                className="primary-btn"
                disabled={returning}
                style={{ background: "#dc2626", borderColor: "#dc2626" }}
              >
                <AppIcon name="fa-solid fa-check" size={15} />
                <span>{returning ? (ar ? "جاري التسجيل..." : "Saving...") : ar ? "اعتماد المرتجع" : "Post Return"}</span>
              </button>
            </div>
          </form>

          <div className="table-wrapper panel">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{ar ? "رقم المرتجع" : "Return #"}</th>
                  <th>{ar ? "التاريخ" : "Date"}</th>
                  <th>{ar ? "العميل" : "Customer"}</th>
                  <th>{ar ? "السبب / ملاحظات" : "Notes"}</th>
                  <th>{ar ? "الإجمالي" : "Total"}</th>
                </tr>
              </thead>
              <tbody>
                {returnDocuments.length > 0 ? (
                  returnDocuments.map((doc, idx) => (
                    <tr key={doc.id || doc._id || `ret-${idx}`}>
                      <td><strong>{doc.invoiceNumber}</strong></td>
                      <td>{String(doc.invoiceDate || "").slice(0, 10)}</td>
                      <td>{doc.customerName || "—"}</td>
                      <td>{doc.notes || "—"}</td>
                      <td><strong>{formatLocalizedMoney(doc.grandTotal, ar, { minDecimals: 2 })}</strong></td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: 28, color: "#64748b" }}>
                      {ar ? "لا توجد مرتجعات مسجلة في الـ POS بعد." : "No POS returns recorded yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === "statement" ? (
        <div style={{ display: "grid", gap: 16 }}>
          <div
            className="panel"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "end",
              flexWrap: "wrap",
              gap: 12,
              padding: 14,
            }}
          >
            <div className="customer-form-group" style={{ margin: 0, minWidth: 220 }}>
              <label>{ar ? "اختر الكاشير" : "Select Cashier"}</label>
              <select
                className="form-input"
                value={selectedCashier}
                onChange={(e) => setSelectedCashier(e.target.value)}
              >
                <option value="ALL">{ar ? "جميع الكاشيرية" : "All Cashiers"}</option>
                {cashierOptions.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </div>

            <ExportMenu
              rows={cashierExportRows}
              fileName="Mizan-Cashier-Statement"
              title={
                selectedCashier === "ALL"
                  ? ar ? "كشف حساب جميع الكاشيرية" : "All Cashiers Statement"
                  : ar ? `كشف حساب الكاشير - ${selectedCashier}` : `Cashier Statement - ${selectedCashier}`
              }
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))",
              gap: 12,
            }}
          >
            <div className="stat-card purchases-stat-card">
              <div className="purchases-stat-icon blue"><AppIcon name="fa-solid fa-receipt" size={16} /></div>
              <div>
                <span>{ar ? "عدد الحركات" : "Transactions"}</span>
                <h2>{cashierStatement.rows.length}</h2>
              </div>
            </div>
            <div className="stat-card purchases-stat-card">
              <div className="purchases-stat-icon green"><AppIcon name="fa-solid fa-arrow-trend-up" size={16} /></div>
              <div>
                <span>{ar ? "إجمالي المبيعات (+)" : "Total Sales (+)"}</span>
                <h2>{formatLocalizedMoney(cashierStatement.totalSales, ar, { minDecimals: 2 })}</h2>
              </div>
            </div>
            <div className="stat-card purchases-stat-card">
              <div className="purchases-stat-icon blue"><AppIcon name="fa-solid fa-rotate-left" size={16} /></div>
              <div>
                <span>{ar ? "إجمالي المرتجعات (-)" : "Total Returns (-)"}</span>
                <h2>{formatLocalizedMoney(cashierStatement.totalReturns, ar, { minDecimals: 2 })}</h2>
              </div>
            </div>
            <div className="stat-card purchases-stat-card">
              <div className="purchases-stat-icon green"><AppIcon name="fa-solid fa-scale-balanced" size={16} /></div>
              <div>
                <span>{ar ? "صافي الرصيد" : "Net Balance"}</span>
                <h2>{formatLocalizedMoney(cashierStatement.netBalance, ar, { minDecimals: 2 })}</h2>
              </div>
            </div>
          </div>

          <div className="table-wrapper panel">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{ar ? "التاريخ" : "Date"}</th>
                  <th>{ar ? "رقم المستند" : "Doc #"}</th>
                  <th>{ar ? "نوع الحركة" : "Type"}</th>
                  <th>{ar ? "الكاشير" : "Cashier"}</th>
                  <th>{ar ? "العميل" : "Customer"}</th>
                  <th>{ar ? "الدفع" : "Payment"}</th>
                  <th>{ar ? "المبيعات (+)" : "Sales (+)"}</th>
                  <th>{ar ? "المرتجعات (-)" : "Returns (-)"}</th>
                  <th>{ar ? "الرصيد التراكمي" : "Running Balance"}</th>
                </tr>
              </thead>
              <tbody>
                {cashierStatement.rows.length > 0 ? (
                  cashierStatement.rows.map(({ doc, isRet, salesAmt, returnAmt, runningBalance }, idx) => (
                    <tr key={doc.id || doc._id || `cs-${idx}`}>
                      <td>{String(doc.invoiceDate || "").slice(0, 10)}</td>
                      <td><strong>{doc.invoiceNumber}</strong></td>
                      <td>
                        <span className={`status-badge ${isRet ? "status-pending" : "status-paid"}`}>
                          {isRet ? (ar ? "مرتجع" : "Return") : ar ? "بيع" : "Sale"}
                        </span>
                      </td>
                      <td>{doc.cashierName || "—"}</td>
                      <td>{doc.customerName || "—"}</td>
                      <td>{doc.paymentType || "—"}</td>
                      <td style={{ color: "#15803d", fontWeight: salesAmt > 0 ? 700 : 400 }}>
                        {salesAmt > 0 ? formatLocalizedMoney(salesAmt, ar, { minDecimals: 2 }) : "—"}
                      </td>
                      <td style={{ color: "#dc2626", fontWeight: returnAmt > 0 ? 700 : 400 }}>
                        {returnAmt > 0 ? formatLocalizedMoney(returnAmt, ar, { minDecimals: 2 }) : "—"}
                      </td>
                      <td><strong>{formatLocalizedMoney(runningBalance, ar, { minDecimals: 2 })}</strong></td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={9} style={{ textAlign: "center", padding: 28, color: "#64748b" }}>
                      {ar ? "لا توجد حركات مسجلة لهذا الكاشير في الفترة المحددة." : "No transactions found for this cashier."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          {/* Daily Summary KPI Strip + Export */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>
              {ar ? "ملخص التقارير اليومية للورديات" : "Daily Shift Summary Report"}
            </h3>
            <ExportMenu
              rows={reportExportRows}
              fileName="Mizan-POS-Shift-Reports"
              title={ar ? "تقارير الورديات اليومية" : "Daily Shift Reports"}
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))",
              gap: 12,
            }}
          >
            <div className="stat-card purchases-stat-card">
              <div className="purchases-stat-icon blue"><AppIcon name="fa-solid fa-clock" size={16} /></div>
              <div>
                <span>{ar ? "عدد الورديات" : "Shifts"}</span>
                <h2>{reports.length}</h2>
              </div>
            </div>
            <div className="stat-card purchases-stat-card">
              <div className="purchases-stat-icon green"><AppIcon name="fa-solid fa-arrow-trend-up" size={16} /></div>
              <div>
                <span>{ar ? "إجمالي المبيعات" : "Total Sales"}</span>
                <h2>{formatLocalizedMoney(reportTotals.sales, ar, { minDecimals: 2 })}</h2>
              </div>
            </div>
            <div className="stat-card purchases-stat-card">
              <div className="purchases-stat-icon blue"><AppIcon name="fa-solid fa-rotate-left" size={16} /></div>
              <div>
                <span>{ar ? "إجمالي المرتجعات" : "Total Returns"}</span>
                <h2>{formatLocalizedMoney(reportTotals.returns, ar, { minDecimals: 2 })}</h2>
              </div>
            </div>
            <div className="stat-card purchases-stat-card">
              <div className="purchases-stat-icon green"><AppIcon name="fa-solid fa-scale-balanced" size={16} /></div>
              <div>
                <span>{ar ? "صافي المبيعات" : "Net Sales"}</span>
                <h2>{formatLocalizedMoney(reportTotals.net, ar, { minDecimals: 2 })}</h2>
              </div>
            </div>
          </div>

          <div className="table-wrapper panel">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{ar ? "الوردية" : "Shift"}</th>
                  <th>{ar ? "التاريخ" : "Date"}</th>
                  <th>{ar ? "أوقات العمل" : "Hours"}</th>
                  <th>{ar ? "الكاشير" : "Cashier"}</th>
                  <th>{ar ? "إجمالي المبيعات" : "Sales"}</th>
                  <th>{ar ? "إجمالي المرتجعات" : "Returns"}</th>
                  <th>{ar ? "الصافي" : "Net"}</th>
                  <th>{ar ? "الحالة" : "Status"}</th>
                  <th>{ar ? "التفاصيل" : "Details"}</th>
                </tr>
              </thead>
              <tbody>
                {reports.length > 0 ? (
                  reports.map(({ shift, sales, returns, net, invoices }, idx) => {
                    const sid = shift.id || shift._id || `rep-${idx}`;
                    const isExpanded = String(expandedShiftId) === String(sid);
                    return (
                      <Fragment key={sid}>
                        <tr>
                          <td><strong>{shift.name}</strong></td>
                          <td>{shift.shiftDate}</td>
                          <td style={{ direction: "ltr" }}>
                            {shift.startTime || shift.endTime ? `${shift.startTime || "—"} – ${shift.endTime || "—"}` : "—"}
                          </td>
                          <td>{shift.cashierName}</td>
                          <td style={{ color: "#15803d", fontWeight: 600 }}>
                            {formatLocalizedMoney(sales, ar, { minDecimals: 2 })}
                          </td>
                          <td style={{ color: "#dc2626", fontWeight: 600 }}>
                            {formatLocalizedMoney(returns, ar, { minDecimals: 2 })}
                          </td>
                          <td><strong>{formatLocalizedMoney(net, ar, { minDecimals: 2 })}</strong></td>
                          <td>
                            <span className={`status-badge ${shift.status === "OPEN" ? "status-paid" : "status-pending"}`}>
                              {shift.status === "OPEN" ? (ar ? "مفتوحة" : "Open") : ar ? "مغلقة" : "Closed"}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="pagination-btn"
                              onClick={() => setExpandedShiftId(isExpanded ? null : sid)}
                            >
                              <AppIcon name={isExpanded ? "fa-solid fa-chevron-up" : "fa-solid fa-eye"} size={13} />
                              <span>
                                {isExpanded
                                  ? ar ? "إخفاء" : "Hide"
                                  : ar ? `عرض (${invoices.length})` : `View (${invoices.length})`}
                              </span>
                            </button>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr>
                            <td colSpan={9} style={{ background: "#f8fafc", padding: 14 }}>
                              {invoices.length > 0 ? (
                                <table className="data-table" style={{ background: "#fff", margin: 0 }}>
                                  <thead>
                                    <tr>
                                      <th>{ar ? "رقم الفاتورة" : "Invoice #"}</th>
                                      <th>{ar ? "النوع" : "Type"}</th>
                                      <th>{ar ? "التاريخ" : "Date"}</th>
                                      <th>{ar ? "العميل" : "Customer"}</th>
                                      <th>{ar ? "طريقة الدفع" : "Payment"}</th>
                                      <th>{ar ? "البنود / الأصناف" : "Items"}</th>
                                      <th>{ar ? "الضريبة" : "VAT"}</th>
                                      <th>{ar ? "الإجمالي" : "Total"}</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {invoices.map((doc, dIdx) => {
                                      const isRet = doc.documentType === "CREDIT_NOTE";
                                      return (
                                        <tr key={doc.id || doc._id || `doc-${dIdx}`}>
                                          <td><strong>{doc.invoiceNumber}</strong></td>
                                          <td>
                                            <span className={`status-badge ${isRet ? "status-pending" : "status-paid"}`}>
                                              {isRet ? (ar ? "مرتجع" : "Return") : ar ? "بيع" : "Sale"}
                                            </span>
                                          </td>
                                          <td>{String(doc.invoiceDate || "").slice(0, 10)}</td>
                                          <td>{doc.customerName || "—"}</td>
                                          <td>{doc.paymentType || "—"}</td>
                                          <td style={{ fontSize: 12 }}>
                                            {Array.isArray(doc.lines) && doc.lines.length > 0
                                              ? doc.lines.map((l, lIdx) => (
                                                  <div key={`${doc.id || dIdx}-l-${lIdx}`}>
                                                    {l.description} × {l.quantity} ({Number(l.unitPrice || 0).toFixed(2)})
                                                  </div>
                                                ))
                                              : "—"}
                                          </td>
                                          <td>{formatLocalizedMoney(doc.vatTotal, ar, { minDecimals: 2 })}</td>
                                          <td><strong>{formatLocalizedMoney(doc.grandTotal, ar, { minDecimals: 2 })}</strong></td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              ) : (
                                <div style={{ textAlign: "center", color: "#64748b", padding: 12 }}>
                                  {ar ? "لا توجد فواتير أو مرتجعات مسجلة في هذه الوردية." : "No invoices in this shift."}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} style={{ textAlign: "center", padding: 28, color: "#64748b" }}>
                      {ar ? "لا توجد ورديات في الفترة المحددة." : "No shifts found in selected range."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
