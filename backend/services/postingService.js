const Account = require("../models/Account");
const Branch = require("../models/Branch");
const FiscalYear = require("../models/FiscalYear");
const DocumentSequence = require("../models/DocumentSequence");
const JournalEntry = require("../models/JournalEntry");
const PostingProfile = require("../models/PostingProfile");
const AppError = require("../errors/AppError");
const { logAudit } = require("./auditService");
const {
  toMinorUnits,
  fromMinorUnits,
  mulDecimals,
} = require("../utils/decimal");

/**
 * Resolve fiscal year and period for a given date and verify it is OPEN.
 */
async function resolveOpenFiscalPeriod(companyId, entryDate) {
  const dateObj = new Date(entryDate);
  if (Number.isNaN(dateObj.getTime())) {
    throw new AppError("Invalid entry date", 400, "INVALID_DATE");
  }

  const fiscalYear = await FiscalYear.findOne({
    companyId,
    startDate: { $lte: dateObj },
    endDate: { $gte: dateObj },
  });

  if (!fiscalYear) {
    throw new AppError(
      "No fiscal year covers this date. Please create the fiscal year first.",
      400,
      "FISCAL_YEAR_NOT_FOUND"
    );
  }

  if (fiscalYear.status !== "OPEN") {
    throw new AppError(
      `Fiscal year ${fiscalYear.code} is ${fiscalYear.status} and cannot accept entries`,
      400,
      "FISCAL_YEAR_CLOSED"
    );
  }

  const period = (fiscalYear.periods || []).find(
    (p) => dateObj >= new Date(p.startDate) && dateObj <= new Date(p.endDate)
  );

  if (!period) {
    throw new AppError(
      `No fiscal period found for date inside ${fiscalYear.code}`,
      400,
      "FISCAL_PERIOD_NOT_FOUND"
    );
  }

  if (period.status !== "OPEN") {
    throw new AppError(
      `Fiscal period ${period.nameEn} (${period.periodNumber}) is ${period.status}`,
      400,
      "FISCAL_PERIOD_CLOSED"
    );
  }

  return { fiscalYear, period };
}

/**
 * Validate and normalize journal lines against the Chart of Accounts.
 * Computes exact base-currency amounts using BigInt decimal arithmetic.
 */
async function prepareJournalLines(companyId, rawLines, exchangeRate = 1) {
  if (!Array.isArray(rawLines) || rawLines.length < 2) {
    throw new AppError("Journal entry must have at least 2 lines", 400, "INVALID_JOURNAL_LINES");
  }

  const accountIds = [
    ...new Set(rawLines.map((l) => String(l.accountId || "")).filter(Boolean)),
  ];
  const accounts = await Account.find({
    _id: { $in: accountIds },
    companyId,
  }).lean();

  const accountMap = new Map(accounts.map((a) => [String(a._id), a]));

  const rateNum = Number(exchangeRate || 1);
  if (!Number.isFinite(rateNum) || rateNum <= 0) {
    throw new AppError("Exchange rate must be greater than zero", 400, "INVALID_EXCHANGE_RATE");
  }

  const prepared = [];
  let totalDebitUnits = 0n;
  let totalCreditUnits = 0n;
  let totalDebitBaseUnits = 0n;
  let totalCreditBaseUnits = 0n;

  rawLines.forEach((line, index) => {
    const acc = accountMap.get(String(line.accountId));
    if (!acc) {
      throw new AppError(
        `Line ${index + 1}: Account not found in this company`,
        400,
        "ACCOUNT_NOT_FOUND"
      );
    }
    if (!acc.isActive) {
      throw new AppError(
        `Line ${index + 1}: Account ${acc.code} (${acc.nameAr}) is inactive`,
        400,
        "ACCOUNT_INACTIVE"
      );
    }
    if (!acc.isPostable) {
      throw new AppError(
        `Line ${index + 1}: Account ${acc.code} (${acc.nameAr}) is a group account and cannot be posted to directly`,
        400,
        "ACCOUNT_NOT_POSTABLE"
      );
    }

    const debitUnits = toMinorUnits(line.debit ?? 0, 2);
    const creditUnits = toMinorUnits(line.credit ?? 0, 2);

    if (debitUnits < 0n || creditUnits < 0n) {
      throw new AppError(`Line ${index + 1}: Amounts cannot be negative`, 400, "NEGATIVE_AMOUNT");
    }
    if (debitUnits === 0n && creditUnits === 0n) {
      throw new AppError(
        `Line ${index + 1}: Either debit or credit must be greater than zero`,
        400,
        "ZERO_LINE"
      );
    }
    if (debitUnits > 0n && creditUnits > 0n) {
      throw new AppError(
        `Line ${index + 1}: A line cannot have both debit and credit`,
        400,
        "BOTH_DEBIT_AND_CREDIT"
      );
    }

    const debitStr = fromMinorUnits(debitUnits, 2);
    const creditStr = fromMinorUnits(creditUnits, 2);
    const debitBaseStr = rateNum === 1 ? debitStr : mulDecimals(debitStr, exchangeRate, 2);
    const creditBaseStr = rateNum === 1 ? creditStr : mulDecimals(creditStr, exchangeRate, 2);

    totalDebitUnits += debitUnits;
    totalCreditUnits += creditUnits;
    totalDebitBaseUnits += toMinorUnits(debitBaseStr, 2);
    totalCreditBaseUnits += toMinorUnits(creditBaseStr, 2);

    prepared.push({
      lineNo: index + 1,
      accountId: acc._id,
      accountCode: acc.code,
      accountNameAr: acc.nameAr,
      accountNameEn: acc.nameEn || "",
      partyType: line.partyType || "NONE",
      partyId: line.partyId || null,
      partyName: line.partyName || "",
      costCenterId: line.costCenterId || null,
      branchId: line.branchId || null,
      description: line.description || "",
      debit: debitStr,
      credit: creditStr,
      debitBase: debitBaseStr,
      creditBase: creditBaseStr,
    });
  });

  return {
    lines: prepared,
    totalDebitUnits,
    totalCreditUnits,
    totalDebitBaseUnits,
    totalCreditBaseUnits,
  };
}

/**
 * Create a DRAFT journal entry (may be edited before posting).
 */
async function createDraftJournal(payload, user = null, context = {}) {
  const {
    companyId,
    branchId,
    entryDate = new Date(),
    entryType = "MANUAL",
    description = "",
    currency = "EGP",
    exchangeRate = 1,
    referenceType = "",
    referenceId = "",
    referenceNumber = "",
    lines,
  } = payload;

  const branch = await Branch.findOne({ _id: branchId, companyId }).lean();
  if (!branch) {
    throw new AppError("Branch not found for this company", 400, "BRANCH_NOT_FOUND");
  }

  const { fiscalYear, period } = await resolveOpenFiscalPeriod(companyId, entryDate);
  const prepared = await prepareJournalLines(companyId, lines, exchangeRate);

  const entryNumber = await DocumentSequence.nextNumber({
    companyId,
    branchCode: branch.code,
    docType: "JV",
    fiscalYear: new Date(entryDate).getUTCFullYear(),
    prefix: "JV",
  });

  const entry = await JournalEntry.create({
    companyId,
    branchId,
    entryNumber,
    entryDate: new Date(entryDate),
    fiscalYearId: fiscalYear._id,
    periodNumber: period.periodNumber,
    entryType,
    status: "DRAFT",
    referenceType,
    referenceId,
    referenceNumber,
    description,
    currency: String(currency).toUpperCase(),
    exchangeRate,
    lines: prepared.lines,
    createdBy: user?._id || user?.id || null,
  });

  await logAudit({
    companyId,
    branchId,
    user,
    action: "JOURNAL_DRAFT_CREATED",
    entityType: "JournalEntry",
    entityId: entry._id,
    entityNumber: entry.entryNumber,
    after: entry.toJSON(),
    ipAddress: context.ipAddress || "",
  });

  return entry;
}

/**
 * Post a DRAFT journal entry after enforcing balance & open period invariants.
 */
async function postJournal(journalId, user = null, context = {}) {
  const entry = await JournalEntry.findById(journalId);
  if (!entry) {
    throw new AppError("Journal entry not found", 404, "JOURNAL_NOT_FOUND");
  }
  if (entry.status !== "DRAFT") {
    throw new AppError(
      `Only DRAFT journals can be posted (current status: ${entry.status})`,
      400,
      "INVALID_JOURNAL_STATUS"
    );
  }

  await resolveOpenFiscalPeriod(entry.companyId, entry.entryDate);

  const before = entry.toJSON();
  const prepared = await prepareJournalLines(
    entry.companyId,
    entry.lines,
    entry.exchangeRate
  );

  if (
    prepared.totalDebitUnits !== prepared.totalCreditUnits ||
    prepared.totalDebitBaseUnits !== prepared.totalCreditBaseUnits
  ) {
    const diff = fromMinorUnits(
      prepared.totalDebitBaseUnits - prepared.totalCreditBaseUnits,
      2
    );
    throw new AppError(
      `Journal entry is not balanced (difference: ${diff})`,
      400,
      "UNBALANCED_JOURNAL"
    );
  }

  entry.lines = prepared.lines;
  entry.status = "POSTED";
  entry.postedAt = new Date();
  entry.postedBy = user?._id || user?.id || null;
  entry.updatedBy = user?._id || user?.id || null;
  await entry.save();

  await logAudit({
    companyId: entry.companyId,
    branchId: entry.branchId,
    user,
    action: "JOURNAL_POSTED",
    entityType: "JournalEntry",
    entityId: entry._id,
    entityNumber: entry.entryNumber,
    before,
    after: entry.toJSON(),
    ipAddress: context.ipAddress || "",
  });

  return entry;
}

/**
 * Create and immediately post a balanced journal entry (used by automated modules & manual post).
 */
async function createAndPostJournal(payload, user = null, context = {}) {
  const {
    companyId,
    branchId,
    entryDate = new Date(),
    entryType = "MANUAL",
    description = "",
    currency = "EGP",
    exchangeRate = 1,
    referenceType = "",
    referenceId = "",
    referenceNumber = "",
    lines,
  } = payload;

  const branch = await Branch.findOne({ _id: branchId, companyId }).lean();
  if (!branch) {
    throw new AppError("Branch not found for this company", 400, "BRANCH_NOT_FOUND");
  }

  const { fiscalYear, period } = await resolveOpenFiscalPeriod(companyId, entryDate);
  const prepared = await prepareJournalLines(companyId, lines, exchangeRate);

  if (
    prepared.totalDebitUnits !== prepared.totalCreditUnits ||
    prepared.totalDebitBaseUnits !== prepared.totalCreditBaseUnits
  ) {
    const diff = fromMinorUnits(
      prepared.totalDebitBaseUnits - prepared.totalCreditBaseUnits,
      2
    );
    throw new AppError(
      `Journal entry is not balanced (difference: ${diff})`,
      400,
      "UNBALANCED_JOURNAL"
    );
  }

  const entryNumber = await DocumentSequence.nextNumber({
    companyId,
    branchCode: branch.code,
    docType: "JV",
    fiscalYear: new Date(entryDate).getUTCFullYear(),
    prefix: "JV",
  });

  const entry = await JournalEntry.create({
    companyId,
    branchId,
    entryNumber,
    entryDate: new Date(entryDate),
    fiscalYearId: fiscalYear._id,
    periodNumber: period.periodNumber,
    entryType,
    status: "POSTED",
    referenceType,
    referenceId,
    referenceNumber,
    description,
    currency: String(currency).toUpperCase(),
    exchangeRate,
    lines: prepared.lines,
    postedAt: new Date(),
    postedBy: user?._id || user?.id || null,
    createdBy: user?._id || user?.id || null,
  });

  await logAudit({
    companyId,
    branchId,
    user,
    action: "JOURNAL_POSTED",
    entityType: "JournalEntry",
    entityId: entry._id,
    entityNumber: entry.entryNumber,
    after: entry.toJSON(),
    ipAddress: context.ipAddress || "",
  });

  return entry;
}

/**
 * Reverse a POSTED journal entry instead of deleting it.
 * Swaps every line's debit and credit and links both entries.
 */
async function reverseJournal(
  journalId,
  { reason = "Reversal entry", reverseDate = new Date() } = {},
  user = null,
  context = {}
) {
  const original = await JournalEntry.findById(journalId);
  if (!original) {
    throw new AppError("Journal entry not found", 404, "JOURNAL_NOT_FOUND");
  }
  if (original.status !== "POSTED") {
    throw new AppError(
      `Only POSTED journals can be reversed (current status: ${original.status})`,
      400,
      "INVALID_JOURNAL_STATUS"
    );
  }

  const before = original.toJSON();
  const reversedLines = original.lines.map((l) => ({
    accountId: l.accountId,
    partyType: l.partyType,
    partyId: l.partyId,
    partyName: l.partyName,
    costCenterId: l.costCenterId,
    branchId: l.branchId,
    description: `عكس قيد ${original.entryNumber}: ${l.description || ""}`.trim(),
    debit: l.credit,
    credit: l.debit,
  }));

  const reversal = await createAndPostJournal(
    {
      companyId: original.companyId,
      branchId: original.branchId,
      entryDate: reverseDate,
      entryType: "REVERSAL",
      description: `قيد عكسي للقيد ${original.entryNumber} - ${reason}`,
      currency: original.currency,
      exchangeRate: original.exchangeRate,
      referenceType: "JOURNAL_REVERSAL",
      referenceId: String(original._id),
      referenceNumber: original.entryNumber,
      lines: reversedLines,
    },
    user,
    context
  );

  reversal.reversedEntryId = original._id;
  await reversal.save();

  original.status = "REVERSED";
  original.reversalEntryId = reversal._id;
  original.reversalReason = reason;
  original.updatedBy = user?._id || user?.id || null;
  await original.save();

  await logAudit({
    companyId: original.companyId,
    branchId: original.branchId,
    user,
    action: "JOURNAL_REVERSED",
    entityType: "JournalEntry",
    entityId: original._id,
    entityNumber: original.entryNumber,
    before,
    after: original.toJSON(),
    metadata: { reversalEntryId: String(reversal._id), reversalNumber: reversal.entryNumber, reason },
    ipAddress: context.ipAddress || "",
  });

  return { original, reversal };
}

/**
 * Compute Trial Balance for a company/branch/date range in exact minor units.
 */
async function getTrialBalance({ companyId, branchId = null, fromDate = null, toDate = null }) {
  const match = {
    companyId,
    status: { $in: ["POSTED", "REVERSED", "LOCKED"] },
  };
  if (branchId) {
    match.branchId = branchId;
  }
  if (fromDate || toDate) {
    match.entryDate = {};
    if (fromDate) match.entryDate.$gte = new Date(fromDate);
    if (toDate) match.entryDate.$lte = new Date(toDate);
  }

  const [accounts, aggregatedLines] = await Promise.all([
    Account.find({ companyId, isPostable: true })
      .select("code nameAr nameEn type normalBalance")
      .sort({ code: 1 })
      .lean(),
    JournalEntry.aggregate([
      { $match: match },
      { $unwind: "$lines" },
      {
        $group: {
          _id: "$lines.accountId",
          accountCode: { $first: "$lines.accountCode" },
          accountNameAr: { $first: "$lines.accountNameAr" },
          accountNameEn: { $first: "$lines.accountNameEn" },
          debitBase: {
            $sum: { $toDecimal: { $ifNull: ["$lines.debitBase", "$lines.debit"] } },
          },
          creditBase: {
            $sum: { $toDecimal: { $ifNull: ["$lines.creditBase", "$lines.credit"] } },
          },
        },
      },
    ]),
  ]);

  const totalsByAccount = new Map();
  for (const acc of accounts) {
    totalsByAccount.set(String(acc._id), {
      accountId: String(acc._id),
      code: acc.code,
      nameAr: acc.nameAr,
      nameEn: acc.nameEn,
      type: acc.type,
      normalBalance: acc.normalBalance,
      debitUnits: 0n,
      creditUnits: 0n,
    });
  }

  for (const agg of aggregatedLines) {
    const key = String(agg._id);
    let row = totalsByAccount.get(key);
    if (!row) {
      row = {
        accountId: key,
        code: agg.accountCode,
        nameAr: agg.accountNameAr,
        nameEn: agg.accountNameEn || "",
        type: "ASSET",
        normalBalance: "DEBIT",
        debitUnits: 0n,
        creditUnits: 0n,
      };
      totalsByAccount.set(key, row);
    }
    row.debitUnits += toMinorUnits(agg.debitBase?.toString?.() ?? agg.debitBase ?? 0, 2);
    row.creditUnits += toMinorUnits(agg.creditBase?.toString?.() ?? agg.creditBase ?? 0, 2);
  }

  let grandDebitUnits = 0n;
  let grandCreditUnits = 0n;
  let grandClosingDebitUnits = 0n;
  let grandClosingCreditUnits = 0n;

  const rows = [];
  for (const row of totalsByAccount.values()) {
    if (row.debitUnits === 0n && row.creditUnits === 0n) continue;
    grandDebitUnits += row.debitUnits;
    grandCreditUnits += row.creditUnits;

    const net = row.debitUnits - row.creditUnits;
    const closingDebitUnits = net > 0n ? net : 0n;
    const closingCreditUnits = net < 0n ? -net : 0n;
    grandClosingDebitUnits += closingDebitUnits;
    grandClosingCreditUnits += closingCreditUnits;

    rows.push({
      accountId: row.accountId,
      code: row.code,
      nameAr: row.nameAr,
      nameEn: row.nameEn,
      type: row.type,
      normalBalance: row.normalBalance,
      debit: Number(fromMinorUnits(row.debitUnits, 2)),
      credit: Number(fromMinorUnits(row.creditUnits, 2)),
      closingDebit: Number(fromMinorUnits(closingDebitUnits, 2)),
      closingCredit: Number(fromMinorUnits(closingCreditUnits, 2)),
    });
  }

  rows.sort((a, b) => a.code.localeCompare(b.code));

  return {
    rows,
    totals: {
      debit: Number(fromMinorUnits(grandDebitUnits, 2)),
      credit: Number(fromMinorUnits(grandCreditUnits, 2)),
      closingDebit: Number(fromMinorUnits(grandClosingDebitUnits, 2)),
      closingCredit: Number(fromMinorUnits(grandClosingCreditUnits, 2)),
      isBalanced:
        grandDebitUnits === grandCreditUnits &&
        grandClosingDebitUnits === grandClosingCreditUnits,
    },
  };
}

/**
 * Close a fiscal year: transfer Revenue & Expense net balances to Retained Earnings.
 */
async function closeFiscalYear(fiscalYearId, branchId, user = null, context = {}) {
  const fy = await FiscalYear.findById(fiscalYearId);
  if (!fy) {
    throw new AppError("Fiscal year not found", 404, "FISCAL_YEAR_NOT_FOUND");
  }
  if (fy.status !== "OPEN") {
    throw new AppError(`Fiscal year ${fy.code} is already ${fy.status}`, 400, "FISCAL_YEAR_CLOSED");
  }

  const profile = await PostingProfile.findOne({ companyId: fy.companyId }).lean();
  if (!profile || !profile.retainedEarnings) {
    throw new AppError(
      "Retained Earnings account is not configured in Posting Profile",
      400,
      "MISSING_RETAINED_EARNINGS"
    );
  }

  const tb = await getTrialBalance({
    companyId: fy.companyId,
    fromDate: fy.startDate,
    toDate: fy.endDate,
  });

  const closingLines = [];
  let netProfitUnits = 0n; // Revenue (credit) - Expense (debit)

  for (const row of tb.rows) {
    if (row.type !== "REVENUE" && row.type !== "EXPENSE") continue;
    const debitUnits = toMinorUnits(row.closingDebit, 2);
    const creditUnits = toMinorUnits(row.closingCredit, 2);

    if (creditUnits > 0n) {
      // Close credit balance by debiting it
      closingLines.push({
        accountId: row.accountId,
        description: `إقفال السنة المالية ${fy.code}`,
        debit: fromMinorUnits(creditUnits, 2),
        credit: "0.00",
      });
      netProfitUnits += creditUnits;
    } else if (debitUnits > 0n) {
      // Close debit balance by crediting it
      closingLines.push({
        accountId: row.accountId,
        description: `إقفال السنة المالية ${fy.code}`,
        debit: "0.00",
        credit: fromMinorUnits(debitUnits, 2),
      });
      netProfitUnits -= debitUnits;
    }
  }

  let closingJournal = null;
  if (closingLines.length > 0) {
    if (netProfitUnits > 0n) {
      closingLines.push({
        accountId: profile.retainedEarnings,
        description: `ترحيل صافي ربح السنة المالية ${fy.code} للأرباح المحتجزة`,
        debit: "0.00",
        credit: fromMinorUnits(netProfitUnits, 2),
      });
    } else if (netProfitUnits < 0n) {
      closingLines.push({
        accountId: profile.retainedEarnings,
        description: `ترحيل صافي خسارة السنة المالية ${fy.code} للأرباح المحتجزة`,
        debit: fromMinorUnits(-netProfitUnits, 2),
        credit: "0.00",
      });
    }

    closingJournal = await createAndPostJournal(
      {
        companyId: fy.companyId,
        branchId,
        entryDate: fy.endDate,
        entryType: "CLOSING",
        description: `قيد إقفال السنة المالية ${fy.code}`,
        referenceType: "FISCAL_YEAR_CLOSE",
        referenceId: String(fy._id),
        referenceNumber: fy.code,
        lines: closingLines,
      },
      user,
      context
    );
  }

  fy.status = "CLOSED";
  fy.closingJournalId = closingJournal ? closingJournal._id : null;
  fy.closedAt = new Date();
  fy.closedBy = user?._id || user?.id || null;
  fy.periods = fy.periods.map((p) => ({
    ...p.toObject(),
    status: p.status === "LOCKED" ? "LOCKED" : "CLOSED",
    closedAt: p.closedAt || new Date(),
  }));
  await fy.save();

  await logAudit({
    companyId: fy.companyId,
    branchId,
    user,
    action: "FISCAL_YEAR_CLOSED",
    entityType: "FiscalYear",
    entityId: fy._id,
    entityNumber: fy.code,
    after: {
      status: fy.status,
      netProfit: Number(fromMinorUnits(netProfitUnits, 2)),
      closingJournalId: closingJournal ? String(closingJournal._id) : null,
    },
    ipAddress: context.ipAddress || "",
  });

  return {
    fiscalYear: fy,
    closingJournal,
    netProfit: Number(fromMinorUnits(netProfitUnits, 2)),
  };
}

/**
 * Integrity Check utility:
 * Verifies no unbalanced posted journals, no postings to non-postable accounts,
 * and trial balance is strictly balanced.
 */
async function runIntegrityCheck(companyId) {
  const [journals, nonPostableAccounts, trialBalance] = await Promise.all([
    JournalEntry.find({ companyId, status: { $in: ["POSTED", "REVERSED", "LOCKED"] } }).lean(),
    Account.find({ companyId, isPostable: false }).select("_id code nameAr").lean(),
    getTrialBalance({ companyId }),
  ]);

  const nonPostableSet = new Set(nonPostableAccounts.map((a) => String(a._id)));
  const unbalancedEntries = [];
  const invalidAccountPostings = [];

  for (const jv of journals) {
    let dSum = 0n;
    let cSum = 0n;
    for (const line of jv.lines || []) {
      dSum += toMinorUnits(line.debitBase ?? line.debit ?? 0, 2);
      cSum += toMinorUnits(line.creditBase ?? line.credit ?? 0, 2);
      if (nonPostableSet.has(String(line.accountId))) {
        invalidAccountPostings.push({
          entryNumber: jv.entryNumber,
          accountCode: line.accountCode,
        });
      }
    }
    if (dSum !== cSum) {
      unbalancedEntries.push({
        entryNumber: jv.entryNumber,
        debit: fromMinorUnits(dSum, 2),
        credit: fromMinorUnits(cSum, 2),
      });
    }
  }

  const healthy =
    unbalancedEntries.length === 0 &&
    invalidAccountPostings.length === 0 &&
    trialBalance.totals.isBalanced;

  return {
    healthy,
    checkedJournalsCount: journals.length,
    unbalancedEntries,
    invalidAccountPostings,
    trialBalanceBalanced: trialBalance.totals.isBalanced,
    trialBalanceTotals: trialBalance.totals,
    checkedAt: new Date().toISOString(),
  };
}

module.exports = {
  resolveOpenFiscalPeriod,
  prepareJournalLines,
  createDraftJournal,
  postJournal,
  createAndPostJournal,
  reverseJournal,
  getTrialBalance,
  closeFiscalYear,
  runIntegrityCheck,
};
