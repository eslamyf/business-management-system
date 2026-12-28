import PageSkeleton from "../components/PageSkeleton";
import AppIcon from "../components/AppIcon";
import { useCallback, useEffect, useState } from "react";
import api from "../api/axios";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { getLocalizedError } from "../utils/errorMessages";
import { formatLocalizedMoney } from "../utils/formatters";
import ExportMenu from "../components/ExportMenu";

export default function FinancialReports() {
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const toast = useToast();

  const [activeTab, setActiveTab] = useState("statement");
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState([]);

  // Account Statement (Section 5.7) filters
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [fromDate, setFromDate] = useState(`${new Date().getFullYear()}-01-01`);
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [debitOnly, setDebitOnly] = useState(false);
  const [creditOnly, setCreditOnly] = useState(false);
  const [excludeOpening, setExcludeOpening] = useState(false);

  const [statement, setStatement] = useState(null);
  const [incomeStmt, setIncomeStmt] = useState(null);
  const [balanceSheet, setBalanceSheet] = useState(null);
  const [cashFlow, setCashFlow] = useState(null);
  const [agingType, setAgingType] = useState("AR");
  const [aging, setAging] = useState(null);

  const loadStatements = useCallback(
    async (accIdOverride = null) => {
      try {
        const params = new URLSearchParams();
        if (fromDate) params.set("fromDate", fromDate);
        if (toDate) params.set("toDate", toDate);

        const reqs = [
          api.get(`/reports/income-statement?${params.toString()}`),
          api.get(`/reports/balance-sheet?asOfDate=${toDate}`),
          api.get(`/reports/cash-flow?${params.toString()}`),
          api.get(`/reports/aging?type=${agingType}&asOfDate=${toDate}`),
        ];

        const targetAcc = accIdOverride || selectedAccountId;
        if (targetAcc) {
          const stParams = new URLSearchParams(params);
          stParams.set("accountId", targetAcc);
          if (debitOnly) stParams.set("debitOnly", "true");
          if (creditOnly) stParams.set("creditOnly", "true");
          if (excludeOpening) stParams.set("excludeOpening", "true");
          reqs.push(api.get(`/reports/account-statement?${stParams.toString()}`));
        }

        const results = await Promise.all(reqs);
        setIncomeStmt(results[0].data);
        setBalanceSheet(results[1].data);
        setCashFlow(results[2].data);
        setAging(results[3].data);
        if (results[4]) setStatement(results[4].data);
      } catch (err) {
        toast.error(getLocalizedError(err, isArabic));
      }
    },
    [agingType, creditOnly, debitOnly, excludeOpening, fromDate, isArabic, selectedAccountId, toDate, toast]
  );

  useEffect(() => {
    let active = true;
    api
      .get("/accounting/accounts?postable=true")
      .then(async ({ data }) => {
        if (!active) return;
        setAccounts(data || []);
        const firstAccId = data?.[0]?.id || "";
        if (firstAccId) setSelectedAccountId(firstAccId);
        await loadStatements(firstAccId);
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
    // Load this page once; refreshes are handled explicitly by the user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exportStatementRows = (statement?.rows || []).map((r) => ({
    [isArabic ? "رقم القيد" : "Entry #"]: r.entryNumber,
    [isArabic ? "التاريخ" : "Date"]: String(r.entryDate).slice(0, 10),
    [isArabic ? "النوع" : "Type"]: r.entryType,
    [isArabic ? "البيان" : "Description"]: r.description,
    [isArabic ? "مدين" : "Debit"]: r.debit,
    [isArabic ? "دائن" : "Credit"]: r.credit,
    [isArabic ? "الرصيد التراكمي" : "Running Balance"]: r.runningBalance,
  }));

  const exportIncomeStmtRows = incomeStmt
    ? [
        ...incomeStmt.revenues.map((r) => ({
          [isArabic ? "القسم" : "Section"]: isArabic ? "الإيرادات" : "Revenues",
          [isArabic ? "الكود" : "Code"]: r.code,
          [isArabic ? "الحساب" : "Account"]: isArabic ? r.nameAr : r.nameEn || r.nameAr,
          [isArabic ? "القيمة" : "Amount"]: r.amount,
        })),
        {
          [isArabic ? "القسم" : "Section"]: isArabic ? "الإيرادات" : "Revenues",
          [isArabic ? "الكود" : "Code"]: "",
          [isArabic ? "الحساب" : "Account"]: isArabic ? "إجمالي الإيرادات" : "Total Revenue",
          [isArabic ? "القيمة" : "Amount"]: incomeStmt.totals.totalRevenue,
        },
        ...incomeStmt.cogs.map((r) => ({
          [isArabic ? "القسم" : "Section"]: isArabic ? "تكلفة البضاعة المباعة" : "COGS",
          [isArabic ? "الكود" : "Code"]: r.code,
          [isArabic ? "الحساب" : "Account"]: isArabic ? r.nameAr : r.nameEn || r.nameAr,
          [isArabic ? "القيمة" : "Amount"]: r.amount,
        })),
        {
          [isArabic ? "القسم" : "Section"]: isArabic ? "ملخص" : "Summary",
          [isArabic ? "الكود" : "Code"]: "",
          [isArabic ? "الحساب" : "Account"]: isArabic ? "مجمل الربح" : "Gross Profit",
          [isArabic ? "القيمة" : "Amount"]: incomeStmt.totals.grossProfit,
        },
        ...incomeStmt.operatingExpenses.map((r) => ({
          [isArabic ? "القسم" : "Section"]: isArabic ? "المصروفات التشغيلية" : "Operating Expenses",
          [isArabic ? "الكود" : "Code"]: r.code,
          [isArabic ? "الحساب" : "Account"]: isArabic ? r.nameAr : r.nameEn || r.nameAr,
          [isArabic ? "القيمة" : "Amount"]: r.amount,
        })),
        {
          [isArabic ? "القسم" : "Section"]: isArabic ? "صافي النتيجة" : "Net Result",
          [isArabic ? "الكود" : "Code"]: "",
          [isArabic ? "الحساب" : "Account"]: isArabic ? "صافي الربح / (الخسارة)" : "Net Income / (Loss)",
          [isArabic ? "القيمة" : "Amount"]: incomeStmt.totals.netIncome,
        },
      ]
    : [];

  const exportCashFlowRows = cashFlow
    ? [
        {
          [isArabic ? "البند" : "Line Item"]: isArabic ? "رصيد النقدية أول المدة" : "Opening Cash",
          [isArabic ? "القيمة" : "Amount"]: cashFlow.openingCash,
        },
        {
          [isArabic ? "البند" : "Line Item"]: isArabic
            ? "التدفقات النقدية من الأنشطة التشغيلية"
            : "Operating Cash Flow",
          [isArabic ? "القيمة" : "Amount"]: cashFlow.operatingCashFlow,
        },
        {
          [isArabic ? "البند" : "Line Item"]: isArabic
            ? "التدفقات النقدية من الأنشطة الاستثمارية"
            : "Investing Cash Flow",
          [isArabic ? "القيمة" : "Amount"]: cashFlow.investingCashFlow,
        },
        {
          [isArabic ? "البند" : "Line Item"]: isArabic
            ? "التدفقات النقدية من الأنشطة التمويلية"
            : "Financing Cash Flow",
          [isArabic ? "القيمة" : "Amount"]: cashFlow.financingCashFlow,
        },
        {
          [isArabic ? "البند" : "Line Item"]: isArabic ? "صافي التغير في النقدية" : "Net Cash Change",
          [isArabic ? "القيمة" : "Amount"]: cashFlow.netCashChange,
        },
        {
          [isArabic ? "البند" : "Line Item"]: isArabic ? "رصيد النقدية آخر المدة" : "Closing Cash",
          [isArabic ? "القيمة" : "Amount"]: cashFlow.closingCash,
        },
      ]
    : [];

  const exportBalanceSheetRows = balanceSheet
    ? [
        ...balanceSheet.assets.current.map((a) => ({
          [isArabic ? "القسم" : "Section"]: isArabic ? "الأصول المتداولة" : "Current Assets",
          [isArabic ? "الكود" : "Code"]: a.code,
          [isArabic ? "الحساب" : "Account"]: isArabic ? a.nameAr : a.nameEn || a.nameAr,
          [isArabic ? "الرصيد" : "Balance"]: a.amount,
        })),
        ...balanceSheet.assets.nonCurrent.map((a) => ({
          [isArabic ? "القسم" : "Section"]: isArabic ? "الأصول غير المتداولة" : "Non-Current Assets",
          [isArabic ? "الكود" : "Code"]: a.code,
          [isArabic ? "الحساب" : "Account"]: isArabic ? a.nameAr : a.nameEn || a.nameAr,
          [isArabic ? "الرصيد" : "Balance"]: a.amount,
        })),
        ...balanceSheet.liabilities.current.map((l) => ({
          [isArabic ? "القسم" : "Section"]: isArabic ? "الالتزامات المتداولة" : "Current Liabilities",
          [isArabic ? "الكود" : "Code"]: l.code,
          [isArabic ? "الحساب" : "Account"]: isArabic ? l.nameAr : l.nameEn || l.nameAr,
          [isArabic ? "الرصيد" : "Balance"]: l.amount,
        })),
        ...balanceSheet.liabilities.nonCurrent.map((l) => ({
          [isArabic ? "القسم" : "Section"]: isArabic ? "الالتزامات غير المتداولة" : "Non-Current Liabilities",
          [isArabic ? "الكود" : "Code"]: l.code,
          [isArabic ? "الحساب" : "Account"]: isArabic ? l.nameAr : l.nameEn || l.nameAr,
          [isArabic ? "الرصيد" : "Balance"]: l.amount,
        })),
        ...balanceSheet.equity.map((eq) => ({
          [isArabic ? "القسم" : "Section"]: isArabic ? "حقوق الملكية" : "Equity",
          [isArabic ? "الكود" : "Code"]: eq.code,
          [isArabic ? "الحساب" : "Account"]: isArabic ? eq.nameAr : eq.nameEn || eq.nameAr,
          [isArabic ? "الرصيد" : "Balance"]: eq.amount,
        })),
      ]
    : [];

  if (loading) {
    return (
      <PageSkeleton
        label={isArabic ? "جاري تحميل التقارير المالية..." : "Loading Financial Reports..."}
      />
    );
  }

  return (
    <div className="page-container">
      <div
        className="page-header"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
          textAlign: "start",
        }}
      >
        <div style={{ flex: "1 1 320px", minWidth: 0, textAlign: "start" }}>
          <h1 className="page-title">
            {isArabic ? "التقارير المالية الرسمية (EAS)" : "EAS Financial Statements & Reports"}
          </h1>
          <p className="page-subtitle">
            {isArabic
              ? "كشف حساب دفتر الأستاذ، قائمة الدخل، المركز المالي، التدفقات النقدية، وأعمار الديون"
              : "General Ledger, Income Statement, Balance Sheet, Cash Flow, and AR/AP Aging"}
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "0.78rem", color: "#64748b", fontWeight: 600 }}>
            <span>{isArabic ? "من تاريخ" : "From"}</span>
            <input
              type="date"
              className="form-input"
              style={{ width: "152px" }}
              aria-label={isArabic ? "من تاريخ" : "From date"}
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "0.78rem", color: "#64748b", fontWeight: 600 }}>
            <span>{isArabic ? "إلى تاريخ" : "To"}</span>
            <input
              type="date"
              className="form-input"
              style={{ width: "152px" }}
              aria-label={isArabic ? "إلى تاريخ" : "To date"}
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </label>
          <button type="button" className="primary-btn" onClick={() => loadStatements()}>
            <AppIcon name="fa-solid fa-rotate" size={15} /> {isArabic ? "تحديث" : "Refresh"}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "flex-start" }}>
        {[
          { id: "statement", ar: "كشف حساب (دفتر الأستاذ)", en: "Account Statement (GL)", icon: "fa-book-open" },
          { id: "pl", ar: "قائمة الدخل", en: "Income Statement", icon: "fa-chart-column" },
          { id: "bs", ar: "المركز المالي", en: "Balance Sheet", icon: "fa-scale-balanced" },
          { id: "cf", ar: "التدفقات النقدية", en: "Cash Flow", icon: "fa-money-bill-transfer" },
          { id: "aging", ar: "أعمار الديون (AR/AP)", en: "Aging Report", icon: "fa-hourglass-half" },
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

      {/* TAB 1: ACCOUNT STATEMENT (Section 5.7) */}
      {activeTab === "statement" && (
        <div className="card" style={{ padding: "16px" }}>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center", marginBottom: "14px" }}>
            <select
              className="form-input"
              style={{ maxWidth: "340px" }}
              aria-label={isArabic ? "اختر الحساب" : "Select account"}
              value={selectedAccountId}
              onChange={(e) => {
                setSelectedAccountId(e.target.value);
                loadStatements(e.target.value);
              }}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.code} — {isArabic ? a.nameAr : a.nameEn || a.nameAr}</option>
              ))}
            </select>
            <label style={{ display: "flex", gap: "4px", alignItems: "center" }}>
              <input type="checkbox" checked={debitOnly} onChange={(e) => setDebitOnly(e.target.checked)} />
              <span>{isArabic ? "مدين فقط" : "Debit Only"}</span>
            </label>
            <label style={{ display: "flex", gap: "4px", alignItems: "center" }}>
              <input type="checkbox" checked={creditOnly} onChange={(e) => setCreditOnly(e.target.checked)} />
              <span>{isArabic ? "دائن فقط" : "Credit Only"}</span>
            </label>
            <label style={{ display: "flex", gap: "4px", alignItems: "center" }}>
              <input type="checkbox" checked={excludeOpening} onChange={(e) => setExcludeOpening(e.target.checked)} />
              <span>{isArabic ? "بدون رصيد أول المدة" : "Exclude Opening"}</span>
            </label>
            <ExportMenu
              rows={exportStatementRows}
              fileName={`Account-Statement-${statement?.account?.code || "GL"}`}
              title={isArabic ? "كشف حساب دفتر الأستاذ" : "General Ledger Account Statement"}
            />
          </div>

          {statement && (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{isArabic ? "التاريخ" : "Date"}</th>
                    <th>{isArabic ? "رقم القيد" : "Entry #"}</th>
                    <th>{isArabic ? "نوع القيد" : "Type"}</th>
                    <th>{isArabic ? "البيان" : "Description"}</th>
                    <th>{isArabic ? "مدين" : "Debit"}</th>
                    <th>{isArabic ? "دائن" : "Credit"}</th>
                    <th>{isArabic ? "الرصيد التراكمي" : "Running Balance"}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ background: "#f8fafc", fontWeight: 700 }}>
                    <td colSpan={6}>{isArabic ? "رصيد أول المدة" : "Opening Balance"}</td>
                    <td>{formatLocalizedMoney(statement.openingBalance, isArabic, { minDecimals: 2 })}</td>
                  </tr>
                  {statement.rows.map((r, i) => (
                    <tr key={`${r.journalId}-${i}`}>
                      <td>{String(r.entryDate).slice(0, 10)}</td>
                      <td style={{ fontWeight: 600 }}>{r.entryNumber}</td>
                      <td>{r.entryType}</td>
                      <td>{r.description || "—"}</td>
                      <td>{formatLocalizedMoney(r.debit, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(r.credit, isArabic, { minDecimals: 2 })}</td>
                      <td style={{ fontWeight: 600 }}>{formatLocalizedMoney(r.runningBalance, isArabic, { minDecimals: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: "#eff6ff", fontWeight: 700 }}>
                    <td colSpan={4}>{isArabic ? "إجمالي حركة الحساب والرصيد الختامي" : "Period Totals & Closing Balance"}</td>
                    <td>{formatLocalizedMoney(statement.totalDebit, isArabic, { minDecimals: 2 })}</td>
                    <td>{formatLocalizedMoney(statement.totalCredit, isArabic, { minDecimals: 2 })}</td>
                    <td>{formatLocalizedMoney(statement.closingBalance, isArabic, { minDecimals: 2 })}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INCOME STATEMENT */}
      {activeTab === "pl" && incomeStmt && (
        <div className="card" style={{ padding: "20px", textAlign: "start" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              marginBottom: "16px",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 800, color: "#0f172a" }}>
                {isArabic ? "قائمة الدخل" : "Income Statement"}
              </h2>
              <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "#64748b" }}>
                {isArabic
                  ? `وفق معايير المحاسبة المصرية (EAS) — للفترة من ${fromDate} إلى ${toDate}`
                  : `Egyptian Accounting Standards (EAS) — ${fromDate} to ${toDate}`}
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <span
                style={{
                  padding: "6px 14px",
                  borderRadius: "999px",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  background: incomeStmt.totals.netIncome >= 0 ? "#dcfce7" : "#fee2e2",
                  color: incomeStmt.totals.netIncome >= 0 ? "#15803d" : "#b91c1c",
                }}
              >
                {incomeStmt.totals.netIncome >= 0
                  ? isArabic
                    ? "✅ صافي ربح"
                    : "✅ Net Profit"
                  : isArabic
                  ? "📉 صافي خسارة"
                  : "📉 Net Loss"}
              </span>
              <ExportMenu
                rows={exportIncomeStmtRows}
                fileName={`Income-Statement-${fromDate}-to-${toDate}`}
                title={isArabic ? "قائمة الدخل" : "Income Statement"}
              />
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
              gap: "12px",
              marginBottom: "18px",
            }}
          >
            <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "12px", padding: "14px 16px" }}>
              <div style={{ fontSize: "0.8rem", color: "#1d4ed8", fontWeight: 700 }}>
                {isArabic ? "إجمالي الإيرادات" : "Total Revenue"}
              </div>
              <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#1e3a8a", marginTop: "4px", fontVariantNumeric: "tabular-nums" }}>
                {formatLocalizedMoney(incomeStmt.totals.totalRevenue, isArabic, { minDecimals: 2 })}
              </div>
            </div>

            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px 16px" }}>
              <div style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: 600 }}>
                {isArabic ? "تكلفة البضاعة المباعة" : "Total COGS"}
              </div>
              <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#0f172a", marginTop: "4px", fontVariantNumeric: "tabular-nums" }}>
                {formatLocalizedMoney(incomeStmt.totals.totalCogs, isArabic, { minDecimals: 2 })}
              </div>
            </div>

            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px 16px" }}>
              <div style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: 600 }}>
                {isArabic ? "مجمل الربح" : "Gross Profit"}
              </div>
              <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#0f172a", marginTop: "4px", fontVariantNumeric: "tabular-nums" }}>
                {formatLocalizedMoney(incomeStmt.totals.grossProfit, isArabic, { minDecimals: 2 })}
              </div>
            </div>

            <div
              style={{
                background: incomeStmt.totals.netIncome >= 0 ? "#ecfdf5" : "#fef2f2",
                border: `1px solid ${incomeStmt.totals.netIncome >= 0 ? "#bbf7d0" : "#fecaca"}`,
                borderRadius: "12px",
                padding: "14px 16px",
              }}
            >
              <div style={{ fontSize: "0.8rem", color: incomeStmt.totals.netIncome >= 0 ? "#166534" : "#991b1b", fontWeight: 700 }}>
                {isArabic ? "صافي الربح / (الخسارة)" : "Net Income / (Loss)"}
              </div>
              <div
                style={{
                  fontSize: "1.15rem",
                  fontWeight: 800,
                  color: incomeStmt.totals.netIncome >= 0 ? "#15803d" : "#b91c1c",
                  marginTop: "4px",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {formatLocalizedMoney(incomeStmt.totals.netIncome, isArabic, { minDecimals: 2 })}
              </div>
            </div>
          </div>

          <div className="table-responsive">
            <table className="data-table" style={{ minWidth: 0, width: "100%" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "start" }}>{isArabic ? "البند / الحساب" : "Line Item / Account"}</th>
                  <th style={{ textAlign: "end" }}>{isArabic ? "القيمة" : "Amount"}</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ background: "#f8fafc", fontWeight: 700 }}>
                  <td colSpan={2} style={{ textAlign: "start", color: "#334155", fontSize: "0.82rem" }}>
                    {isArabic ? "الإيرادات" : "Revenues"}
                  </td>
                </tr>
                {incomeStmt.revenues.length === 0 ? (
                  <tr>
                    <td colSpan={2} style={{ textAlign: "start", color: "#94a3b8", fontSize: "0.85rem" }}>
                      {isArabic ? "لا توجد إيرادات مسجلة في هذه الفترة" : "No revenues recorded in this period"}
                    </td>
                  </tr>
                ) : (
                  incomeStmt.revenues.map((r) => (
                    <tr key={r.code}>
                      <td style={{ textAlign: "start" }}>{r.code} — {isArabic ? r.nameAr : r.nameEn}</td>
                      <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                        {formatLocalizedMoney(r.amount, isArabic, { minDecimals: 2 })}
                      </td>
                    </tr>
                  ))
                )}
                <tr style={{ fontWeight: 700, background: "#f8fafc" }}>
                  <td style={{ textAlign: "start" }}>{isArabic ? "إجمالي الإيرادات" : "Total Revenue"}</td>
                  <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                    {formatLocalizedMoney(incomeStmt.totals.totalRevenue, isArabic, { minDecimals: 2 })}
                  </td>
                </tr>

                <tr style={{ background: "#f8fafc", fontWeight: 700 }}>
                  <td colSpan={2} style={{ textAlign: "start", color: "#334155", fontSize: "0.82rem" }}>
                    {isArabic ? "تكلفة البضاعة المباعة (COGS)" : "Cost of Goods Sold (COGS)"}
                  </td>
                </tr>
                {incomeStmt.cogs.length === 0 ? (
                  <tr>
                    <td colSpan={2} style={{ textAlign: "start", color: "#94a3b8", fontSize: "0.85rem" }}>
                      {isArabic ? "لا توجد تكلفة مبيعات مسجلة في هذه الفترة" : "No COGS recorded in this period"}
                    </td>
                  </tr>
                ) : (
                  incomeStmt.cogs.map((r) => (
                    <tr key={r.code}>
                      <td style={{ textAlign: "start" }}>{r.code} — {isArabic ? r.nameAr : r.nameEn}</td>
                      <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                        {formatLocalizedMoney(r.amount, isArabic, { minDecimals: 2 })}
                      </td>
                    </tr>
                  ))
                )}
                <tr style={{ background: "#eff6ff", fontWeight: 700, color: "#1e3a8a" }}>
                  <td style={{ textAlign: "start" }}>{isArabic ? "مجمل الربح (Gross Profit)" : "Gross Profit"}</td>
                  <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                    {formatLocalizedMoney(incomeStmt.totals.grossProfit, isArabic, { minDecimals: 2 })}
                  </td>
                </tr>

                <tr style={{ background: "#f8fafc", fontWeight: 700 }}>
                  <td colSpan={2} style={{ textAlign: "start", color: "#334155", fontSize: "0.82rem" }}>
                    {isArabic ? "المصروفات العمومية والتشغيلية" : "Operating Expenses"}
                  </td>
                </tr>
                {incomeStmt.operatingExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={2} style={{ textAlign: "start", color: "#94a3b8", fontSize: "0.85rem" }}>
                      {isArabic ? "لا توجد مصروفات تشغيلية مسجلة في هذه الفترة" : "No operating expenses recorded in this period"}
                    </td>
                  </tr>
                ) : (
                  incomeStmt.operatingExpenses.map((r) => (
                    <tr key={r.code}>
                      <td style={{ textAlign: "start" }}>{r.code} — {isArabic ? r.nameAr : r.nameEn}</td>
                      <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                        {formatLocalizedMoney(r.amount, isArabic, { minDecimals: 2 })}
                      </td>
                    </tr>
                  ))
                )}
                <tr
                  style={{
                    background: incomeStmt.totals.netIncome >= 0 ? "#dcfce7" : "#fee2e2",
                    color: incomeStmt.totals.netIncome >= 0 ? "#14532d" : "#7f1d1d",
                    fontWeight: 800,
                    fontSize: "1.02rem",
                  }}
                >
                  <td style={{ textAlign: "start" }}>{isArabic ? "صافي الربح / (الخسارة)" : "Net Income / (Loss)"}</td>
                  <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                    {formatLocalizedMoney(incomeStmt.totals.netIncome, isArabic, { minDecimals: 2 })}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BALANCE SHEET */}
      {activeTab === "bs" && balanceSheet && (
        <div className="card" style={{ padding: "20px", textAlign: "start" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              marginBottom: "16px",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 800, color: "#0f172a" }}>
                {isArabic ? `قائمة المركز المالي حتى ${balanceSheet.asOfDate}` : `Balance Sheet as of ${balanceSheet.asOfDate}`}
              </h2>
              <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "#64748b" }}>
                {isArabic ? "وفق معايير المحاسبة المصرية (EAS)" : "Egyptian Accounting Standards (EAS)"}
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <span
                style={{
                  padding: "6px 14px",
                  borderRadius: "999px",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  background: balanceSheet.totals.isBalanced ? "#dcfce7" : "#fee2e2",
                  color: balanceSheet.totals.isBalanced ? "#15803d" : "#b91c1c",
                }}
              >
                {balanceSheet.totals.isBalanced
                  ? isArabic
                    ? "✅ الأصول = الالتزامات + حقوق الملكية"
                    : "✅ Balanced"
                  : isArabic
                  ? "❌ غير متزن"
                  : "❌ Out of Balance"}
              </span>
              <ExportMenu
                rows={exportBalanceSheetRows}
                fileName={`Balance-Sheet-${balanceSheet.asOfDate}`}
                title={isArabic ? "قائمة المركز المالي" : "Balance Sheet"}
              />
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: "12px",
              marginBottom: "18px",
            }}
          >
            <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "12px", padding: "14px 16px" }}>
              <div style={{ fontSize: "0.8rem", color: "#1d4ed8", fontWeight: 700 }}>
                {isArabic ? "إجمالي الأصول" : "Total Assets"}
              </div>
              <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#1e3a8a", marginTop: "4px", fontVariantNumeric: "tabular-nums" }}>
                {formatLocalizedMoney(balanceSheet.totals.totalAssets, isArabic, { minDecimals: 2 })}
              </div>
            </div>

            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px 16px" }}>
              <div style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: 600 }}>
                {isArabic ? "إجمالي الالتزامات" : "Total Liabilities"}
              </div>
              <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#0f172a", marginTop: "4px", fontVariantNumeric: "tabular-nums" }}>
                {formatLocalizedMoney(balanceSheet.totals.totalLiabilities, isArabic, { minDecimals: 2 })}
              </div>
            </div>

            <div style={{ background: "#ecfdf5", border: "1px solid #bbf7d0", borderRadius: "12px", padding: "14px 16px" }}>
              <div style={{ fontSize: "0.8rem", color: "#166534", fontWeight: 700 }}>
                {isArabic ? "إجمالي حقوق الملكية" : "Total Equity"}
              </div>
              <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#15803d", marginTop: "4px", fontVariantNumeric: "tabular-nums" }}>
                {formatLocalizedMoney(balanceSheet.totals.totalEquity, isArabic, { minDecimals: 2 })}
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: "16px", alignItems: "start" }}>
            <div className="table-responsive" style={{ minWidth: 0 }}>
              <table className="data-table" style={{ minWidth: 0, width: "100%" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "start" }}>{isArabic ? "الأصول" : "Assets"}</th>
                    <th style={{ textAlign: "end" }}>{isArabic ? "الرصيد" : "Balance"}</th>
                  </tr>
                </thead>
                <tbody>
                  {balanceSheet.assets.current.length > 0 && (
                    <tr style={{ background: "#f8fafc", fontWeight: 700 }}>
                      <td colSpan={2} style={{ textAlign: "start", color: "#334155", fontSize: "0.82rem" }}>
                        {isArabic ? "الأصول المتداولة" : "Current Assets"}
                      </td>
                    </tr>
                  )}
                  {balanceSheet.assets.current.map((a) => (
                    <tr key={a.code}>
                      <td style={{ textAlign: "start" }}>{a.code} — {isArabic ? a.nameAr : a.nameEn}</td>
                      <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                        {formatLocalizedMoney(a.amount, isArabic, { minDecimals: 2 })}
                      </td>
                    </tr>
                  ))}
                  {balanceSheet.assets.nonCurrent.length > 0 && (
                    <tr style={{ background: "#f8fafc", fontWeight: 700 }}>
                      <td colSpan={2} style={{ textAlign: "start", color: "#334155", fontSize: "0.82rem" }}>
                        {isArabic ? "الأصول غير المتداولة" : "Non-Current Assets"}
                      </td>
                    </tr>
                  )}
                  {balanceSheet.assets.nonCurrent.map((a) => (
                    <tr key={a.code}>
                      <td style={{ textAlign: "start" }}>{a.code} — {isArabic ? a.nameAr : a.nameEn}</td>
                      <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                        {formatLocalizedMoney(a.amount, isArabic, { minDecimals: 2 })}
                      </td>
                    </tr>
                  ))}
                  <tr style={{ fontWeight: 800, background: "#eff6ff", color: "#1e3a8a" }}>
                    <td style={{ textAlign: "start" }}>{isArabic ? "إجمالي الأصول" : "Total Assets"}</td>
                    <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                      {formatLocalizedMoney(balanceSheet.totals.totalAssets, isArabic, { minDecimals: 2 })}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="table-responsive" style={{ minWidth: 0 }}>
              <table className="data-table" style={{ minWidth: 0, width: "100%" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "start" }}>{isArabic ? "الالتزامات وحقوق الملكية" : "Liabilities & Equity"}</th>
                    <th style={{ textAlign: "end" }}>{isArabic ? "الرصيد" : "Balance"}</th>
                  </tr>
                </thead>
                <tbody>
                  {balanceSheet.liabilities.current.length > 0 && (
                    <tr style={{ background: "#f8fafc", fontWeight: 700 }}>
                      <td colSpan={2} style={{ textAlign: "start", color: "#334155", fontSize: "0.82rem" }}>
                        {isArabic ? "الالتزامات المتداولة" : "Current Liabilities"}
                      </td>
                    </tr>
                  )}
                  {balanceSheet.liabilities.current.map((l) => (
                    <tr key={l.code}>
                      <td style={{ textAlign: "start" }}>{l.code} — {isArabic ? l.nameAr : l.nameEn}</td>
                      <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                        {formatLocalizedMoney(l.amount, isArabic, { minDecimals: 2 })}
                      </td>
                    </tr>
                  ))}
                  {balanceSheet.liabilities.nonCurrent.length > 0 && (
                    <tr style={{ background: "#f8fafc", fontWeight: 700 }}>
                      <td colSpan={2} style={{ textAlign: "start", color: "#334155", fontSize: "0.82rem" }}>
                        {isArabic ? "الالتزامات غير المتداولة" : "Non-Current Liabilities"}
                      </td>
                    </tr>
                  )}
                  {balanceSheet.liabilities.nonCurrent.map((l) => (
                    <tr key={l.code}>
                      <td style={{ textAlign: "start" }}>{l.code} — {isArabic ? l.nameAr : l.nameEn}</td>
                      <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                        {formatLocalizedMoney(l.amount, isArabic, { minDecimals: 2 })}
                      </td>
                    </tr>
                  ))}
                  {balanceSheet.equity.length > 0 && (
                    <tr style={{ background: "#f8fafc", fontWeight: 700 }}>
                      <td colSpan={2} style={{ textAlign: "start", color: "#334155", fontSize: "0.82rem" }}>
                        {isArabic ? "حقوق الملكية" : "Equity"}
                      </td>
                    </tr>
                  )}
                  {balanceSheet.equity.map((l) => (
                    <tr key={l.code}>
                      <td style={{ textAlign: "start" }}>{l.code} — {isArabic ? l.nameAr : l.nameEn}</td>
                      <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                        {formatLocalizedMoney(l.amount, isArabic, { minDecimals: 2 })}
                      </td>
                    </tr>
                  ))}
                  <tr style={{ fontWeight: 800, background: "#eff6ff", color: "#1e3a8a" }}>
                    <td style={{ textAlign: "start" }}>{isArabic ? "إجمالي الالتزامات وحقوق الملكية" : "Total Liabilities & Equity"}</td>
                    <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                      {formatLocalizedMoney(balanceSheet.totals.totalLiabilitiesAndEquity, isArabic, { minDecimals: 2 })}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CASH FLOW */}
      {activeTab === "cf" && cashFlow && (
        <div className="card" style={{ padding: "20px", textAlign: "start" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              marginBottom: "16px",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 800, color: "#0f172a" }}>
                {isArabic ? "قائمة التدفقات النقدية" : "Cash Flow Statement"}
              </h2>
              <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "#64748b" }}>
                {isArabic
                  ? `الطريقة المباشرة لحسابات النقدية والبنوك خلال الفترة من ${fromDate} إلى ${toDate}`
                  : `Direct method over Cash & Bank accounts (${fromDate} to ${toDate})`}
              </p>
            </div>
            <ExportMenu
              rows={exportCashFlowRows}
              fileName={`Cash-Flow-${fromDate}-to-${toDate}`}
              title={isArabic ? "قائمة التدفقات النقدية" : "Cash Flow Statement"}
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: "12px",
              marginBottom: "18px",
            }}
          >
            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px 16px" }}>
              <div style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: 600 }}>
                {isArabic ? "رصيد النقدية أول المدة" : "Opening Cash"}
              </div>
              <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#0f172a", marginTop: "4px", fontVariantNumeric: "tabular-nums" }}>
                {formatLocalizedMoney(cashFlow.openingCash, isArabic, { minDecimals: 2 })}
              </div>
            </div>

            <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "14px 16px" }}>
              <div style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: 600 }}>
                {isArabic ? "صافي التغير في النقدية" : "Net Cash Change"}
              </div>
              <div
                style={{
                  fontSize: "1.15rem",
                  fontWeight: 800,
                  marginTop: "4px",
                  fontVariantNumeric: "tabular-nums",
                  color: cashFlow.netCashChange > 0 ? "#15803d" : cashFlow.netCashChange < 0 ? "#b91c1c" : "#0f172a",
                }}
              >
                {formatLocalizedMoney(cashFlow.netCashChange, isArabic, { minDecimals: 2 })}
              </div>
            </div>

            <div style={{ background: "#ecfdf5", border: "1px solid #bbf7d0", borderRadius: "12px", padding: "14px 16px" }}>
              <div style={{ fontSize: "0.8rem", color: "#166534", fontWeight: 700 }}>
                {isArabic ? "رصيد النقدية آخر المدة" : "Closing Cash"}
              </div>
              <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#15803d", marginTop: "4px", fontVariantNumeric: "tabular-nums" }}>
                {formatLocalizedMoney(cashFlow.closingCash, isArabic, { minDecimals: 2 })}
              </div>
            </div>
          </div>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ textAlign: "start" }}>{isArabic ? "البند / النشاط" : "Activity / Line Item"}</th>
                  <th style={{ textAlign: "end" }}>{isArabic ? "القيمة" : "Amount"}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ textAlign: "start", fontWeight: 600 }}>{isArabic ? "رصيد النقدية أول المدة" : "Opening Cash"}</td>
                  <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums" }}>
                    {formatLocalizedMoney(cashFlow.openingCash, isArabic, { minDecimals: 2 })}
                  </td>
                </tr>
                {[
                  {
                    label: isArabic ? "التدفقات النقدية من الأنشطة التشغيلية" : "Operating Cash Flow",
                    value: cashFlow.operatingCashFlow,
                  },
                  {
                    label: isArabic ? "التدفقات النقدية من الأنشطة الاستثمارية" : "Investing Cash Flow",
                    value: cashFlow.investingCashFlow,
                  },
                  {
                    label: isArabic ? "التدفقات النقدية من الأنشطة التمويلية" : "Financing Cash Flow",
                    value: cashFlow.financingCashFlow,
                  },
                ].map((row) => (
                  <tr key={row.label}>
                    <td style={{ textAlign: "start" }}>{row.label}</td>
                    <td
                      style={{
                        textAlign: "end",
                        fontWeight: 600,
                        fontVariantNumeric: "tabular-nums",
                        color: row.value > 0 ? "#15803d" : row.value < 0 ? "#b91c1c" : "#475569",
                      }}
                    >
                      {formatLocalizedMoney(row.value, isArabic, { minDecimals: 2 })}
                    </td>
                  </tr>
                ))}
                <tr style={{ fontWeight: 700, background: "#f8fafc" }}>
                  <td style={{ textAlign: "start" }}>{isArabic ? "صافي التغير في النقدية" : "Net Cash Change"}</td>
                  <td
                    style={{
                      textAlign: "end",
                      fontVariantNumeric: "tabular-nums",
                      color: cashFlow.netCashChange > 0 ? "#15803d" : cashFlow.netCashChange < 0 ? "#b91c1c" : "#0f172a",
                    }}
                  >
                    {formatLocalizedMoney(cashFlow.netCashChange, isArabic, { minDecimals: 2 })}
                  </td>
                </tr>
                <tr style={{ fontWeight: 800, background: "#dcfce7", color: "#14532d" }}>
                  <td style={{ textAlign: "start" }}>{isArabic ? "رصيد النقدية آخر المدة" : "Closing Cash"}</td>
                  <td style={{ textAlign: "end", fontVariantNumeric: "tabular-nums" }}>
                    {formatLocalizedMoney(cashFlow.closingCash, isArabic, { minDecimals: 2 })}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: AGING REPORT */}
      {activeTab === "aging" && aging && (
        <div className="card" style={{ padding: "16px" }}>
          <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
            <button type="button" className={agingType === "AR" ? "primary-btn" : "pagination-btn"} onClick={() => setAgingType("AR")}>
              {isArabic ? "أعمار ذمم العملاء (AR)" : "Customer Aging (AR)"}
            </button>
            <button type="button" className={agingType === "AP" ? "primary-btn" : "pagination-btn"} onClick={() => setAgingType("AP")}>
              {isArabic ? "أعمار ذمم الموردين (AP)" : "Supplier Aging (AP)"}
            </button>
          </div>
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{isArabic ? "الطرف" : "Party"}</th>
                  <th>0–30 {isArabic ? "يوم" : "d"}</th>
                  <th>31–60 {isArabic ? "يوم" : "d"}</th>
                  <th>61–90 {isArabic ? "يوم" : "d"}</th>
                  <th>+90 {isArabic ? "يوم" : "d"}</th>
                  <th>{isArabic ? "الإجمالي" : "Total"}</th>
                </tr>
              </thead>
              <tbody>
                {aging.rows.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: "center", padding: "20px", color: "#64748b" }}>{isArabic ? "لا توجد أرصدة مستحقة" : "No open balances"}</td></tr>
                ) : (
                  aging.rows.map((r) => (
                    <tr key={r.partyName}>
                      <td style={{ fontWeight: 600 }}>{r.partyName}</td>
                      <td>{formatLocalizedMoney(r.d0_30, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(r.d31_60, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(r.d61_90, isArabic, { minDecimals: 2 })}</td>
                      <td>{formatLocalizedMoney(r.d90Plus, isArabic, { minDecimals: 2 })}</td>
                      <td style={{ fontWeight: 700 }}>{formatLocalizedMoney(r.total, isArabic, { minDecimals: 2 })}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
