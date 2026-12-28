const Account = require("../models/Account");
const JournalEntry = require("../models/JournalEntry");
const SalesInvoice = require("../models/SalesInvoice");
const PurchaseDocument = require("../models/PurchaseDocument");
const AppError = require("../errors/AppError");
const postingService = require("./postingService");
const { toMinorUnits, fromMinorUnits } = require("../utils/decimal");

/**
 * Section 5.7: General Ledger / Account Statement with Opening Balance,
 * Running Balance, and Debit-only / Credit-only / Exclude-Opening filters.
 */
async function getAccountStatement({
  companyId,
  accountId,
  branchId = null,
  fromDate = null,
  toDate = null,
  debitOnly = false,
  creditOnly = false,
  excludeOpening = false,
}) {
  const account = await Account.findOne({ _id: accountId, companyId }).lean();
  if (!account) throw new AppError("Account not found", 404, "ACCOUNT_NOT_FOUND");

  const baseMatch = {
    companyId,
    status: { $in: ["POSTED", "REVERSED", "LOCKED"] },
    "lines.accountId": account._id,
  };
  if (branchId) baseMatch.branchId = branchId;

  // 1. Opening Balance strictly before fromDate
  let openingUnits = 0n;
  if (fromDate && !excludeOpening) {
    const priorJournals = await JournalEntry.find({
      ...baseMatch,
      entryDate: { $lt: new Date(fromDate) },
    }).lean();

    for (const jv of priorJournals) {
      for (const line of jv.lines) {
        if (String(line.accountId) !== String(account._id)) continue;
        const d = toMinorUnits(line.debitBase ?? line.debit ?? 0, 2);
        const c = toMinorUnits(line.creditBase ?? line.credit ?? 0, 2);
        openingUnits += account.normalBalance === "DEBIT" ? d - c : c - d;
      }
    }
  }

  // 2. Period movements
  const periodMatch = { ...baseMatch };
  if (fromDate || toDate) {
    periodMatch.entryDate = {};
    if (fromDate) periodMatch.entryDate.$gte = new Date(fromDate);
    if (toDate) {
      const endDate =
        typeof toDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(toDate)
          ? new Date(`${toDate}T23:59:59.999Z`)
          : new Date(toDate);
      periodMatch.entryDate.$lte = endDate;
    }
  }

  const periodJournals = await JournalEntry.find(periodMatch)
    .sort({ entryDate: 1, createdAt: 1 })
    .lean();

  let runningUnits = openingUnits;
  let totalDebitUnits = 0n;
  let totalCreditUnits = 0n;
  const rows = [];

  for (const jv of periodJournals) {
    for (const line of jv.lines) {
      if (String(line.accountId) !== String(account._id)) continue;
      const d = toMinorUnits(line.debitBase ?? line.debit ?? 0, 2);
      const c = toMinorUnits(line.creditBase ?? line.credit ?? 0, 2);

      if (debitOnly && d === 0n) continue;
      if (creditOnly && c === 0n) continue;

      totalDebitUnits += d;
      totalCreditUnits += c;
      runningUnits += account.normalBalance === "DEBIT" ? d - c : c - d;

      rows.push({
        journalId: String(jv._id),
        entryNumber: jv.entryNumber,
        entryDate: jv.entryDate,
        entryType: jv.entryType,
        description: line.description || jv.description || "",
        debit: Number(fromMinorUnits(d, 2)),
        credit: Number(fromMinorUnits(c, 2)),
        runningBalance: Number(fromMinorUnits(runningUnits, 2)),
      });
    }
  }

  return {
    account: {
      id: String(account._id),
      code: account.code,
      nameAr: account.nameAr,
      nameEn: account.nameEn,
      type: account.type,
      normalBalance: account.normalBalance,
    },
    openingBalance: Number(fromMinorUnits(openingUnits, 2)),
    totalDebit: Number(fromMinorUnits(totalDebitUnits, 2)),
    totalCredit: Number(fromMinorUnits(totalCreditUnits, 2)),
    closingBalance: Number(fromMinorUnits(runningUnits, 2)),
    rows,
  };
}

/**
 * EAS Income Statement (قائمة الدخل).
 */
async function getIncomeStatement({ companyId, branchId = null, fromDate = null, toDate = null }) {
  const tb = await postingService.getTrialBalance({ companyId, branchId, fromDate, toDate });

  const revenues = [];
  const cogs = [];
  const operatingExpenses = [];

  let revenueUnits = 0n;
  let cogsUnits = 0n;
  let opexUnits = 0n;

  for (const row of tb.rows) {
    const netCreditUnits = toMinorUnits(row.closingCredit, 2) - toMinorUnits(row.closingDebit, 2);
    const netDebitUnits = -netCreditUnits;

    if (row.type === "REVENUE") {
      revenueUnits += netCreditUnits;
      revenues.push({
        code: row.code,
        nameAr: row.nameAr,
        nameEn: row.nameEn,
        amount: Number(fromMinorUnits(netCreditUnits, 2)),
      });
    } else if (row.type === "EXPENSE") {
      if (row.code.startsWith("51")) {
        cogsUnits += netDebitUnits;
        cogs.push({
          code: row.code,
          nameAr: row.nameAr,
          nameEn: row.nameEn,
          amount: Number(fromMinorUnits(netDebitUnits, 2)),
        });
      } else {
        opexUnits += netDebitUnits;
        operatingExpenses.push({
          code: row.code,
          nameAr: row.nameAr,
          nameEn: row.nameEn,
          amount: Number(fromMinorUnits(netDebitUnits, 2)),
        });
      }
    }
  }

  const grossProfitUnits = revenueUnits - cogsUnits;
  const netIncomeUnits = grossProfitUnits - opexUnits;

  return {
    period: { fromDate, toDate },
    revenues,
    cogs,
    operatingExpenses,
    totals: {
      totalRevenue: Number(fromMinorUnits(revenueUnits, 2)),
      totalCogs: Number(fromMinorUnits(cogsUnits, 2)),
      grossProfit: Number(fromMinorUnits(grossProfitUnits, 2)),
      totalOperatingExpenses: Number(fromMinorUnits(opexUnits, 2)),
      netIncome: Number(fromMinorUnits(netIncomeUnits, 2)),
    },
  };
}

/**
 * EAS Balance Sheet (قائمة المركز المالي): Assets === Liabilities + Equity (including current Net Income).
 */
async function getBalanceSheet({ companyId, branchId = null, asOfDate = null }) {
  const tb = await postingService.getTrialBalance({
    companyId,
    branchId,
    toDate: asOfDate || null,
  });

  const currentAssets = [];
  const nonCurrentAssets = [];
  const currentLiabilities = [];
  const nonCurrentLiabilities = [];
  const equity = [];

  let totalAssetsUnits = 0n;
  let totalLiabilitiesUnits = 0n;
  let totalEquityUnits = 0n;
  let currentNetIncomeUnits = 0n;

  for (const row of tb.rows) {
    const netDebitUnits = toMinorUnits(row.closingDebit, 2) - toMinorUnits(row.closingCredit, 2);
    const netCreditUnits = -netDebitUnits;

    if (row.type === "ASSET") {
      totalAssetsUnits += netDebitUnits;
      const item = { code: row.code, nameAr: row.nameAr, nameEn: row.nameEn, amount: Number(fromMinorUnits(netDebitUnits, 2)) };
      if (row.code.startsWith("12")) nonCurrentAssets.push(item);
      else currentAssets.push(item);
    } else if (row.type === "LIABILITY") {
      totalLiabilitiesUnits += netCreditUnits;
      const item = { code: row.code, nameAr: row.nameAr, nameEn: row.nameEn, amount: Number(fromMinorUnits(netCreditUnits, 2)) };
      if (row.code.startsWith("22")) nonCurrentLiabilities.push(item);
      else currentLiabilities.push(item);
    } else if (row.type === "EQUITY") {
      totalEquityUnits += netCreditUnits;
      equity.push({ code: row.code, nameAr: row.nameAr, nameEn: row.nameEn, amount: Number(fromMinorUnits(netCreditUnits, 2)) });
    } else if (row.type === "REVENUE") {
      currentNetIncomeUnits += netCreditUnits;
    } else if (row.type === "EXPENSE") {
      currentNetIncomeUnits -= netDebitUnits;
    }
  }

  if (currentNetIncomeUnits !== 0n) {
    equity.push({
      code: "NET-INCOME",
      nameAr: "صافي ربح / (خسارة) الفترة الحالية",
      nameEn: "Current Period Net Income / (Loss)",
      amount: Number(fromMinorUnits(currentNetIncomeUnits, 2)),
    });
    totalEquityUnits += currentNetIncomeUnits;
  }

  const totalLiabilitiesAndEquityUnits = totalLiabilitiesUnits + totalEquityUnits;

  return {
    asOfDate: asOfDate || new Date().toISOString().slice(0, 10),
    assets: { current: currentAssets, nonCurrent: nonCurrentAssets },
    liabilities: { current: currentLiabilities, nonCurrent: nonCurrentLiabilities },
    equity,
    totals: {
      totalAssets: Number(fromMinorUnits(totalAssetsUnits, 2)),
      totalLiabilities: Number(fromMinorUnits(totalLiabilitiesUnits, 2)),
      totalEquity: Number(fromMinorUnits(totalEquityUnits, 2)),
      totalLiabilitiesAndEquity: Number(fromMinorUnits(totalLiabilitiesAndEquityUnits, 2)),
      isBalanced: totalAssetsUnits === totalLiabilitiesAndEquityUnits,
    },
  };
}

/**
 * Cash Flow Statement (Direct method over 1101xx Cash & Bank accounts).
 */
async function getCashFlowStatement({ companyId, branchId = null, fromDate = null, toDate = null }) {
  const baseMatch = {
    companyId,
    status: { $in: ["POSTED", "REVERSED", "LOCKED"] },
  };
  if (branchId) baseMatch.branchId = branchId;

  const periodMatch = { ...baseMatch };
  if (fromDate || toDate) {
    periodMatch.entryDate = {};
    if (fromDate) periodMatch.entryDate.$gte = new Date(fromDate);
    if (toDate) {
      const endDate =
        typeof toDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(toDate)
          ? new Date(`${toDate}T23:59:59.999Z`)
          : new Date(toDate);
      periodMatch.entryDate.$lte = endDate;
    }
  }

  const [cashAccounts, prior, journals] = await Promise.all([
    Account.find({
      companyId,
      code: { $regex: /^1101/ },
      isPostable: true,
    })
      .select("_id")
      .lean(),
    fromDate
      ? JournalEntry.find({
          ...baseMatch,
          entryDate: { $lt: new Date(fromDate) },
        })
          .select("lines.accountId lines.debitBase lines.debit lines.creditBase lines.credit")
          .lean()
      : Promise.resolve([]),
    JournalEntry.find(periodMatch)
      .select("lines.accountId lines.accountCode lines.debitBase lines.debit lines.creditBase lines.credit")
      .lean(),
  ]);

  const cashIds = new Set(cashAccounts.map((a) => String(a._id)));
  let openingCashUnits = 0n;
  for (const jv of prior) {
    for (const l of jv.lines) {
      if (!cashIds.has(String(l.accountId))) continue;
      openingCashUnits +=
        toMinorUnits(l.debitBase ?? l.debit ?? 0, 2) -
        toMinorUnits(l.creditBase ?? l.credit ?? 0, 2);
    }
  }
  let operatingUnits = 0n;
  let investingUnits = 0n;
  let financingUnits = 0n;

  for (const jv of journals) {
    let cashDelta = 0n;
    let hasInvesting = false;
    let hasFinancing = false;

    for (const l of jv.lines) {
      if (cashIds.has(String(l.accountId))) {
        cashDelta +=
          toMinorUnits(l.debitBase ?? l.debit ?? 0, 2) -
          toMinorUnits(l.creditBase ?? l.credit ?? 0, 2);
      } else {
        if (l.accountCode?.startsWith("12")) hasInvesting = true;
        if (l.accountCode?.startsWith("3") || l.accountCode?.startsWith("22")) hasFinancing = true;
      }
    }

    if (cashDelta === 0n) continue;
    if (hasFinancing) financingUnits += cashDelta;
    else if (hasInvesting) investingUnits += cashDelta;
    else operatingUnits += cashDelta;
  }

  const netChangeUnits = operatingUnits + investingUnits + financingUnits;
  const closingCashUnits = openingCashUnits + netChangeUnits;

  return {
    period: { fromDate, toDate },
    openingCash: Number(fromMinorUnits(openingCashUnits, 2)),
    operatingCashFlow: Number(fromMinorUnits(operatingUnits, 2)),
    investingCashFlow: Number(fromMinorUnits(investingUnits, 2)),
    financingCashFlow: Number(fromMinorUnits(financingUnits, 2)),
    netCashChange: Number(fromMinorUnits(netChangeUnits, 2)),
    closingCash: Number(fromMinorUnits(closingCashUnits, 2)),
  };
}

/**
 * AR / AP Aging Report (0-30, 31-60, 61-90, 90+ days).
 */
async function getAgingReport({ companyId, type = "AR", asOfDate = new Date() }) {
  const refDate = new Date(asOfDate);
  const bucketsByParty = new Map();

  const docs =
    type === "AP"
      ? await PurchaseDocument.find({
          companyId,
          documentType: "SUPPLIER_INVOICE",
          status: { $in: ["POSTED", "PARTIALLY_PAID"] },
        }).lean()
      : await SalesInvoice.find({
          companyId,
          documentType: { $in: ["TAX_INVOICE", "SERVICE_INVOICE", "DEBIT_NOTE"] },
          status: { $in: ["POSTED", "PARTIALLY_PAID"] },
        }).lean();

  for (const d of docs) {
    const dueAmountUnits =
      type === "AP"
        ? toMinorUnits(d.netPayableToSupplier ?? 0, 2)
        : toMinorUnits(d.balanceDue ?? d.grandTotal ?? 0, 2);
    if (dueAmountUnits <= 0n) continue;

    const partyName = type === "AP" ? d.supplierName : d.customerName;
    const dueDate = new Date(d.dueDate || d.invoiceDate || d.documentDate);
    const daysPast = Math.max(0, Math.floor((refDate - dueDate) / (24 * 60 * 60 * 1000)));

    if (!bucketsByParty.has(partyName)) {
      bucketsByParty.set(partyName, {
        partyName,
        d0_30: 0n,
        d31_60: 0n,
        d61_90: 0n,
        d90Plus: 0n,
        total: 0n,
      });
    }
    const b = bucketsByParty.get(partyName);
    if (daysPast <= 30) b.d0_30 += dueAmountUnits;
    else if (daysPast <= 60) b.d31_60 += dueAmountUnits;
    else if (daysPast <= 90) b.d61_90 += dueAmountUnits;
    else b.d90Plus += dueAmountUnits;
    b.total += dueAmountUnits;
  }

  const rows = [...bucketsByParty.values()].map((b) => ({
    partyName: b.partyName,
    d0_30: Number(fromMinorUnits(b.d0_30, 2)),
    d31_60: Number(fromMinorUnits(b.d31_60, 2)),
    d61_90: Number(fromMinorUnits(b.d61_90, 2)),
    d90Plus: Number(fromMinorUnits(b.d90Plus, 2)),
    total: Number(fromMinorUnits(b.total, 2)),
  }));

  const grandTotal = rows.reduce((s, r) => s + r.total, 0);
  return { type, asOfDate: refDate.toISOString().slice(0, 10), rows, grandTotal };
}

module.exports = {
  getAccountStatement,
  getIncomeStatement,
  getBalanceSheet,
  getCashFlowStatement,
  getAgingReport,
};
