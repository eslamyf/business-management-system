import PageSkeleton from "../components/PageSkeleton";
import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";
import { openVoucherPrintWindow } from "../utils/voucherPrintTemplate";
import ExportMenu from "../components/ExportMenu";

const PAYMENT_METHODS = [
  { id: "CASH", ar: "نقدًا", en: "Cash", icon: "fa-money-bill-wave" },
  { id: "CHECK", ar: "شيك", en: "Check", icon: "fa-money-check-dollar" },
  { id: "BANK_TRANSFER", ar: "تحويل بنكي", en: "Bank Transfer", icon: "fa-building-columns" },
  { id: "VISA", ar: "فيزا / POS", en: "Visa / POS", icon: "fa-credit-card" },
  { id: "INSTAPAY", ar: "InstaPay", en: "InstaPay", icon: "fa-bolt" },
  { id: "WALLET", ar: "محفظة إلكترونية", en: "E-Wallet", icon: "fa-mobile-screen" },
];

const CHECK_STATUS_LABEL = {
  UNDER_COLLECTION: { ar: "تحت التحصيل", en: "Under Collection", bg: "#fef3c7", color: "#b45309" },
  DEPOSITED: { ar: "مودع بالبنك", en: "Deposited", bg: "#dbeafe", color: "#1d4ed8" },
  COLLECTED: { ar: "محصّل", en: "Collected", bg: "#dcfce7", color: "#15803d" },
  ENDORSED: { ar: "مظهّر", en: "Endorsed", bg: "#ede9fe", color: "#6d28d9" },
  ISSUED: { ar: "مستحق الدفع", en: "Issued", bg: "#fef3c7", color: "#b45309" },
  CLEARED: { ar: "مصروف", en: "Cleared", bg: "#dcfce7", color: "#15803d" },
  BOUNCED: { ar: "مرتد", en: "Bounced", bg: "#fee2e2", color: "#b91c1c" },
};

function createEmptyLine() {
  return { accountId: "", description: "", amount: "", invoiceRef: "" };
}

export default function Treasury() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("vouchers");
  const [loading, setLoading] = useState(true);
  const [company, setCompany] = useState(null);
  const [treasuryAccounts, setTreasuryAccounts] = useState([]);
  const [glAccounts, setGlAccounts] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [voucherStats, setVoucherStats] = useState(null);
  const [checks, setChecks] = useState([]);
  const [reconciliations, setReconciliations] = useState([]);

  // Filters
  const [typeFilter, setTypeFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [search, setSearch] = useState("");

  // New Voucher Modal
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [voucherForm, setVoucherForm] = useState({
    voucherType: "PAYMENT",
    voucherDate: new Date().toISOString().slice(0, 10),
    paymentMethod: "CASH",
    treasuryAccountId: "",
    beneficiaryName: "",
    beneficiaryBankName: "",
    beneficiaryIban: "",
    bankReference: "",
    checkNumber: "",
    checkDueDate: new Date().toISOString().slice(0, 10),
    checkBankName: "",
    description: "",
    lines: [createEmptyLine()],
  });

  // Bank Reconciliation form
  const [recForm, setRecForm] = useState({
    treasuryAccountId: "",
    statementDate: new Date().toISOString().slice(0, 10),
    statementBalance: "",
    notes: "",
  });

  const fetchAll = useCallback(async () => {
    const [orgRes, trRes, accRes, vRes, chkRes, recRes] = await Promise.all([
      api.get("/org/bootstrap"),
      api.get("/treasury/accounts"),
      api.get("/accounting/accounts?postable=true"),
      api.get("/treasury/vouchers?limit=150"),
      api.get("/treasury/checks"),
      api.get("/treasury/reconciliations"),
    ]);

    return {
      company: orgRes.data?.company || null,
      treasuryAccounts: trRes.data || [],
      glAccounts: accRes.data || [],
      vouchers: vRes.data?.items || [],
      stats: vRes.data?.stats || null,
      checks: chkRes.data || [],
      reconciliations: recRes.data || [],
    };
  }, []);

  const filteredVouchers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (typeFilter && v.voucherType !== typeFilter) return false;
      if (methodFilter && v.paymentMethod !== methodFilter) return false;
      if (!q) return true;
      return (
        (v.voucherNumber || "").toLowerCase().includes(q) ||
        (v.beneficiaryName || "").toLowerCase().includes(q) ||
        (v.description || "").toLowerCase().includes(q) ||
        (v.checkNumber || "").toLowerCase().includes(q)
      );
    });
  }, [vouchers, typeFilter, methodFilter, search]);

  const exportActiveRows = useMemo(() => {
    if (activeTab === "checks") {
      return checks.map((chk) => ({
        [isArabic ? "رقم الشيك" : "Check #"]: chk.checkNumber,
        [isArabic ? "الاتجاه" : "Direction"]: chk.direction,
        [isArabic ? "البنك" : "Bank"]: chk.bankName || "—",
        [isArabic ? "الطرف" : "Party"]: chk.partyName || chk.drawerName || chk.beneficiaryName || "—",
        [isArabic ? "تاريخ الاستحقاق" : "Due Date"]: String(chk.dueDate || "").slice(0, 10),
        [isArabic ? "المبلغ" : "Amount"]: chk.amountBase,
        [isArabic ? "الحالة" : "Status"]: chk.status,
      }));
    }
    if (activeTab === "accounts") {
      return treasuryAccounts.map((acc) => ({
        [isArabic ? "الكود" : "Code"]: acc.code,
        [isArabic ? "الاسم" : "Name"]: isArabic ? acc.nameAr : acc.nameEn || acc.nameAr,
        [isArabic ? "النوع" : "Type"]: acc.type,
        [isArabic ? "البنك" : "Bank"]: acc.bankName || "—",
        IBAN: acc.iban || "—",
        SWIFT: acc.swiftCode || "—",
        [isArabic ? "العملة" : "Currency"]: acc.currency,
      }));
    }
    if (activeTab === "reconciliation") {
      return reconciliations.map((r) => ({
        [isArabic ? "التاريخ" : "Date"]: String(r.statementDate || "").slice(0, 10),
        [isArabic ? "الحساب" : "Account"]: r.treasuryAccountId?.nameAr || "—",
        [isArabic ? "رصيد الكشف" : "Statement Balance"]: r.statementBalance,
        [isArabic ? "رصيد الدفاتر" : "Book Balance"]: r.bookBalance,
        [isArabic ? "الفرق" : "Difference"]: r.difference,
        [isArabic ? "الحالة" : "Status"]: r.status,
      }));
    }
    return filteredVouchers.map((v) => ({
      [isArabic ? "رقم السند" : "Voucher #"]: v.voucherNumber,
      [isArabic ? "النوع" : "Type"]: v.voucherType,
      [isArabic ? "التاريخ" : "Date"]: String(v.voucherDate).slice(0, 10),
      [isArabic ? "طريقة الدفع" : "Method"]: v.paymentMethod,
      [isArabic ? "المستفيد" : "Beneficiary"]: v.beneficiaryName || v.description || "—",
      [isArabic ? "المبلغ" : "Amount"]: v.totalAmountBase,
      [isArabic ? "الحالة" : "Status"]: v.status,
    }));
  }, [activeTab, checks, treasuryAccounts, reconciliations, filteredVouchers, isArabic]);

  const reloadAll = useCallback(async () => {
    try {
      const data = await fetchAll();
      setCompany(data.company);
      setTreasuryAccounts(data.treasuryAccounts);
      setGlAccounts(data.glAccounts);
      setVouchers(data.vouchers);
      setVoucherStats(data.stats);
      setChecks(data.checks);
      setReconciliations(data.reconciliations);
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
        setTreasuryAccounts(data.treasuryAccounts);
        setGlAccounts(data.glAccounts);
        setVouchers(data.vouchers);
        setVoucherStats(data.stats);
        setChecks(data.checks);
        setReconciliations(data.reconciliations);
        if (data.treasuryAccounts.length > 0) {
          setVoucherForm((p) =>
            p.treasuryAccountId ? p : { ...p, treasuryAccountId: data.treasuryAccounts[0].id }
          );
          const firstBank = data.treasuryAccounts.find((t) => t.type === "BANK") || data.treasuryAccounts[0];
          setRecForm((p) => (p.treasuryAccountId ? p : { ...p, treasuryAccountId: firstBank.id }));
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

  const filteredGlAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    if (!q) return glAccounts;
    return glAccounts.filter(
      (a) =>
        String(a.code || "").toLowerCase().includes(q) ||
        String(a.nameAr || "").toLowerCase().includes(q) ||
        String(a.nameEn || "").toLowerCase().includes(q)
    );
  }, [accountSearch, glAccounts]);

  const voucherTotal = useMemo(
    () => voucherForm.lines.reduce((sum, l) => sum + (Number(l.amount) || 0), 0),
    [voucherForm.lines]
  );

  const handleSaveVoucher = async (e, printAfter = false) => {
    e.preventDefault();
    const validLines = voucherForm.lines.filter((l) => l.accountId && Number(l.amount) > 0);
    if (!voucherForm.treasuryAccountId) {
      toast.error(isArabic ? "اختر الصندوق أو البنك أولًا" : "Please select a safe or bank account");
      return;
    }
    if (!String(voucherForm.description || "").trim()) {
      toast.error(isArabic ? "أدخل البيان العام للسند" : "Please enter a voucher description");
      return;
    }
    if (voucherForm.paymentMethod === "CHECK" && !String(voucherForm.checkNumber || "").trim()) {
      toast.error(isArabic ? "أدخل رقم الشيك أولًا" : "Check number is required");
      return;
    }
    if (validLines.length === 0 || voucherTotal <= 0) {
      toast.error(isArabic ? "اختر الحساب المقابل وأدخل مبلغًا أكبر من صفر" : "Select an account and enter an amount greater than zero");
      return;
    }
    setSubmitting(true);
    try {
      const { data: created } = await api.post("/treasury/vouchers", {
        ...voucherForm,
        postImmediately: true,
        lines: validLines.map((l) => ({
          accountId: l.accountId,
          description: l.description,
          invoiceRef: l.invoiceRef,
          amount: Number(l.amount),
        })),
      });
      toast.success(isArabic ? "تم حفظ وترحيل السند وتوليد القيد بنجاح" : "Voucher posted with journal entry");
      setShowVoucherModal(false);
      setVoucherForm((p) => ({
        ...p,
        beneficiaryName: "",
        beneficiaryBankName: "",
        beneficiaryIban: "",
        bankReference: "",
        checkNumber: "",
        description: "",
        lines: [createEmptyLine()],
      }));
      await reloadAll();
      if (printAfter && created) {
        openVoucherPrintWindow(created, company || {});
      }
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReverseVoucher = async (v) => {
    const ok = await toast.confirm({
      title: isArabic ? "عكس سند مرحّل" : "Reverse Posted Voucher",
      message: isArabic
        ? `سيتم إنشاء قيد عكسي للسند ${v.voucherNumber}. هل تريد المتابعة؟`
        : `A reversal journal will be created for voucher ${v.voucherNumber}. Continue?`,
      confirmText: isArabic ? "عكس السند" : "Reverse",
      cancelText: isArabic ? "إلغاء" : "Cancel",
      variant: "danger",
    });
    if (!ok) return;

    try {
      await api.post(`/treasury/vouchers/${v.id}/reverse`, { reason: "Manual reversal" });
      toast.success(isArabic ? "تم عكس السند بنجاح" : "Voucher reversed");
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  const handleCheckAction = async (check, nextStatus) => {
    try {
      await api.post(`/treasury/checks/${check.id}/transition`, {
        nextStatus,
        treasuryAccountId: check.treasuryAccountId?.id || check.treasuryAccountId,
      });
      toast.success(isArabic ? "تم تحديث حالة الشيك وترحيل القيد" : "Check status updated");
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  const handleCreateReconciliation = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/treasury/reconciliations", {
        ...recForm,
        statementBalance: Number(recForm.statementBalance) || 0,
      });
      toast.success(isArabic ? "تم إنشاء التسوية البنكية بنجاح" : "Bank reconciliation saved");
      setRecForm((p) => ({ ...p, statementBalance: "", notes: "" }));
      await reloadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleWhatsAppShare = (v) => {
    const text = `${v.voucherType === "RECEIPT" ? "سند قبض" : "سند صرف"} رقم ${v.voucherNumber} | المبلغ: ${v.totalAmount} ${v.currency} (${v.amountInWordsAr})`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  if (loading) {
    return (
      <PageSkeleton
        label={isArabic ? "جاري تحميل الصندوق والبنوك..." : "Loading Treasury..."}
      />
    );
  }

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 className="page-title">
            {isArabic ? "الصندوق والبنوك والسندات والشيكات" : "Cash, Banks, Vouchers & Checks"}
          </h1>
          <p className="page-subtitle">
            {isArabic
              ? "سندات الصرف والقبض، دورة الشيكات المصرية، والتسوية البنكية بقيود يومية آلية"
              : "Payment & Receipt Vouchers, Egyptian Check Lifecycle, and Bank Reconciliation"}
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <ExportMenu
            rows={exportActiveRows}
            fileName={`ميزان-الخزينة-${activeTab}`}
            title={
              activeTab === "checks"
                ? isArabic ? "كشف الشيكات والأوراق التجارية" : "Checks Report"
                : activeTab === "accounts"
                  ? isArabic ? "قائمة الخزائن والبنوك" : "Treasury Accounts"
                  : activeTab === "reconciliation"
                    ? isArabic ? "تقرير التسوية البنكية" : "Bank Reconciliations"
                    : isArabic ? "كشف السندات المالية" : "Vouchers Report"
            }
          />
          <button
            type="button"
            className="primary-btn"
            onClick={() => {
              setVoucherForm((p) => ({ ...p, voucherType: "PAYMENT" }));
              setShowVoucherModal(true);
            }}
          >
            <AppIcon name="fa-solid fa-arrow-up-from-bracket" size={15} />{" "}
            {isArabic ? "+ سند صرف" : "+ Payment Voucher"}
          </button>
          <button
            type="button"
            className="pagination-btn"
            onClick={() => {
              setVoucherForm((p) => ({ ...p, voucherType: "RECEIPT" }));
              setShowVoucherModal(true);
            }}
          >
            <AppIcon name="fa-solid fa-arrow-down-to-bracket" size={15} />{" "}
            {isArabic ? "+ سند قبض" : "+ Receipt Voucher"}
          </button>
        </div>
      </div>

      {/* Top Summary Cards by Payment Method (Section 5.4) */}
      {voucherStats && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))", gap: "12px", marginBottom: "18px" }}>
          {PAYMENT_METHODS.map((m) => {
            const st = voucherStats.byMethod?.[m.id] || { count: 0, total: 0 };
            return (
              <div key={m.id} className="card" style={{ padding: "12px 14px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: "#475569", fontSize: "0.85rem" }}>
                  <span>{isArabic ? m.ar : m.en}</span>
                  <AppIcon name={m.icon} size={16} />
                </div>
                <div style={{ fontSize: "1.1rem", fontWeight: 700, marginTop: "6px" }}>
                  {formatLocalizedMoney(st.total, isArabic, { minDecimals: 2 })}
                </div>
                <div style={{ fontSize: "0.78rem", color: "#64748b" }}>
                  {isArabic ? `${st.count} سند` : `${st.count} vouchers`}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
        {[
          { id: "vouchers", ar: `السندات (${vouchers.length})`, en: `Vouchers (${vouchers.length})`, icon: "fa-receipt" },
          { id: "checks", ar: `الشيكات والأوراق التجارية (${checks.length})`, en: `Checks (${checks.length})`, icon: "fa-money-check" },
          { id: "accounts", ar: `الخزائن والبنوك (${treasuryAccounts.length})`, en: `Safes & Banks (${treasuryAccounts.length})`, icon: "fa-vault" },
          { id: "reconciliation", ar: "التسوية البنكية", en: "Bank Reconciliation", icon: "fa-check-double" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? "primary-btn" : "pagination-btn"}
            onClick={() => setActiveTab(tab.id)}
          >
            <AppIcon name={tab.icon} size={14} /> {isArabic ? tab.ar : tab.en}
          </button>
        ))}
      </div>

      {/* TAB 1: VOUCHERS */}
      {activeTab === "vouchers" && (
        <div className="card" style={{ padding: "16px" }}>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "14px" }}>
            <input
              type="text"
              className="form-input"
              style={{ maxWidth: "240px" }}
              placeholder={isArabic ? "بحث برقم السند أو المستفيد..." : "Search voucher # or party..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select className="form-input" style={{ maxWidth: "160px" }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">{isArabic ? "كل السندات" : "All Types"}</option>
              <option value="PAYMENT">{isArabic ? "سند صرف" : "Payment"}</option>
              <option value="RECEIPT">{isArabic ? "سند قبض" : "Receipt"}</option>
              <option value="TRANSFER">{isArabic ? "تحويل داخلي" : "Transfer"}</option>
            </select>
            <select className="form-input" style={{ maxWidth: "160px" }} value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}>
              <option value="">{isArabic ? "كل طرق الدفع" : "All Methods"}</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m.id} value={m.id}>{isArabic ? m.ar : m.en}</option>
              ))}
            </select>
          </div>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "رقم السند" : "Voucher #"}</th>
                  <th>{isArabic ? "النوع" : "Type"}</th>
                  <th>{isArabic ? "التاريخ" : "Date"}</th>
                  <th>{isArabic ? "الطريقة" : "Method"}</th>
                  <th>{isArabic ? "المستفيد / الطرف" : "Beneficiary"}</th>
                  <th>{isArabic ? "المبلغ" : "Amount"}</th>
                  <th>{isArabic ? "الحالة" : "Status"}</th>
                  <th>{isArabic ? "إجراءات" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {filteredVouchers.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: "center", padding: "24px", color: "#64748b" }}>
                      {isArabic ? "لا توجد سندات بعد" : "No vouchers found"}
                    </td>
                  </tr>
                ) : (
                  filteredVouchers.map((v) => (
                    <tr key={v.id}>
                      <td style={{ fontWeight: 600 }}>{v.voucherNumber}</td>
                      <td>{v.voucherType === "RECEIPT" ? (isArabic ? "قبض" : "Receipt") : isArabic ? "صرف" : "Payment"}</td>
                      <td>{String(v.voucherDate).slice(0, 10)}</td>
                      <td>{v.paymentMethod}</td>
                      <td>{v.beneficiaryName || v.description || "—"}</td>
                      <td style={{ fontWeight: 600 }}>{formatLocalizedMoney(v.totalAmountBase, isArabic, { minDecimals: 2 })}</td>
                      <td>{v.status === "POSTED" ? "✅" : v.status === "REVERSED" ? "↩️" : "📝"} {v.status}</td>
                      <td>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <button
                            type="button"
                            className="pagination-btn"
                            style={{ padding: "4px 8px", fontSize: "0.78rem" }}
                            onClick={() => openVoucherPrintWindow(v, company || {})}
                            title={isArabic ? "طباعة / PDF" : "Print / PDF"}
                          >
                            <AppIcon name="fa-solid fa-print" size={15} />
                          </button>
                          <button
                            type="button"
                            className="pagination-btn"
                            style={{ padding: "4px 8px", fontSize: "0.78rem" }}
                            onClick={() => handleWhatsAppShare(v)}
                            title="WhatsApp"
                          >
                            <AppIcon name="fa-brands fa-whatsapp" size={15} />
                          </button>
                          {v.status === "POSTED" && (
                            <button
                              type="button"
                              className="pagination-btn"
                              style={{ padding: "4px 8px", fontSize: "0.78rem" }}
                              onClick={() => handleReverseVoucher(v)}
                            >
                              {isArabic ? "عكس" : "Reverse"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: CHECKS */}
      {activeTab === "checks" && (
        <div className="card" style={{ padding: "16px" }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "رقم الشيك" : "Check #"}</th>
                  <th>{isArabic ? "الاتجاه" : "Direction"}</th>
                  <th>{isArabic ? "البنك" : "Bank"}</th>
                  <th>{isArabic ? "الطرف" : "Party"}</th>
                  <th>{isArabic ? "تاريخ الاستحقاق" : "Due Date"}</th>
                  <th>{isArabic ? "المبلغ" : "Amount"}</th>
                  <th>{isArabic ? "الحالة" : "Status"}</th>
                  <th>{isArabic ? "إجراء" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {checks.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: "center", padding: "24px", color: "#64748b" }}>
                      {isArabic ? "لا توجد شيكات مسجلة بعد" : "No checks recorded yet"}
                    </td>
                  </tr>
                ) : (
                  checks.map((chk) => {
                    const st = CHECK_STATUS_LABEL[chk.status] || CHECK_STATUS_LABEL.UNDER_COLLECTION;
                    return (
                      <tr key={chk.id}>
                        <td style={{ fontWeight: 600 }}>{chk.checkNumber}</td>
                        <td>{chk.direction === "INCOMING" ? (isArabic ? "أوراق قبض (وارد)" : "Incoming") : isArabic ? "أوراق دفع (صادر)" : "Outgoing"}</td>
                        <td>{chk.bankName || "—"}</td>
                        <td>{chk.partyName || chk.drawerName || chk.beneficiaryName || "—"}</td>
                        <td>{String(chk.dueDate).slice(0, 10)}</td>
                        <td style={{ fontWeight: 600 }}>{formatLocalizedMoney(chk.amountBase, isArabic, { minDecimals: 2 })}</td>
                        <td>
                          <span style={{ padding: "3px 10px", borderRadius: "999px", fontSize: "0.78rem", fontWeight: 600, background: st.bg, color: st.color }}>
                            {isArabic ? st.ar : st.en}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            {chk.status === "UNDER_COLLECTION" && (
                              <button type="button" className="pagination-btn" style={{ padding: "4px 8px", fontSize: "0.75rem" }} onClick={() => handleCheckAction(chk, "DEPOSITED")}>
                                {isArabic ? "إيداع" : "Deposit"}
                              </button>
                            )}
                            {(chk.status === "UNDER_COLLECTION" || chk.status === "DEPOSITED") && (
                              <>
                                <button type="button" className="primary-btn" style={{ padding: "4px 8px", fontSize: "0.75rem" }} onClick={() => handleCheckAction(chk, "COLLECTED")}>
                                  {isArabic ? "تحصيل" : "Collect"}
                                </button>
                                <button type="button" className="pagination-btn" style={{ padding: "4px 8px", fontSize: "0.75rem" }} onClick={() => handleCheckAction(chk, "BOUNCED")}>
                                  {isArabic ? "مرتد" : "Bounce"}
                                </button>
                              </>
                            )}
                            {chk.status === "ISSUED" && (
                              <>
                                <button type="button" className="primary-btn" style={{ padding: "4px 8px", fontSize: "0.75rem" }} onClick={() => handleCheckAction(chk, "CLEARED")}>
                                  {isArabic ? "صرف" : "Clear"}
                                </button>
                                <button type="button" className="pagination-btn" style={{ padding: "4px 8px", fontSize: "0.75rem" }} onClick={() => handleCheckAction(chk, "BOUNCED")}>
                                  {isArabic ? "مرتد" : "Bounce"}
                                </button>
                              </>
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

      {/* TAB 3: SAFES & BANKS */}
      {activeTab === "accounts" && (
        <div className="card" style={{ padding: "16px" }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "الكود" : "Code"}</th>
                  <th>{isArabic ? "الاسم" : "Name"}</th>
                  <th>{isArabic ? "النوع" : "Type"}</th>
                  <th>{isArabic ? "البنك" : "Bank"}</th>
                  <th>IBAN</th>
                  <th>SWIFT</th>
                  <th>{isArabic ? "العملة" : "Currency"}</th>
                </tr>
              </thead>
              <tbody>
                {treasuryAccounts.map((acc) => (
                  <tr key={acc.id}>
                    <td style={{ fontWeight: 600 }}>{acc.code}</td>
                    <td>{isArabic ? acc.nameAr : acc.nameEn || acc.nameAr}</td>
                    <td>{acc.type}</td>
                    <td>{acc.bankName || "—"}</td>
                    <td><code>{acc.iban || "—"}</code></td>
                    <td><code>{acc.swiftCode || "—"}</code></td>
                    <td>{acc.currency}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: BANK RECONCILIATION */}
      {activeTab === "reconciliation" && (
        <div className="card" style={{ padding: "16px" }}>
          <form onSubmit={handleCreateReconciliation} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px", marginBottom: "18px", alignItems: "end" }}>
            <div>
              <label>{isArabic ? "الحساب البنكي / الخزينة" : "Bank / Treasury Account"}</label>
              <select className="form-input" value={recForm.treasuryAccountId} onChange={(e) => setRecForm((p) => ({ ...p, treasuryAccountId: e.target.value }))}>
                {treasuryAccounts.map((t) => (
                  <option key={t.id} value={t.id}>{isArabic ? t.nameAr : t.nameEn || t.nameAr}</option>
                ))}
              </select>
            </div>
            <div>
              <label>{isArabic ? "تاريخ كشف الحساب" : "Statement Date"}</label>
              <input type="date" className="form-input" required value={recForm.statementDate} onChange={(e) => setRecForm((p) => ({ ...p, statementDate: e.target.value }))} />
            </div>
            <div>
              <label>{isArabic ? "رصيد كشف البنك" : "Statement Balance"}</label>
              <input type="number" step="0.01" className="form-input" required value={recForm.statementBalance} onChange={(e) => setRecForm((p) => ({ ...p, statementBalance: e.target.value }))} />
            </div>
            <button type="submit" className="primary-btn" disabled={submitting}>
              {isArabic ? "مطابقة وحفظ التسوية" : "Reconcile & Save"}
            </button>
          </form>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "التاريخ" : "Date"}</th>
                  <th>{isArabic ? "الحساب" : "Account"}</th>
                  <th>{isArabic ? "رصيد كشف البنك" : "Statement Balance"}</th>
                  <th>{isArabic ? "رصيد الدفاتر" : "Book Balance"}</th>
                  <th>{isArabic ? "الفرق" : "Difference"}</th>
                  <th>{isArabic ? "الحالة" : "Status"}</th>
                </tr>
              </thead>
              <tbody>
                {reconciliations.map((r) => (
                  <tr key={r.id}>
                    <td>{String(r.statementDate).slice(0, 10)}</td>
                    <td>{r.treasuryAccountId?.nameAr || "—"}</td>
                    <td>{formatLocalizedMoney(r.statementBalance, isArabic, { minDecimals: 2 })}</td>
                    <td>{formatLocalizedMoney(r.bookBalance, isArabic, { minDecimals: 2 })}</td>
                    <td style={{ fontWeight: 700, color: r.difference === 0 ? "#15803d" : "#b91c1c" }}>
                      {formatLocalizedMoney(r.difference, isArabic, { minDecimals: 2 })}
                    </td>
                    <td>{r.status === "RECONCILED" ? "✅ مطابق" : "📝 مسودة"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: CREATE VOUCHER (Section 5.5) */}
      {showVoucherModal && (
        <div className="customer-modal-overlay" role="dialog" aria-modal="true">
          <div
            className="customer-modal-card"
            style={{ maxWidth: "1080px", width: "96%", maxHeight: "92vh", overflowY: "auto", textAlign: "start" }}
          >
            <div className="customer-modal-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
              <div>
                <h2 style={{ margin: 0 }}>
                  {voucherForm.voucherType === "RECEIPT"
                    ? isArabic ? "إضافة سند قبض جديد" : "New Receipt Voucher"
                    : isArabic ? "إضافة سند صرف جديد" : "New Payment Voucher"}
                </h2>
                <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: "#64748b" }}>
                  {isArabic
                    ? "اختر الحسابات من دليل الحسابات (جميع الحسابات) وحدد حساب الصندوق / البنك / الكاشير المقابل."
                    : "Select accounts from the Chart of Accounts and link the Safe / Bank / Cashier account."}
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <span
                  style={{
                    padding: "5px 12px",
                    borderRadius: "999px",
                    fontSize: "0.8rem",
                    fontWeight: 700,
                    background: voucherTotal > 0 ? "#dcfce7" : "#fef3c7",
                    color: voucherTotal > 0 ? "#15803d" : "#b45309",
                  }}
                >
                  {voucherTotal > 0
                    ? isArabic ? "✅ القيد المحاسبي متزن" : "✅ Balanced"
                    : isArabic ? "⚠️ أدخل المبلغ ليتزن القيد" : "⚠️ Enter amount"}
                </span>
                <button type="button" className="customer-modal-close" onClick={() => setShowVoucherModal(false)}>×</button>
              </div>
            </div>

            <form onSubmit={(e) => handleSaveVoucher(e, false)} style={{ padding: "16px" }}>
              {/* Top Info Strip */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
                  gap: "10px",
                  marginBottom: "14px",
                  padding: "12px",
                  borderRadius: "12px",
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                }}
              >
                <div>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    {isArabic ? "الشركة" : "Company"}
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    disabled
                    value={company?.nameAr || (isArabic ? "الشركة الرئيسية" : "Main Company")}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    {isArabic ? "رقم السند" : "Voucher #"}
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    disabled
                    value={isArabic ? "تلقائي عند الحفظ" : "Auto-generated"}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    {isArabic ? "التاريخ *" : "Date *"}
                  </label>
                  <input
                    type="date"
                    className="form-input"
                    required
                    value={voucherForm.voucherDate}
                    onChange={(e) => setVoucherForm((p) => ({ ...p, voucherDate: e.target.value }))}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    {isArabic ? "اسم المستفيد / الطرف" : "Beneficiary / Party"}
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder={isArabic ? "عميل / مورد / موظف..." : "Customer / Supplier..."}
                    value={voucherForm.beneficiaryName}
                    onChange={(e) => setVoucherForm((p) => ({ ...p, beneficiaryName: e.target.value }))}
                  />
                </div>
                <div>
                  <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>
                    {isArabic ? "البيان العام *" : "Description *"}
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    required
                    placeholder={isArabic ? "وصف السند..." : "Voucher description..."}
                    value={voucherForm.description}
                    onChange={(e) => setVoucherForm((p) => ({ ...p, description: e.target.value }))}
                  />
                </div>
              </div>

              {voucherForm.paymentMethod === "CHECK" && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px", marginBottom: "12px", background: "#fffbeb", border: "1px solid #fde68a", padding: "10px", borderRadius: "10px" }}>
                  <div>
                    <label>{isArabic ? "رقم الشيك *" : "Check Number *"}</label>
                    <input type="text" className="form-input" required value={voucherForm.checkNumber} onChange={(e) => setVoucherForm((p) => ({ ...p, checkNumber: e.target.value }))} />
                  </div>
                  <div>
                    <label>{isArabic ? "تاريخ الاستحقاق *" : "Due Date *"}</label>
                    <input type="date" className="form-input" required value={voucherForm.checkDueDate} onChange={(e) => setVoucherForm((p) => ({ ...p, checkDueDate: e.target.value }))} />
                  </div>
                  <div>
                    <label>{isArabic ? "البنك المسحوب عليه" : "Drawn Bank"}</label>
                    <input type="text" className="form-input" value={voucherForm.checkBankName} onChange={(e) => setVoucherForm((p) => ({ ...p, checkBankName: e.target.value }))} />
                  </div>
                </div>
              )}

              {(voucherForm.paymentMethod === "BANK_TRANSFER" || voucherForm.paymentMethod === "INSTAPAY") && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px", marginBottom: "12px", background: "#eff6ff", border: "1px solid #bfdbfe", padding: "10px", borderRadius: "10px" }}>
                  <div>
                    <label>{isArabic ? "رقم مرجع الحوالة" : "Transfer Reference"}</label>
                    <input type="text" className="form-input" value={voucherForm.bankReference} onChange={(e) => setVoucherForm((p) => ({ ...p, bankReference: e.target.value }))} />
                  </div>
                  <div>
                    <label>{isArabic ? "IBAN المستفيد (مصري)" : "Beneficiary IBAN"}</label>
                    <input type="text" className="form-input" placeholder="EG..." value={voucherForm.beneficiaryIban} onChange={(e) => setVoucherForm((p) => ({ ...p, beneficiaryIban: e.target.value }))} />
                  </div>
                </div>
              )}

              {/* Quick Filter across ALL accounts */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "10px" }}>
                <strong style={{ fontSize: "0.92rem", color: "#0f172a" }}>
                  {isArabic ? "بنود الحسابات (جميع الحسابات)" : "Account Lines (All Accounts)"}
                </strong>
                <input
                  type="search"
                  className="form-input"
                  style={{ width: "320px", maxWidth: "100%" }}
                  placeholder={isArabic ? "ابحث باسم أو رقم الحساب (عميل - مورد - مصروف...)..." : "Search account by name or code..."}
                  value={accountSearch}
                  onChange={(e) => setAccountSearch(e.target.value)}
                />
              </div>

              <div className="table-responsive" style={{ marginBottom: "12px" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: "52px" }}>{isArabic ? "سطر" : "#"}</th>
                      <th style={{ width: "110px" }}>{isArabic ? "رقم الحساب" : "Code"}</th>
                      <th style={{ minWidth: "240px" }}>{isArabic ? "اسم الحساب (جميع الحسابات)" : "Account Name"}</th>
                      <th style={{ width: "120px" }}>{isArabic ? "مدين" : "Debit"}</th>
                      <th style={{ width: "120px" }}>{isArabic ? "دائن" : "Credit"}</th>
                      <th style={{ minWidth: "160px" }}>{isArabic ? "البيان" : "Line Note"}</th>
                      <th style={{ width: "130px" }}>{isArabic ? "مرجع فاتورة" : "Invoice Ref"}</th>
                      <th style={{ width: "52px" }} />
                    </tr>
                  </thead>
                  <tbody>
                    {voucherForm.lines.map((line, idx) => {
                      const selectedAcc = glAccounts.find((a) => String(a.id) === String(line.accountId));
                      const isReceipt = voucherForm.voucherType === "RECEIPT";
                      const amt = Number(line.amount) || 0;
                      return (
                        <tr key={idx}>
                          <td style={{ fontWeight: 700, color: "#64748b" }}>{idx + 1}</td>
                          <td style={{ fontFamily: "monospace", fontWeight: 700, color: "#1d4ed8" }}>
                            {selectedAcc ? selectedAcc.code : "—"}
                          </td>
                          <td>
                            <select
                              className="form-input"
                              required
                              value={line.accountId}
                              onChange={(e) =>
                                setVoucherForm((p) => ({
                                  ...p,
                                  lines: p.lines.map((l, i) => (i === idx ? { ...l, accountId: e.target.value } : l)),
                                }))
                              }
                            >
                              <option value="">{isArabic ? "اختر الحساب (جميع الحسابات)..." : "Select account..."}</option>
                              {(filteredGlAccounts.length > 0 ? filteredGlAccounts : glAccounts).map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.code} — {isArabic ? a.nameAr : a.nameEn || a.nameAr}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            {isReceipt ? (
                              <input type="text" className="form-input" disabled value="0.00" style={{ background: "#f8fafc", color: "#94a3b8", textAlign: "end" }} />
                            ) : (
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                className="form-input"
                                style={{ textAlign: "end" }}
                                value={line.amount}
                                onChange={(e) =>
                                  setVoucherForm((p) => ({
                                    ...p,
                                    lines: p.lines.map((l, i) => (i === idx ? { ...l, amount: e.target.value } : l)),
                                  }))
                                }
                              />
                            )}
                          </td>
                          <td>
                            {!isReceipt ? (
                              <input type="text" className="form-input" disabled value="0.00" style={{ background: "#f8fafc", color: "#94a3b8", textAlign: "end" }} />
                            ) : (
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                className="form-input"
                                style={{ textAlign: "end" }}
                                value={line.amount}
                                onChange={(e) =>
                                  setVoucherForm((p) => ({
                                    ...p,
                                    lines: p.lines.map((l, i) => (i === idx ? { ...l, amount: e.target.value } : l)),
                                  }))
                                }
                              />
                            )}
                          </td>
                          <td>
                            <input
                              type="text"
                              className="form-input"
                              placeholder={isArabic ? "بيان السطر..." : "Note..."}
                              value={line.description}
                              onChange={(e) =>
                                setVoucherForm((p) => ({
                                  ...p,
                                  lines: p.lines.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l)),
                                }))
                              }
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              className="form-input"
                              placeholder="INV-..."
                              value={line.invoiceRef}
                              onChange={(e) =>
                                setVoucherForm((p) => ({
                                  ...p,
                                  lines: p.lines.map((l, i) => (i === idx ? { ...l, invoiceRef: e.target.value } : l)),
                                }))
                              }
                            />
                          </td>
                          <td>
                            {voucherForm.lines.length > 1 && (
                              <button
                                type="button"
                                className="pagination-btn"
                                style={{ color: "#b91c1c", borderColor: "#fecaca" }}
                                onClick={() => setVoucherForm((p) => ({ ...p, lines: p.lines.filter((_, i) => i !== idx) }))}
                                title={isArabic ? "حذف السطر" : "Remove line"}
                              >
                                ×
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}

                    {/* Add Line + Subtotals Row */}
                    <tr style={{ background: "#f8fafc", fontWeight: 700 }}>
                      <td colSpan={3}>
                        <button
                          type="button"
                          className="primary-btn"
                          style={{ padding: "6px 12px", fontSize: "0.82rem" }}
                          onClick={() => setVoucherForm((p) => ({ ...p, lines: [...p.lines, createEmptyLine()] }))}
                        >
                          + {isArabic ? "إضافة سطر" : "Add Line"}
                        </button>
                      </td>
                      <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums" }}>
                        {voucherForm.voucherType === "PAYMENT" ? formatLocalizedMoney(voucherTotal, isArabic, { minDecimals: 2 }) : "0.00"}
                      </td>
                      <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums" }}>
                        {voucherForm.voucherType === "RECEIPT" ? formatLocalizedMoney(voucherTotal, isArabic, { minDecimals: 2 }) : "0.00"}
                      </td>
                      <td colSpan={3} style={{ color: "#64748b", fontSize: "0.82rem" }}>
                        {isArabic ? "إجمالي بنود الحسابات" : "Account Lines Total"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Counter Account Row: Safe / Bank / Cashier Account */}
              <div
                style={{
                  padding: "14px",
                  borderRadius: "12px",
                  background: "#eff6ff",
                  border: "1px solid #bfdbfe",
                  marginBottom: "14px",
                }}
              >
                <div style={{ fontWeight: 800, color: "#1e3a8a", fontSize: "0.9rem", marginBottom: "10px" }}>
                  {voucherForm.voucherType === "RECEIPT"
                    ? isArabic ? "إضافة حساب مدين (حساب الصندوق / البنك / الكاشير)" : "Debit Account (Safe / Bank / Cashier)"
                    : isArabic ? "إضافة حساب دائن (حساب الصندوق / البنك / الكاشير)" : "Credit Account (Safe / Bank / Cashier)"}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "10px", alignItems: "end" }}>
                  <div>
                    <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1e3a8a" }}>
                      {isArabic ? "حساب الكاشير / الصندوق / البنك *" : "Cashier / Safe / Bank *"}
                    </label>
                    <select
                      className="form-input"
                      required
                      value={voucherForm.treasuryAccountId}
                      onChange={(e) => setVoucherForm((p) => ({ ...p, treasuryAccountId: e.target.value }))}
                    >
                      {treasuryAccounts.map((t) => (
                        <option key={t.id} value={t.id}>
                          {isArabic ? t.nameAr : t.nameEn || t.nameAr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1e3a8a" }}>
                      {isArabic ? "نوع السند / طريقة الدفع" : "Payment Method"}
                    </label>
                    <select
                      className="form-input"
                      value={voucherForm.paymentMethod}
                      onChange={(e) => setVoucherForm((p) => ({ ...p, paymentMethod: e.target.value }))}
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m.id} value={m.id}>{isArabic ? m.ar : m.en}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#1e3a8a" }}>
                      {voucherForm.voucherType === "RECEIPT"
                        ? isArabic ? "المبلغ (مدين)" : "Amount (Debit)"
                        : isArabic ? "المبلغ (دائن)" : "Amount (Credit)"}
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      disabled
                      style={{ fontWeight: 800, color: "#15803d", background: "#ffffff", textAlign: "end" }}
                      value={formatLocalizedMoney(voucherTotal, isArabic, { minDecimals: 2 })}
                    />
                  </div>
                </div>
              </div>

              {/* Bottom 3-Card Balance Summary */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                  gap: "10px",
                  marginBottom: "16px",
                }}
              >
                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "10px 14px", textAlign: "center" }}>
                  <div style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: 700 }}>{isArabic ? "مدين" : "Debit"}</div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "#0f172a", marginTop: "2px", fontVariantNumeric: "tabular-nums" }}>
                    {formatLocalizedMoney(voucherTotal, isArabic, { minDecimals: 2 })}
                  </div>
                </div>
                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "10px 14px", textAlign: "center" }}>
                  <div style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: 700 }}>{isArabic ? "دائن" : "Credit"}</div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "#0f172a", marginTop: "2px", fontVariantNumeric: "tabular-nums" }}>
                    {formatLocalizedMoney(voucherTotal, isArabic, { minDecimals: 2 })}
                  </div>
                </div>
                <div style={{ background: "#ecfdf5", border: "1px solid #bbf7d0", borderRadius: "10px", padding: "10px 14px", textAlign: "center" }}>
                  <div style={{ fontSize: "0.78rem", color: "#15803d", fontWeight: 700 }}>{isArabic ? "رصيد (الفرق)" : "Balance Diff"}</div>
                  <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "#15803d", marginTop: "2px", fontVariantNumeric: "tabular-nums" }}>
                    {formatLocalizedMoney(0, isArabic, { minDecimals: 2 })}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <button type="button" className="pagination-btn" onClick={() => setShowVoucherModal(false)}>
                  {isArabic ? "إلغاء" : "Cancel"}
                </button>
                <button type="submit" className="pagination-btn" disabled={submitting}>
                  {isArabic ? "حفظ وترحيل" : "Save & Post"}
                </button>
                <button type="button" className="primary-btn" disabled={submitting} onClick={(e) => handleSaveVoucher(e, true)}>
                  <AppIcon name="fa-solid fa-print" size={15} /> {isArabic ? "حفظ وطباعة" : "Save & Print"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
