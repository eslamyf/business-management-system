import PageSkeleton from "../components/PageSkeleton";
import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";
import { logFirstRenderAfterData } from "../utils/perfLogger";
import ExportMenu from "../components/ExportMenu";

const ACCOUNT_TYPE_LABELS = {
  ASSET: { ar: "أصول", en: "Asset" },
  LIABILITY: { ar: "التزامات", en: "Liability" },
  EQUITY: { ar: "حقوق ملكية", en: "Equity" },
  REVENUE: { ar: "إيرادات", en: "Revenue" },
  EXPENSE: { ar: "مصروفات", en: "Expense" },
};

const STATUS_BADGE = {
  DRAFT: { ar: "مسودة", en: "Draft", color: "#64748b", bg: "#f1f5f9" },
  POSTED: { ar: "مرحّل", en: "Posted", color: "#15803d", bg: "#dcfce7" },
  REVERSED: { ar: "معكوس", en: "Reversed", color: "#b45309", bg: "#fef3c7" },
  LOCKED: { ar: "مقفل", en: "Locked", color: "#1d4ed8", bg: "#dbeafe" },
  OPEN: { ar: "مفتوحة", en: "Open", color: "#15803d", bg: "#dcfce7" },
  CLOSED: { ar: "مغلقة", en: "Closed", color: "#b91c1c", bg: "#fee2e2" },
};

function createEmptyLine() {
  return { accountId: "", description: "", debit: "", credit: "" };
}

export default function GeneralLedger() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("journals");
  const [loading, setLoading] = useState(true);
  const [tabLoading, setTabLoading] = useState(false);
  const [orgData, setOrgData] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [journals, setJournals] = useState([]);
  const [journalPage, setJournalPage] = useState(1);
  const [journalPagination, setJournalPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [trialBalance, setTrialBalance] = useState(null);
  const [fiscalYears, setFiscalYears] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [integrityReport, setIntegrityReport] = useState(null);
  const loadedTabsRef = useRef(new Set(["journals", "coa"]));

  // CoA search & create (debounced to avoid re-filtering on every keystroke)
  const [coaSearch, setCoaSearch] = useState("");
  const [debouncedCoaSearch, setDebouncedCoaSearch] = useState("");
  const [coaTypeFilter, setCoaTypeFilter] = useState("");
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newAcc, setNewAcc] = useState({
    code: "",
    nameAr: "",
    nameEn: "",
    type: "EXPENSE",
    parentId: "",
    isPostable: true,
  });

  // New Journal Entry modal
  const [showNewJournal, setShowNewJournal] = useState(false);
  const [journalForm, setJournalForm] = useState({
    entryDate: new Date().toISOString().slice(0, 10),
    description: "",
    currency: "EGP",
    exchangeRate: 1,
    postImmediately: true,
    lines: [createEmptyLine(), createEmptyLine()],
  });
  const [submitting, setSubmitting] = useState(false);

  // Debounce CoA search input
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedCoaSearch(coaSearch), 220);
    return () => window.clearTimeout(timer);
  }, [coaSearch]);

  // Fast initial mount: load ONLY what the default Journals tab + header need (3 calls instead of 6)
  const fetchCoreData = useCallback(async (page = 1) => {
    const [orgRes, accRes, jvRes] = await Promise.all([
      api.get("/org/bootstrap"),
      api.get("/accounting/accounts"),
      api.get(`/accounting/journals?page=${page}&limit=25`),
    ]);
    return {
      org: orgRes.data,
      accounts: accRes.data || [],
      journals: jvRes.data?.items || [],
      pagination: jvRes.data?.pagination || { page, limit: 25, total: 0, totalPages: 1 },
    };
  }, []);

  const loadTabData = useCallback(
    async (tab, force = false) => {
      if (!force && loadedTabsRef.current.has(tab)) return;
      if (tab !== "trial-balance" && tab !== "fiscal" && tab !== "audit") return;
      setTabLoading(true);
      try {
        if (tab === "trial-balance") {
          const res = await api.get("/accounting/trial-balance");
          setTrialBalance(res.data);
        } else if (tab === "fiscal") {
          const res = await api.get("/accounting/fiscal-years");
          setFiscalYears(res.data || []);
        } else if (tab === "audit") {
          const res = await api.get("/org/audit-logs?limit=30");
          setAuditLogs(res.data?.items || []);
        }
        loadedTabsRef.current.add(tab);
      } catch (err) {
        toast.error(getLocalizedError(err, isArabic));
      } finally {
        setTabLoading(false);
      }
    },
    [isArabic, toast]
  );

  const loadAll = useCallback(
    async (page = journalPage) => {
      setLoading(true);
      try {
        const data = await fetchCoreData(page);
        setOrgData(data.org);
        setAccounts(data.accounts);
        setJournals(data.journals);
        setJournalPagination(data.pagination);
        // Clear secondary tab cache so next visit/current tab refreshes accurately
        loadedTabsRef.current = new Set(["journals", "coa"]);
        if (activeTab === "trial-balance" || activeTab === "fiscal" || activeTab === "audit") {
          await loadTabData(activeTab, true);
        }
      } catch (err) {
        toast.error(getLocalizedError(err, isArabic));
      } finally {
        setLoading(false);
      }
    },
    [activeTab, fetchCoreData, isArabic, journalPage, loadTabData, toast]
  );

  useEffect(() => {
    let active = true;
    fetchCoreData(journalPage)
      .then((data) => {
        if (!active) return;
        const readyAt = performance.now();
        setOrgData(data.org);
        setAccounts(data.accounts);
        setJournals(data.journals);
        setJournalPagination(data.pagination);
        logFirstRenderAfterData("GeneralLedger", readyAt);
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
  }, [fetchCoreData, isArabic, journalPage, toast]);

  const postableAccounts = useMemo(
    () => accounts.filter((a) => a.isPostable && a.isActive),
    [accounts]
  );

  const groupAccounts = useMemo(
    () => accounts.filter((a) => !a.isPostable && a.isActive),
    [accounts]
  );

  const filteredAccounts = useMemo(() => {
    const q = debouncedCoaSearch.trim().toLowerCase();
    return accounts.filter((a) => {
      if (coaTypeFilter && a.type !== coaTypeFilter) return false;
      if (!q) return true;
      return (
        a.code.toLowerCase().includes(q) ||
        a.nameAr.toLowerCase().includes(q) ||
        (a.nameEn || "").toLowerCase().includes(q)
      );
    });
  }, [accounts, debouncedCoaSearch, coaTypeFilter]);

  const journalTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const line of journalForm.lines) {
      debit += Number(line.debit) || 0;
      credit += Number(line.credit) || 0;
    }
    const diff = Math.round((debit - credit) * 100) / 100;
    return { debit, credit, diff, balanced: debit > 0 && diff === 0 };
  }, [journalForm.lines]);

  const handleLineChange = (index, field, value) => {
    setJournalForm((prev) => {
      const nextLines = prev.lines.map((line, idx) => {
        if (idx !== index) return line;
        const updated = { ...line, [field]: value };
        if (field === "debit" && Number(value) > 0) updated.credit = "";
        if (field === "credit" && Number(value) > 0) updated.debit = "";
        return updated;
      });
      return { ...prev, lines: nextLines };
    });
  };

  const handleCreateJournal = async (e) => {
    e.preventDefault();
    if (journalForm.postImmediately && !journalTotals.balanced) {
      toast.error(
        isArabic
          ? `القيد غير متزن: الفرق ${Math.abs(journalTotals.diff).toFixed(2)} جنيه`
          : `Journal is not balanced (difference: ${Math.abs(journalTotals.diff).toFixed(2)})`
      );
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/accounting/journals", {
        entryDate: journalForm.entryDate,
        description: journalForm.description,
        currency: journalForm.currency,
        exchangeRate: Number(journalForm.exchangeRate) || 1,
        postImmediately: journalForm.postImmediately,
        lines: journalForm.lines
          .filter((l) => l.accountId && (Number(l.debit) > 0 || Number(l.credit) > 0))
          .map((l) => ({
            accountId: l.accountId,
            description: l.description,
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0,
          })),
      });
      toast.success(isArabic ? "تم حفظ قيد اليومية بنجاح" : "Journal entry saved successfully");
      setShowNewJournal(false);
      setJournalForm({
        entryDate: new Date().toISOString().slice(0, 10),
        description: "",
        currency: "EGP",
        exchangeRate: 1,
        postImmediately: true,
        lines: [createEmptyLine(), createEmptyLine()],
      });
      await loadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostDraft = async (id) => {
    try {
      await api.post(`/accounting/journals/${id}/post`);
      toast.success(isArabic ? "تم ترحيل القيد بنجاح" : "Journal entry posted");
      await loadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  const handleReverseJournal = async (entry) => {
    const ok = await toast.confirm({
      title: isArabic ? "عكس قيد مرحّل" : "Reverse Posted Journal",
      message: isArabic
        ? `القيود المرحّلة لا تُحذف. هل تريد إنشاء قيد عكسي للقيد ${entry.entryNumber}؟`
        : `Posted journals cannot be deleted. Create a reversal entry for ${entry.entryNumber}?`,
      confirmText: isArabic ? "إنشاء قيد عكسي" : "Create Reversal",
      cancelText: isArabic ? "إلغاء" : "Cancel",
      variant: "danger",
    });
    if (!ok) return;

    try {
      await api.post(`/accounting/journals/${entry.id}/reverse`, {
        reason: isArabic ? "قيد عكسي يدوي من شاشة المحاسبة" : "Manual reversal from GL",
      });
      toast.success(isArabic ? "تم إنشاء القيد العكسي بنجاح" : "Reversal entry posted");
      await loadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/accounting/accounts", {
        ...newAcc,
        parentId: newAcc.parentId || null,
      });
      toast.success(isArabic ? "تمت إضافة الحساب بنجاح" : "Account created");
      setShowAddAccount(false);
      setNewAcc({ code: "", nameAr: "", nameEn: "", type: "EXPENSE", parentId: "", isPostable: true });
      await loadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePeriod = async (fyId, period) => {
    const nextStatus = period.status === "OPEN" ? "CLOSED" : "OPEN";
    try {
      await api.patch(`/accounting/fiscal-years/${fyId}/periods/${period.periodNumber}`, {
        status: nextStatus,
      });
      toast.success(
        isArabic
          ? `تم تحديث حالة الفترة إلى ${nextStatus === "OPEN" ? "مفتوحة" : "مغلقة"}`
          : `Period updated to ${nextStatus}`
      );
      await loadAll();
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  const handleRunIntegrityCheck = async () => {
    try {
      const { data } = await api.get("/accounting/integrity-check");
      setIntegrityReport(data);
      if (data.healthy) {
        toast.success(isArabic ? "فحص السلامة المحاسبية: سليم 100%" : "Accounting integrity check passed");
      } else {
        toast.error(isArabic ? "توجد فروقات تحتاج مراجعة!" : "Integrity issues detected!");
      }
    } catch (err) {
      toast.error(getLocalizedError(err, isArabic));
    }
  };

  if (loading) {
    return (
      <PageSkeleton
        label={isArabic ? "جاري تحميل النواة المحاسبية..." : "Loading General Ledger..."}
      />
    );
  }

  return (
    <div className="page-container">
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h1 className="page-title">
            {isArabic ? "المحاسبة العامة (EAS)" : "General Ledger (EAS)"}
          </h1>
          <p className="page-subtitle">
            {orgData?.company
              ? `${orgData.company.nameAr} · ${orgData.mainBranch?.nameAr || ""} · ${orgData.company.baseCurrency}`
              : isArabic
                ? "شجرة الحسابات المصرية، قيود اليومية، ميزان المراجعة، والفترات المالية"
                : "Egyptian Chart of Accounts, Journal Entries, Trial Balance & Fiscal Periods"}
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <ExportMenu
            rows={
              activeTab === "coa"
                ? filteredAccounts.map((a) => ({
                    [isArabic ? "رقم الحساب" : "Code"]: a.code,
                    [isArabic ? "اسم الحساب" : "Name"]: isArabic ? a.nameAr : a.nameEn,
                    [isArabic ? "التصنيف" : "Type"]: a.type,
                    [isArabic ? "الطبيعة" : "Normal"]: a.normalBalance,
                  }))
                : activeTab === "trial" && trialBalance
                  ? trialBalance.rows.map((r) => ({
                      [isArabic ? "الكود" : "Code"]: r.code,
                      [isArabic ? "الحساب" : "Account"]: isArabic ? r.nameAr : r.nameEn,
                      [isArabic ? "مدين" : "Debit"]: r.debit,
                      [isArabic ? "دائن" : "Credit"]: r.credit,
                      [isArabic ? "رصيد مدين" : "Closing Debit"]: r.closingDebit,
                      [isArabic ? "رصيد دائن" : "Closing Credit"]: r.closingCredit,
                    }))
                  : journals.map((j) => ({
                      [isArabic ? "رقم القيد" : "Entry #"]: j.entryNumber,
                      [isArabic ? "التاريخ" : "Date"]: String(j.entryDate).slice(0, 10),
                      [isArabic ? "النوع" : "Type"]: j.entryType,
                      [isArabic ? "البيان" : "Description"]: j.description,
                      [isArabic ? "مدين" : "Debit"]: j.totalDebitBase,
                      [isArabic ? "دائن" : "Credit"]: j.totalCreditBase,
                      [isArabic ? "الحالة" : "Status"]: j.status,
                    }))
            }
            fileName={`NEXORA-GL-${activeTab}`}
            title={isArabic ? "تقرير المحاسبة العامة" : "General Ledger Report"}
          />
          <button type="button" className="pagination-btn" onClick={handleRunIntegrityCheck}>
            <AppIcon name="fa-solid fa-shield-halved" size={15} />{" "}
            {isArabic ? "فحص السلامة المحاسبية" : "Integrity Check"}
          </button>
          <button type="button" className="primary-btn" onClick={() => setShowNewJournal(true)}>
            <AppIcon name="fa-solid fa-plus" size={15} />{" "}
            {isArabic ? "قيد يومية جديد" : "New Journal Entry"}
          </button>
        </div>
      </div>

      {integrityReport && (
        <div
          className="card"
          style={{
            marginBottom: "16px",
            padding: "12px 16px",
            borderInlineStart: `4px solid ${integrityReport.healthy ? "#16a34a" : "#dc2626"}`,
          }}
        >
          <strong>
            {integrityReport.healthy
              ? isArabic
                ? "✅ فحص السلامة المحاسبية: جميع القيود متزنة وميزان المراجعة مطابق 100%"
                : "✅ Integrity Check: All journals balanced and Trial Balance matches 100%"
              : isArabic
                ? "⚠️ تم اكتشاف فروقات محاسبية"
                : "⚠️ Accounting integrity issues detected"}
          </strong>
          <div style={{ fontSize: "0.85rem", color: "#475569", marginTop: "4px" }}>
            {isArabic
              ? `القيود المفحوصة: ${integrityReport.checkedJournalsCount} | قيود غير متزنة: ${integrityReport.unbalancedEntries.length}`
              : `Checked journals: ${integrityReport.checkedJournalsCount} | Unbalanced: ${integrityReport.unbalancedEntries.length}`}
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
        {[
          { id: "journals", ar: "قيود اليومية", en: "Journal Entries", icon: "fa-book" },
          { id: "coa", ar: `شجرة الحسابات (${accounts.length})`, en: `Chart of Accounts (${accounts.length})`, icon: "fa-sitemap" },
          { id: "trial", ar: "ميزان المراجعة", en: "Trial Balance", icon: "fa-scale-balanced" },
          { id: "fiscal", ar: "الفترات المالية", en: "Fiscal Periods", icon: "fa-calendar-days" },
          { id: "audit", ar: "سجل المراجعة (Audit)", en: "Audit Log", icon: "fa-clock-rotate-left" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? "primary-btn" : "pagination-btn"}
            onClick={() => {
              setActiveTab(tab.id);
              loadTabData(tab.id);
            }}
          >
            <AppIcon name={tab.icon} size={14} />{" "}
            {isArabic ? tab.ar : tab.en}
          </button>
        ))}
      </div>

      {/* TAB 1: JOURNAL ENTRIES */}
      {activeTab === "journals" && (
        <div className="card" style={{ padding: "16px" }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "رقم القيد" : "Entry #"}</th>
                  <th>{isArabic ? "التاريخ" : "Date"}</th>
                  <th>{isArabic ? "النوع" : "Type"}</th>
                  <th>{isArabic ? "البيان" : "Description"}</th>
                  <th>{isArabic ? "مدين" : "Debit"}</th>
                  <th>{isArabic ? "دائن" : "Credit"}</th>
                  <th>{isArabic ? "الحالة" : "Status"}</th>
                  <th>{isArabic ? "إجراء" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {journals.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: "center", padding: "24px", color: "#64748b" }}>
                      {isArabic
                        ? "لا توجد قيود يومية بعد. اضغط على «قيد يومية جديد» للبدء."
                        : "No journal entries yet. Click 'New Journal Entry' to start."}
                    </td>
                  </tr>
                ) : (
                  journals.map((jv) => {
                    const st = STATUS_BADGE[jv.status] || STATUS_BADGE.DRAFT;
                    return (
                      <tr key={jv.id}>
                        <td style={{ fontWeight: 600 }}>{jv.entryNumber}</td>
                        <td>{String(jv.entryDate).slice(0, 10)}</td>
                        <td>{jv.entryType}</td>
                        <td>{jv.description || "—"}</td>
                        <td>{formatLocalizedMoney(jv.totalDebitBase, isArabic, { minDecimals: 2 })}</td>
                        <td>{formatLocalizedMoney(jv.totalCreditBase, isArabic, { minDecimals: 2 })}</td>
                        <td>
                          <span
                            style={{
                              padding: "3px 10px",
                              borderRadius: "999px",
                              fontSize: "0.78rem",
                              fontWeight: 600,
                              color: st.color,
                              background: st.bg,
                            }}
                          >
                            {isArabic ? st.ar : st.en}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "6px" }}>
                            {jv.status === "DRAFT" && (
                              <button
                                type="button"
                                className="primary-btn"
                                style={{ padding: "4px 10px", fontSize: "0.78rem" }}
                                onClick={() => handlePostDraft(jv.id)}
                              >
                                {isArabic ? "ترحيل" : "Post"}
                              </button>
                            )}
                            {jv.status === "POSTED" && (
                              <button
                                type="button"
                                className="pagination-btn"
                                style={{ padding: "4px 10px", fontSize: "0.78rem" }}
                                onClick={() => handleReverseJournal(jv)}
                              >
                                {isArabic ? "عكس قيد" : "Reverse"}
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

          {journalPagination.totalPages > 1 && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
                marginTop: "14px",
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontSize: "0.85rem", color: "#64748b" }}>
                {isArabic
                  ? `صفحة ${journalPagination.page} من ${journalPagination.totalPages} — إجمالي ${journalPagination.total} قيد`
                  : `Page ${journalPagination.page} of ${journalPagination.totalPages} — ${journalPagination.total} total`}
              </span>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  className="pagination-btn"
                  disabled={journalPage <= 1}
                  onClick={() => setJournalPage((p) => Math.max(1, p - 1))}
                >
                  {isArabic ? "السابق" : "Previous"}
                </button>
                <button
                  type="button"
                  className="pagination-btn"
                  disabled={journalPage >= journalPagination.totalPages}
                  onClick={() => setJournalPage((p) => Math.min(journalPagination.totalPages, p + 1))}
                >
                  {isArabic ? "التالي" : "Next"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CHART OF ACCOUNTS */}
      {activeTab === "coa" && (
        <div className="card" style={{ padding: "16px" }}>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "14px", alignItems: "center" }}>
            <input
              type="text"
              className="form-input"
              style={{ maxWidth: "280px" }}
              placeholder={isArabic ? "ابحث برقم أو اسم الحساب..." : "Search by code or name..."}
              value={coaSearch}
              onChange={(e) => setCoaSearch(e.target.value)}
            />
            <select
              className="form-input"
              style={{ maxWidth: "180px" }}
              value={coaTypeFilter}
              onChange={(e) => setCoaTypeFilter(e.target.value)}
            >
              <option value="">{isArabic ? "كل التصنيفات" : "All Types"}</option>
              {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {isArabic ? v.ar : v.en}
                </option>
              ))}
            </select>
            <button type="button" className="primary-btn" onClick={() => setShowAddAccount(true)}>
              <AppIcon name="fa-solid fa-plus" size={15} />{" "}
              {isArabic ? "إضافة حساب" : "Add Account"}
            </button>
          </div>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "رقم الحساب" : "Code"}</th>
                  <th>{isArabic ? "اسم الحساب (عربي)" : "Account Name (AR)"}</th>
                  <th>{isArabic ? "الاسم (إنجليزي)" : "Account Name (EN)"}</th>
                  <th>{isArabic ? "التصنيف" : "Type"}</th>
                  <th>{isArabic ? "الطبيعة" : "Normal"}</th>
                  <th>{isArabic ? "قابل للترحيل" : "Postable"}</th>
                </tr>
              </thead>
              <tbody>
                {filteredAccounts.map((acc) => (
                  <tr key={acc.id} style={{ fontWeight: acc.isPostable ? 400 : 700, background: acc.isPostable ? "transparent" : "#f8fafc" }}>
                    <td style={{ paddingInlineStart: `${(acc.level - 1) * 14 + 8}px` }}>{acc.code}</td>
                    <td>{acc.nameAr}</td>
                    <td>{acc.nameEn}</td>
                    <td>{ACCOUNT_TYPE_LABELS[acc.type]?.[isArabic ? "ar" : "en"] || acc.type}</td>
                    <td>{acc.normalBalance === "DEBIT" ? (isArabic ? "مدين" : "Debit") : isArabic ? "دائن" : "Credit"}</td>
                    <td>{acc.isPostable ? "✅" : "📁"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: TRIAL BALANCE */}
      {activeTab === "trial" && trialBalance && (
        <div className="card" style={{ padding: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
              {isArabic ? "ميزان المراجعة بالأرصدة والحركة" : "Trial Balance"}
            </h2>
            <span
              style={{
                padding: "4px 12px",
                borderRadius: "999px",
                fontWeight: 700,
                background: trialBalance.totals.isBalanced ? "#dcfce7" : "#fee2e2",
                color: trialBalance.totals.isBalanced ? "#15803d" : "#b91c1c",
              }}
            >
              {trialBalance.totals.isBalanced
                ? isArabic ? "✅ متزن" : "✅ Balanced"
                : isArabic ? "❌ غير متزن" : "❌ Unbalanced"}
            </span>
          </div>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "الكود" : "Code"}</th>
                  <th>{isArabic ? "الحساب" : "Account"}</th>
                  <th>{isArabic ? "حركة مدين" : "Debit"}</th>
                  <th>{isArabic ? "حركة دائن" : "Credit"}</th>
                  <th>{isArabic ? "رصيد مدين" : "Closing Debit"}</th>
                  <th>{isArabic ? "رصيد دائن" : "Closing Credit"}</th>
                </tr>
              </thead>
              <tbody>
                {trialBalance.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: "24px", color: "#64748b" }}>
                      {isArabic ? "لا توجد حركات مرحّلة بعد" : "No posted movements yet"}
                    </td>
                  </tr>
                ) : (
                  trialBalance.rows.map((row) => (
                    <tr key={row.accountId}>
                      <td>{row.code}</td>
                      <td>{isArabic ? row.nameAr : row.nameEn || row.nameAr}</td>
                      <td>{formatLocalizedMoney(row.debit, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(row.credit, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(row.closingDebit, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(row.closingCredit, isArabic, { minDecimals: 2 })}</td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr style={{ fontWeight: 700, background: "#f1f5f9" }}>
                  <td colSpan={2}>{isArabic ? "الإجمالي" : "Totals"}</td>
                  <td>{formatLocalizedMoney(trialBalance.totals.debit, isArabic, { minDecimals: 2 })}</td>
                  <td>{formatLocalizedMoney(trialBalance.totals.credit, isArabic, { minDecimals: 2 })}</td>
                  <td>{formatLocalizedMoney(trialBalance.totals.closingDebit, isArabic, { minDecimals: 2 })}</td>
                  <td>{formatLocalizedMoney(trialBalance.totals.closingCredit, isArabic, { minDecimals: 2 })}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: FISCAL YEARS & PERIODS */}
      {activeTab === "fiscal" && tabLoading && fiscalYears.length === 0 && (
        <div className="card" style={{ padding: "16px" }}>
          <PageSkeleton variant="section" label={isArabic ? "جاري تحميل الفترات المالية..." : "Loading fiscal periods..."} />
        </div>
      )}
      {activeTab === "fiscal" && (!tabLoading || fiscalYears.length > 0) && (
        <div className="card" style={{ padding: "16px" }}>
          {fiscalYears.map((fy) => (
            <div key={fy.id} style={{ marginBottom: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                <h3 style={{ margin: 0 }}>{isArabic ? fy.nameAr : fy.nameEn} ({fy.code})</h3>
                <span style={{ fontWeight: 700 }}>{fy.status}</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "10px" }}>
                {(fy.periods || []).map((p) => {
                  const st = STATUS_BADGE[p.status] || STATUS_BADGE.OPEN;
                  return (
                    <div
                      key={p.periodNumber}
                      style={{
                        border: "1px solid #e2e8f0",
                        borderRadius: "10px",
                        padding: "10px 12px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>{isArabic ? p.nameAr : p.nameEn}</div>
                        <span style={{ fontSize: "0.75rem", color: st.color, fontWeight: 600 }}>
                          {isArabic ? st.ar : st.en}
                        </span>
                      </div>
                      {fy.status === "OPEN" && p.status !== "LOCKED" && (
                        <button
                          type="button"
                          className="pagination-btn"
                          style={{ padding: "4px 8px", fontSize: "0.75rem" }}
                          onClick={() => handleTogglePeriod(fy.id, p)}
                        >
                          {p.status === "OPEN" ? (isArabic ? "إغلاق" : "Close") : isArabic ? "فتح" : "Open"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 5: AUDIT LOG */}
      {activeTab === "audit" && (
        <div className="card" style={{ padding: "16px" }}>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "التاريخ والوقت" : "Timestamp"}</th>
                  <th>{isArabic ? "المستخدم" : "User"}</th>
                  <th>{isArabic ? "الإجراء" : "Action"}</th>
                  <th>{isArabic ? "الكيان" : "Entity"}</th>
                  <th>{isArabic ? "المرجع" : "Ref #"}</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.createdAt).toLocaleString(isArabic ? "ar-EG" : "en-US")}</td>
                    <td>{log.userName}</td>
                    <td><code>{log.action}</code></td>
                    <td>{log.entityType}</td>
                    <td>{log.entityNumber || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: NEW JOURNAL ENTRY */}
      {showNewJournal && (
        <div className="customer-modal-overlay" role="dialog" aria-modal="true">
          <div className="customer-modal-card" style={{ maxWidth: "820px", width: "95%" }}>
            <div className="customer-modal-header">
              <h2>{isArabic ? "قيد يومية جديد (قيد مزدوج)" : "New Double-Entry Journal"}</h2>
              <button type="button" className="customer-modal-close" onClick={() => setShowNewJournal(false)}>
                ×
              </button>
            </div>
            <form onSubmit={handleCreateJournal} style={{ padding: "16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px", marginBottom: "14px" }}>
                <div>
                  <label>{isArabic ? "تاريخ القيد" : "Entry Date"}</label>
                  <input
                    type="date"
                    className="form-input"
                    required
                    value={journalForm.entryDate}
                    onChange={(e) => setJournalForm((p) => ({ ...p, entryDate: e.target.value }))}
                  />
                </div>
                <div>
                  <label>{isArabic ? "العملة" : "Currency"}</label>
                  <select
                    className="form-input"
                    value={journalForm.currency}
                    onChange={(e) => setJournalForm((p) => ({ ...p, currency: e.target.value }))}
                  >
                    {(orgData?.currencies || [{ code: "EGP" }]).map((c) => (
                      <option key={c.code} value={c.code}>{c.code}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>{isArabic ? "سعر الصرف" : "Exchange Rate"}</label>
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    className="form-input"
                    value={journalForm.exchangeRate}
                    onChange={(e) => setJournalForm((p) => ({ ...p, exchangeRate: e.target.value }))}
                  />
                </div>
              </div>

              <div style={{ marginBottom: "14px" }}>
                <label>{isArabic ? "البيان العام" : "Description"}</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  placeholder={isArabic ? "مثال: إثبات مصروف إيجار شهر ديسمبر" : "e.g. Record December rent"}
                  value={journalForm.description}
                  onChange={(e) => setJournalForm((p) => ({ ...p, description: e.target.value }))}
                />
              </div>

              <div className="table-responsive" style={{ marginBottom: "12px" }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{isArabic ? "الحساب" : "Account"}</th>
                      <th>{isArabic ? "البيان" : "Line Note"}</th>
                      <th>{isArabic ? "مدين" : "Debit"}</th>
                      <th>{isArabic ? "دائن" : "Credit"}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {journalForm.lines.map((line, idx) => (
                      <tr key={idx}>
                        <td>
                          <select
                            className="form-input"
                            required
                            value={line.accountId}
                            onChange={(e) => handleLineChange(idx, "accountId", e.target.value)}
                          >
                            <option value="">{isArabic ? "اختر الحساب..." : "Select account..."}</option>
                            {postableAccounts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.code} — {isArabic ? a.nameAr : a.nameEn || a.nameAr}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <input
                            type="text"
                            className="form-input"
                            value={line.description}
                            onChange={(e) => handleLineChange(idx, "description", e.target.value)}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            className="form-input"
                            value={line.debit}
                            onChange={(e) => handleLineChange(idx, "debit", e.target.value)}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            className="form-input"
                            value={line.credit}
                            onChange={(e) => handleLineChange(idx, "credit", e.target.value)}
                          />
                        </td>
                        <td>
                          {journalForm.lines.length > 2 && (
                            <button
                              type="button"
                              className="pagination-btn"
                              onClick={() =>
                                setJournalForm((p) => ({
                                  ...p,
                                  lines: p.lines.filter((_, i) => i !== idx),
                                }))
                              }
                            >
                              ×
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "14px" }}>
                <button
                  type="button"
                  className="pagination-btn"
                  onClick={() => setJournalForm((p) => ({ ...p, lines: [...p.lines, createEmptyLine()] }))}
                >
                  + {isArabic ? "إضافة سطر" : "Add Line"}
                </button>
                <div style={{ fontWeight: 700, color: journalTotals.balanced ? "#15803d" : "#b91c1c" }}>
                  {isArabic ? "مدين" : "Debit"}: {journalTotals.debit.toFixed(2)} | {isArabic ? "دائن" : "Credit"}: {journalTotals.credit.toFixed(2)}
                  {!journalTotals.balanced && ` (${isArabic ? "الفرق" : "Diff"}: ${Math.abs(journalTotals.diff).toFixed(2)})`}
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <input
                    type="checkbox"
                    checked={journalForm.postImmediately}
                    onChange={(e) => setJournalForm((p) => ({ ...p, postImmediately: e.target.checked }))}
                  />
                  <span>{isArabic ? "ترحيل القيد فورًا" : "Post immediately"}</span>
                </label>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button type="button" className="pagination-btn" onClick={() => setShowNewJournal(false)}>
                    {isArabic ? "إلغاء" : "Cancel"}
                  </button>
                  <button type="submit" className="primary-btn" disabled={submitting}>
                    {submitting ? (isArabic ? "جاري الحفظ..." : "Saving...") : isArabic ? "حفظ القيد" : "Save Entry"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD ACCOUNT */}
      {showAddAccount && (
        <div className="customer-modal-overlay" role="dialog" aria-modal="true">
          <div className="customer-modal-card" style={{ maxWidth: "520px", width: "95%" }}>
            <div className="customer-modal-header">
              <h2>{isArabic ? "إضافة حساب جديد" : "Add Account"}</h2>
              <button type="button" className="customer-modal-close" onClick={() => setShowAddAccount(false)}>
                ×
              </button>
            </div>
            <form onSubmit={handleCreateAccount} style={{ padding: "16px", display: "grid", gap: "12px" }}>
              <div>
                <label>{isArabic ? "الحساب الأب (اختياري)" : "Parent Group Account"}</label>
                <select
                  className="form-input"
                  value={newAcc.parentId}
                  onChange={(e) => setNewAcc((p) => ({ ...p, parentId: e.target.value }))}
                >
                  <option value="">{isArabic ? "بدون حساب أب" : "None (Root)"}</option>
                  {groupAccounts.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.code} — {isArabic ? g.nameAr : g.nameEn || g.nameAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label>{isArabic ? "رقم الحساب" : "Account Code"}</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  value={newAcc.code}
                  onChange={(e) => setNewAcc((p) => ({ ...p, code: e.target.value }))}
                />
              </div>
              <div>
                <label>{isArabic ? "اسم الحساب (عربي)" : "Arabic Name"}</label>
                <input
                  type="text"
                  className="form-input"
                  required
                  value={newAcc.nameAr}
                  onChange={(e) => setNewAcc((p) => ({ ...p, nameAr: e.target.value }))}
                />
              </div>
              <div>
                <label>{isArabic ? "اسم الحساب (إنجليزي)" : "English Name"}</label>
                <input
                  type="text"
                  className="form-input"
                  value={newAcc.nameEn}
                  onChange={(e) => setNewAcc((p) => ({ ...p, nameEn: e.target.value }))}
                />
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <input
                  type="checkbox"
                  checked={newAcc.isPostable}
                  onChange={(e) => setNewAcc((p) => ({ ...p, isPostable: e.target.checked }))}
                />
                <span>{isArabic ? "حساب فرعي قابل للترحيل" : "Postable leaf account"}</span>
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                <button type="button" className="pagination-btn" onClick={() => setShowAddAccount(false)}>
                  {isArabic ? "إلغاء" : "Cancel"}
                </button>
                <button type="submit" className="primary-btn" disabled={submitting}>
                  {isArabic ? "حفظ الحساب" : "Save Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
