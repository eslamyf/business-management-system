const Account = require("../models/Account");
const Branch = require("../models/Branch");
const TreasuryAccount = require("../models/TreasuryAccount");
const Voucher = require("../models/Voucher");
const Check = require("../models/Check");
const BankReconciliation = require("../models/BankReconciliation");
const PostingProfile = require("../models/PostingProfile");
const DocumentSequence = require("../models/DocumentSequence");
const JournalEntry = require("../models/JournalEntry");
const AppError = require("../errors/AppError");
const postingService = require("./postingService");
const { logAudit } = require("./auditService");
const { tafqeetEGP, tafqeetEGPEn } = require("../utils/tafqeet");
const {
  toMinorUnits,
  fromMinorUnits,
  mulDecimals,
  subDecimals,
} = require("../utils/decimal");

/**
 * Idempotently ensure default Egyptian treasury accounts (Main Cash, Main Bank, E-Wallet/InstaPay)
 * exist for the given company and branch.
 */
async function ensureDefaultTreasuryAccounts(companyId, branchId) {
  const existing = await TreasuryAccount.find({ companyId });
  if (existing.length > 0) return existing;

  const [cashAcc, bankAcc, walletAcc] = await Promise.all([
    Account.findOne({ companyId, code: "110101" }).lean(),
    Account.findOne({ companyId, code: "110102" }).lean(),
    Account.findOne({ companyId, code: "110103" }).lean(),
  ]);

  const toCreate = [];
  if (cashAcc) {
    toCreate.push({
      companyId,
      branchId,
      code: "CASH-MAIN",
      nameAr: "الخزينة الرئيسية (جنيه مصري)",
      nameEn: "Main Cash Safe (EGP)",
      type: "CASH",
      glAccountId: cashAcc._id,
      currency: "EGP",
      isDefault: true,
    });
  }
  if (bankAcc) {
    toCreate.push({
      companyId,
      branchId,
      code: "BANK-MAIN",
      nameAr: "البنك الأهلي المصري - الحساب الرئيسي",
      nameEn: "National Bank of Egypt - Main Account",
      type: "BANK",
      glAccountId: bankAcc._id,
      bankName: "البنك الأهلي المصري (NBE)",
      bankBranch: "القاهرة الجديدة",
      swiftCode: "NBEGEGCX",
      currency: "EGP",
      isDefault: false,
    });
  }
  if (walletAcc) {
    toCreate.push({
      companyId,
      branchId,
      code: "WALLET-INSTAPAY",
      nameAr: "محفظة إلكترونية / InstaPay",
      nameEn: "E-Wallet / InstaPay",
      type: "WALLET",
      glAccountId: walletAcc._id,
      currency: "EGP",
      isDefault: false,
    });
  }

  if (toCreate.length > 0) {
    await TreasuryAccount.insertMany(toCreate);
  }
  return TreasuryAccount.find({ companyId }).sort({ isDefault: -1, code: 1 });
}

/**
 * Prepare and validate voucher lines.
 */
async function prepareVoucherLines(companyId, rawLines, exchangeRate = 1) {
  if (!Array.isArray(rawLines) || rawLines.length === 0) {
    throw new AppError("Voucher must contain at least one line", 400, "INVALID_VOUCHER_LINES");
  }

  const accountIds = [...new Set(rawLines.map((l) => String(l.accountId || "")).filter(Boolean))];
  const accounts = await Account.find({ _id: { $in: accountIds }, companyId }).lean();
  const accountMap = new Map(accounts.map((a) => [String(a._id), a]));

  const rateNum = Number(exchangeRate || 1);
  if (!Number.isFinite(rateNum) || rateNum <= 0) {
    throw new AppError("Exchange rate must be positive", 400, "INVALID_EXCHANGE_RATE");
  }

  let totalUnits = 0n;
  let totalBaseUnits = 0n;
  const prepared = [];

  rawLines.forEach((line, idx) => {
    const acc = accountMap.get(String(line.accountId));
    if (!acc) {
      throw new AppError(`Line ${idx + 1}: Account not found`, 400, "ACCOUNT_NOT_FOUND");
    }
    if (!acc.isActive || !acc.isPostable) {
      throw new AppError(
        `Line ${idx + 1}: Account ${acc.code} must be active and postable`,
        400,
        "ACCOUNT_NOT_POSTABLE"
      );
    }

    const units = toMinorUnits(line.amount ?? 0, 2);
    if (units <= 0n) {
      throw new AppError(`Line ${idx + 1}: Amount must be greater than zero`, 400, "INVALID_AMOUNT");
    }

    const amountStr = fromMinorUnits(units, 2);
    const amountBaseStr = rateNum === 1 ? amountStr : mulDecimals(amountStr, exchangeRate, 2);

    totalUnits += units;
    totalBaseUnits += toMinorUnits(amountBaseStr, 2);

    prepared.push({
      lineNo: idx + 1,
      accountId: acc._id,
      accountCode: acc.code,
      accountNameAr: acc.nameAr,
      accountNameEn: acc.nameEn || "",
      partyType: line.partyType || "NONE",
      partyId: line.partyId || null,
      partyName: line.partyName || "",
      costCenterId: line.costCenterId || null,
      invoiceRef: line.invoiceRef || "",
      description: line.description || "",
      amount: amountStr,
      amountBase: amountBaseStr,
    });
  });

  return {
    lines: prepared,
    totalAmount: fromMinorUnits(totalUnits, 2),
    totalAmountBase: fromMinorUnits(totalBaseUnits, 2),
  };
}

/**
 * Create a Payment, Receipt, or Transfer Voucher (optionally posting it immediately).
 */
async function createVoucher(payload, user = null, context = {}) {
  const {
    companyId,
    branchId,
    voucherType,
    voucherDate = new Date(),
    paymentMethod = "CASH",
    treasuryAccountId,
    targetTreasuryAccountId = null,
    currency = "EGP",
    exchangeRate = 1,
    beneficiaryName = "",
    beneficiaryBankName = "",
    beneficiaryIban = "",
    bankReference = "",
    checkNumber = "",
    checkDueDate = null,
    checkBankName = "",
    description = "",
    lines = [],
    transferAmount = 0,
    postImmediately = true,
  } = payload;

  if (!Voucher.VOUCHER_TYPES.includes(voucherType)) {
    throw new AppError("Invalid voucher type", 400, "INVALID_VOUCHER_TYPE");
  }

  const [branch, treasuryAcc] = await Promise.all([
    Branch.findOne({ _id: branchId, companyId }).lean(),
    TreasuryAccount.findOne({ _id: treasuryAccountId, companyId }).lean(),
  ]);

  if (!branch) throw new AppError("Branch not found", 400, "BRANCH_NOT_FOUND");
  if (!treasuryAcc) {
    throw new AppError("Treasury (cash/bank) account not found", 400, "TREASURY_NOT_FOUND");
  }

  if (paymentMethod === "CHECK" && !String(checkNumber || "").trim()) {
    throw new AppError("Check number is required for CHECK vouchers", 400, "CHECK_NUMBER_REQUIRED");
  }

  let preparedLines;
  let totalAmount;
  let totalAmountBase;

  if (voucherType === "TRANSFER") {
    const targetAcc = await TreasuryAccount.findOne({
      _id: targetTreasuryAccountId,
      companyId,
    }).lean();
    if (!targetAcc) {
      throw new AppError("Target treasury account is required for transfers", 400, "TARGET_TREASURY_REQUIRED");
    }
    if (String(targetAcc._id) === String(treasuryAcc._id)) {
      throw new AppError("Source and target treasury accounts must differ", 400, "SAME_TREASURY_TRANSFER");
    }
    const targetGl = await Account.findById(targetAcc.glAccountId).lean();
    const res = await prepareVoucherLines(
      companyId,
      [
        {
          accountId: targetGl._id,
          amount: transferAmount,
          description: description || `تحويل إلى ${targetAcc.nameAr}`,
        },
      ],
      exchangeRate
    );
    preparedLines = res.lines;
    totalAmount = res.totalAmount;
    totalAmountBase = res.totalAmountBase;
  } else {
    const res = await prepareVoucherLines(companyId, lines, exchangeRate);
    preparedLines = res.lines;
    totalAmount = res.totalAmount;
    totalAmountBase = res.totalAmountBase;
  }

  const docTypeMap = { PAYMENT: "PV", RECEIPT: "RV", TRANSFER: "TV" };
  const docPrefix = docTypeMap[voucherType];
  const voucherNumber = await DocumentSequence.nextNumber({
    companyId,
    branchCode: branch.code,
    docType: docPrefix,
    fiscalYear: new Date(voucherDate).getUTCFullYear(),
    prefix: docPrefix,
  });

  const voucher = await Voucher.create({
    companyId,
    branchId,
    voucherNumber,
    voucherType,
    voucherDate: new Date(voucherDate),
    paymentMethod,
    treasuryAccountId,
    targetTreasuryAccountId,
    currency: String(currency).toUpperCase(),
    exchangeRate,
    beneficiaryName,
    beneficiaryBankName,
    beneficiaryIban,
    bankReference,
    checkNumber,
    checkDueDate: checkDueDate ? new Date(checkDueDate) : null,
    checkBankName,
    description,
    lines: preparedLines,
    totalAmount,
    totalAmountBase,
    amountInWordsAr: tafqeetEGP(totalAmountBase),
    amountInWordsEn: tafqeetEGPEn(totalAmountBase),
    status: "DRAFT",
    createdBy: user?._id || user?.id || null,
    createdByName: user?.name || "System",
  });

  if (postImmediately) {
    return postVoucher(voucher._id, user, context);
  }

  await logAudit({
    companyId,
    branchId,
    user,
    action: "VOUCHER_DRAFT_CREATED",
    entityType: "Voucher",
    entityId: voucher._id,
    entityNumber: voucher.voucherNumber,
    after: voucher.toJSON(),
    ipAddress: context.ipAddress || "",
  });

  return voucher;
}

/**
 * Post a DRAFT voucher: creates balanced double-entry journal via PostingService
 * and auto-registers Egyptian Check if paymentMethod === CHECK.
 */
async function postVoucher(voucherId, user = null, context = {}) {
  const voucher = await Voucher.findById(voucherId);
  if (!voucher) throw new AppError("Voucher not found", 404, "VOUCHER_NOT_FOUND");
  if (voucher.status !== "DRAFT") {
    throw new AppError(`Voucher is already ${voucher.status}`, 400, "INVALID_VOUCHER_STATUS");
  }

  const [treasuryAcc, profile] = await Promise.all([
    TreasuryAccount.findById(voucher.treasuryAccountId).lean(),
    PostingProfile.findOne({ companyId: voucher.companyId }).lean(),
  ]);

  if (!treasuryAcc) {
    throw new AppError("Treasury account not found", 400, "TREASURY_NOT_FOUND");
  }

  let contraGlAccountId = treasuryAcc.glAccountId;
  let createCheckDirection = null;

  if (voucher.paymentMethod === "CHECK" && voucher.voucherType === "RECEIPT") {
    if (!profile?.checksUnderCollection) {
      throw new AppError(
        "Checks Under Collection account is not configured in Posting Profile",
        400,
        "MISSING_CHECKS_ACCOUNT"
      );
    }
    contraGlAccountId = profile.checksUnderCollection;
    createCheckDirection = "INCOMING";
  } else if (voucher.paymentMethod === "CHECK" && voucher.voucherType === "PAYMENT") {
    if (!profile?.checksPayable) {
      throw new AppError(
        "Checks Payable account is not configured in Posting Profile",
        400,
        "MISSING_CHECKS_ACCOUNT"
      );
    }
    contraGlAccountId = profile.checksPayable;
    createCheckDirection = "OUTGOING";
  }

  const journalLines = [];
  if (voucher.voucherType === "PAYMENT" || voucher.voucherType === "TRANSFER") {
    // Debit each line, Credit treasury (or Checks Payable)
    for (const line of voucher.lines) {
      journalLines.push({
        accountId: line.accountId,
        partyType: line.partyType,
        partyId: line.partyId,
        partyName: line.partyName,
        costCenterId: line.costCenterId,
        description: line.description || voucher.description,
        debit: line.amount,
        credit: "0.00",
      });
    }
    journalLines.push({
      accountId: contraGlAccountId,
      description: `${voucher.voucherNumber} - ${voucher.description || treasuryAcc.nameAr}`,
      debit: "0.00",
      credit: voucher.totalAmount,
    });
  } else {
    // RECEIPT: Debit treasury (or Checks Under Collection), Credit each line
    journalLines.push({
      accountId: contraGlAccountId,
      description: `${voucher.voucherNumber} - ${voucher.description || treasuryAcc.nameAr}`,
      debit: voucher.totalAmount,
      credit: "0.00",
    });
    for (const line of voucher.lines) {
      journalLines.push({
        accountId: line.accountId,
        partyType: line.partyType,
        partyId: line.partyId,
        partyName: line.partyName,
        costCenterId: line.costCenterId,
        description: line.description || voucher.description,
        debit: "0.00",
        credit: line.amount,
      });
    }
  }

  const entryType =
    voucher.voucherType === "RECEIPT" ? "AUTO_RECEIPT_VOUCHER" : "AUTO_PAYMENT_VOUCHER";

  const journal = await postingService.createAndPostJournal(
    {
      companyId: voucher.companyId,
      branchId: voucher.branchId,
      entryDate: voucher.voucherDate,
      entryType,
      description: `${voucher.voucherNumber}: ${voucher.description || voucher.beneficiaryName || voucher.voucherType}`,
      currency: voucher.currency,
      exchangeRate: voucher.exchangeRate,
      referenceType: "VOUCHER",
      referenceId: String(voucher._id),
      referenceNumber: voucher.voucherNumber,
      lines: journalLines,
    },
    user,
    context
  );

  let checkDoc = null;
  if (createCheckDirection) {
    const initialStatus =
      createCheckDirection === "INCOMING" ? "UNDER_COLLECTION" : "ISSUED";
    const firstLine = voucher.lines[0] || {};
    checkDoc = await Check.create({
      companyId: voucher.companyId,
      branchId: voucher.branchId,
      direction: createCheckDirection,
      checkNumber: voucher.checkNumber,
      bankName: voucher.checkBankName || treasuryAcc.bankName || "",
      drawerName: createCheckDirection === "INCOMING" ? voucher.beneficiaryName : "",
      beneficiaryName: createCheckDirection === "OUTGOING" ? voucher.beneficiaryName : "",
      issueDate: voucher.voucherDate,
      dueDate: voucher.checkDueDate || voucher.voucherDate,
      currency: voucher.currency,
      exchangeRate: voucher.exchangeRate,
      amount: voucher.totalAmount,
      amountBase: voucher.totalAmountBase,
      partyType: firstLine.partyType || "NONE",
      partyId: firstLine.partyId || null,
      partyName: firstLine.partyName || voucher.beneficiaryName || "",
      treasuryAccountId: voucher.treasuryAccountId,
      voucherId: voucher._id,
      status: initialStatus,
      history: [
        {
          status: initialStatus,
          date: voucher.voucherDate,
          note: `تم التسجيل من السند ${voucher.voucherNumber}`,
          journalEntryId: journal._id,
          userId: user?._id || user?.id || null,
        },
      ],
      createdBy: user?._id || user?.id || null,
    });
  }

  voucher.status = "POSTED";
  voucher.journalEntryId = journal._id;
  voucher.checkId = checkDoc ? checkDoc._id : null;
  voucher.postedAt = new Date();
  voucher.postedBy = user?._id || user?.id || null;
  await voucher.save();

  await logAudit({
    companyId: voucher.companyId,
    branchId: voucher.branchId,
    user,
    action: "VOUCHER_POSTED",
    entityType: "Voucher",
    entityId: voucher._id,
    entityNumber: voucher.voucherNumber,
    after: voucher.toJSON(),
    metadata: {
      journalEntryId: String(journal._id),
      journalNumber: journal.entryNumber,
      checkId: checkDoc ? String(checkDoc._id) : null,
    },
    ipAddress: context.ipAddress || "",
  });

  return voucher;
}

/**
 * Reverse a POSTED voucher by reversing its linked journal entry.
 */
async function reverseVoucher(voucherId, { reason = "Voucher reversal" } = {}, user = null, context = {}) {
  const voucher = await Voucher.findById(voucherId);
  if (!voucher) throw new AppError("Voucher not found", 404, "VOUCHER_NOT_FOUND");
  if (voucher.status !== "POSTED") {
    throw new AppError("Only POSTED vouchers can be reversed", 400, "INVALID_VOUCHER_STATUS");
  }

  let reversalResult = null;
  if (voucher.journalEntryId) {
    reversalResult = await postingService.reverseJournal(
      voucher.journalEntryId,
      { reason: `عكس السند ${voucher.voucherNumber}: ${reason}` },
      user,
      context
    );
  }

  const before = voucher.toJSON();
  voucher.status = "REVERSED";
  voucher.updatedBy = user?._id || user?.id || null;
  voucher.updatedByName = user?.name || "System";
  await voucher.save();

  await logAudit({
    companyId: voucher.companyId,
    branchId: voucher.branchId,
    user,
    action: "VOUCHER_REVERSED",
    entityType: "Voucher",
    entityId: voucher._id,
    entityNumber: voucher.voucherNumber,
    before,
    after: voucher.toJSON(),
    ipAddress: context.ipAddress || "",
  });

  return { voucher, reversalJournal: reversalResult?.reversal || null };
}

/**
 * Egyptian Check Lifecycle transitions with automated double-entry journal posting.
 */
async function transitionCheckStatus(
  checkId,
  {
    nextStatus,
    treasuryAccountId = null,
    endorsedToAccountId = null,
    endorsedToName = "",
    note = "",
    actionDate = new Date(),
  },
  user = null,
  context = {}
) {
  const check = await Check.findById(checkId);
  if (!check) throw new AppError("Check not found", 404, "CHECK_NOT_FOUND");

  const allowedIncoming = {
    UNDER_COLLECTION: ["DEPOSITED", "COLLECTED", "BOUNCED", "ENDORSED"],
    DEPOSITED: ["COLLECTED", "BOUNCED"],
  };
  const allowedOutgoing = {
    ISSUED: ["CLEARED", "BOUNCED"],
  };

  const allowedMap = check.direction === "INCOMING" ? allowedIncoming : allowedOutgoing;
  const allowedNext = allowedMap[check.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new AppError(
      `Invalid check transition from ${check.status} to ${nextStatus}`,
      400,
      "INVALID_CHECK_TRANSITION"
    );
  }

  const profile = await PostingProfile.findOne({ companyId: check.companyId }).lean();
  const targetBankId = treasuryAccountId || check.treasuryAccountId;
  const bankTreasury = targetBankId ? await TreasuryAccount.findById(targetBankId).lean() : null;

  let journal = null;
  let journalLines = null;

  if (check.direction === "INCOMING") {
    if (nextStatus === "COLLECTED") {
      const bankGl = bankTreasury?.glAccountId || profile?.bankMain;
      if (!bankGl || !profile?.checksUnderCollection) {
        throw new AppError("Bank or Checks Under Collection GL account missing", 400, "MISSING_GL_ACCOUNT");
      }
      // Debit Bank / Credit Checks Under Collection
      journalLines = [
        { accountId: bankGl, debit: check.amount, credit: "0.00", description: `تحصيل شيك رقم ${check.checkNumber}` },
        { accountId: profile.checksUnderCollection, debit: "0.00", credit: check.amount, description: `تحصيل شيك رقم ${check.checkNumber}` },
      ];
    } else if (nextStatus === "BOUNCED") {
      if (!profile?.arControl || !profile?.checksUnderCollection) {
        throw new AppError("AR or Checks Under Collection GL account missing", 400, "MISSING_GL_ACCOUNT");
      }
      // Debit Customer (AR) / Credit Checks Under Collection
      journalLines = [
        { accountId: profile.arControl, partyType: check.partyType, partyId: check.partyId, partyName: check.partyName, debit: check.amount, credit: "0.00", description: `شيك مرتد رقم ${check.checkNumber}` },
        { accountId: profile.checksUnderCollection, debit: "0.00", credit: check.amount, description: `شيك مرتد رقم ${check.checkNumber}` },
      ];
    } else if (nextStatus === "ENDORSED") {
      const targetAccount = endorsedToAccountId || profile?.apControl;
      if (!targetAccount || !profile?.checksUnderCollection) {
        throw new AppError("Target account or Checks Under Collection GL account missing", 400, "MISSING_GL_ACCOUNT");
      }
      journalLines = [
        { accountId: targetAccount, debit: check.amount, credit: "0.00", description: `تظهير شيك رقم ${check.checkNumber} إلى ${endorsedToName}` },
        { accountId: profile.checksUnderCollection, debit: "0.00", credit: check.amount, description: `تظهير شيك رقم ${check.checkNumber}` },
      ];
      check.endorsedToName = endorsedToName;
    }
  } else {
    // OUTGOING
    if (nextStatus === "CLEARED") {
      const bankGl = bankTreasury?.glAccountId || profile?.bankMain;
      if (!bankGl || !profile?.checksPayable) {
        throw new AppError("Bank or Checks Payable GL account missing", 400, "MISSING_GL_ACCOUNT");
      }
      // Debit Checks Payable / Credit Bank
      journalLines = [
        { accountId: profile.checksPayable, debit: check.amount, credit: "0.00", description: `صرف شيك صادر رقم ${check.checkNumber}` },
        { accountId: bankGl, debit: "0.00", credit: check.amount, description: `صرف شيك صادر رقم ${check.checkNumber}` },
      ];
    } else if (nextStatus === "BOUNCED") {
      if (!profile?.apControl || !profile?.checksPayable) {
        throw new AppError("AP or Checks Payable GL account missing", 400, "MISSING_GL_ACCOUNT");
      }
      // Debit Checks Payable / Credit Supplier (AP)
      journalLines = [
        { accountId: profile.checksPayable, debit: check.amount, credit: "0.00", description: `ارتداد شيك صادر رقم ${check.checkNumber}` },
        { accountId: profile.apControl, partyType: check.partyType, partyId: check.partyId, partyName: check.partyName, debit: "0.00", credit: check.amount, description: `ارتداد شيك صادر رقم ${check.checkNumber}` },
      ];
    }
  }

  if (journalLines) {
    journal = await postingService.createAndPostJournal(
      {
        companyId: check.companyId,
        branchId: check.branchId,
        entryDate: actionDate,
        entryType: "AUTO_CHECK",
        description: `حركة شيك رقم ${check.checkNumber} (${check.status} → ${nextStatus})`,
        currency: check.currency,
        exchangeRate: check.exchangeRate,
        referenceType: "CHECK",
        referenceId: String(check._id),
        referenceNumber: check.checkNumber,
        lines: journalLines,
      },
      user,
      context
    );
  }

  const prevStatus = check.status;
  check.status = nextStatus;
  if (treasuryAccountId) check.treasuryAccountId = treasuryAccountId;
  check.history.push({
    status: nextStatus,
    date: new Date(actionDate),
    note: note || `تغيير الحالة من ${prevStatus} إلى ${nextStatus}`,
    journalEntryId: journal ? journal._id : null,
    userId: user?._id || user?.id || null,
  });
  await check.save();

  await logAudit({
    companyId: check.companyId,
    branchId: check.branchId,
    user,
    action: `CHECK_${nextStatus}`,
    entityType: "Check",
    entityId: check._id,
    entityNumber: check.checkNumber,
    before: { status: prevStatus },
    after: { status: nextStatus, journalId: journal ? String(journal._id) : null },
    ipAddress: context.ipAddress || "",
  });

  return { check, journal };
}

/**
 * Voucher statistics grouped by payment method (for Section 5.4 summary cards).
 */
async function getVoucherStats({ companyId, voucherType = null, fromDate = null, toDate = null }) {
  const match = { companyId, status: "POSTED" };
  if (voucherType) match.voucherType = voucherType;
  if (fromDate || toDate) {
    match.voucherDate = {};
    if (fromDate) match.voucherDate.$gte = new Date(fromDate);
    if (toDate) match.voucherDate.$lte = new Date(toDate);
  }

  const vouchers = await Voucher.find(match).lean();
  const byMethod = {};
  for (const method of Voucher.PAYMENT_METHODS) {
    byMethod[method] = { count: 0, totalUnits: 0n };
  }

  let grandTotalUnits = 0n;
  for (const v of vouchers) {
    const units = toMinorUnits(v.totalAmountBase ?? v.totalAmount ?? 0, 2);
    if (!byMethod[v.paymentMethod]) {
      byMethod[v.paymentMethod] = { count: 0, totalUnits: 0n };
    }
    byMethod[v.paymentMethod].count += 1;
    byMethod[v.paymentMethod].totalUnits += units;
    grandTotalUnits += units;
  }

  const methods = {};
  for (const [k, val] of Object.entries(byMethod)) {
    methods[k] = {
      count: val.count,
      total: Number(fromMinorUnits(val.totalUnits, 2)),
    };
  }

  return {
    totalCount: vouchers.length,
    grandTotal: Number(fromMinorUnits(grandTotalUnits, 2)),
    byMethod: methods,
  };
}

/**
 * Bank Reconciliation: compute book balance for a bank account and auto-match statement items.
 */
async function createBankReconciliation(
  {
    companyId,
    branchId,
    treasuryAccountId,
    statementDate = new Date(),
    statementBalance = 0,
    items = [],
    notes = "",
  },
  user = null,
  context = {}
) {
  const bankAcc = await TreasuryAccount.findOne({ _id: treasuryAccountId, companyId }).lean();
  if (!bankAcc) throw new AppError("Bank treasury account not found", 404, "TREASURY_NOT_FOUND");

  const stmtDateObj = new Date(statementDate);
  const journals = await JournalEntry.find({
    companyId,
    status: { $in: ["POSTED", "REVERSED", "LOCKED"] },
    entryDate: { $lte: stmtDateObj },
    "lines.accountId": bankAcc.glAccountId,
  })
    .sort({ entryDate: 1 })
    .lean();

  let bookUnits = 0n;
  const candidateEntries = [];

  for (const jv of journals) {
    for (const line of jv.lines) {
      if (String(line.accountId) !== String(bankAcc.glAccountId)) continue;
      const d = toMinorUnits(line.debitBase ?? line.debit ?? 0, 2);
      const c = toMinorUnits(line.creditBase ?? line.credit ?? 0, 2);
      bookUnits += d - c;
      candidateEntries.push({
        journalId: jv._id,
        entryNumber: jv.entryNumber,
        debitUnits: d,
        creditUnits: c,
        used: false,
      });
    }
  }

  const matchedItems = items.map((item, idx) => {
    const itemDebitUnits = toMinorUnits(item.debit ?? 0, 2);
    const itemCreditUnits = toMinorUnits(item.credit ?? 0, 2);

    // Auto-match by exact amount (bank statement credit = company book debit, or direct amount match)
    const match = candidateEntries.find(
      (c) =>
        !c.used &&
        ((itemDebitUnits > 0n && (c.creditUnits === itemDebitUnits || c.debitUnits === itemDebitUnits)) ||
          (itemCreditUnits > 0n && (c.debitUnits === itemCreditUnits || c.creditUnits === itemCreditUnits)))
    );

    if (match) match.used = true;

    return {
      lineNo: idx + 1,
      date: item.date ? new Date(item.date) : stmtDateObj,
      description: item.description || "",
      reference: item.reference || "",
      debit: fromMinorUnits(itemDebitUnits, 2),
      credit: fromMinorUnits(itemCreditUnits, 2),
      matched: Boolean(match),
      matchedJournalId: match ? match.journalId : null,
      matchedEntryNumber: match ? match.entryNumber : "",
    };
  });

  const bookBalanceStr = fromMinorUnits(bookUnits, 2);
  const diffStr = subDecimals(statementBalance, bookBalanceStr, 2);
  const allMatched = matchedItems.length > 0 && matchedItems.every((i) => i.matched);
  const isZeroDiff = toMinorUnits(diffStr, 2) === 0n;

  const rec = await BankReconciliation.create({
    companyId,
    branchId,
    treasuryAccountId,
    statementDate: stmtDateObj,
    statementBalance,
    bookBalance: bookBalanceStr,
    difference: diffStr,
    items: matchedItems,
    status: isZeroDiff && (matchedItems.length === 0 || allMatched) ? "RECONCILED" : "DRAFT",
    reconciledAt: isZeroDiff ? new Date() : null,
    reconciledBy: isZeroDiff ? user?._id || user?.id || null : null,
    notes,
    createdBy: user?._id || user?.id || null,
  });

  await logAudit({
    companyId,
    branchId,
    user,
    action: "BANK_RECONCILIATION_CREATED",
    entityType: "BankReconciliation",
    entityId: rec._id,
    after: {
      status: rec.status,
      bookBalance: rec.bookBalance,
      statementBalance: rec.statementBalance,
      difference: rec.difference,
    },
    ipAddress: context.ipAddress || "",
  });

  return rec;
}

module.exports = {
  ensureDefaultTreasuryAccounts,
  createVoucher,
  postVoucher,
  reverseVoucher,
  transitionCheckStatus,
  getVoucherStats,
  createBankReconciliation,
};
