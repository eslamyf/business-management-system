const Account = require("../models/Account");
const Branch = require("../models/Branch");
const FiscalYear = require("../models/FiscalYear");
const JournalEntry = require("../models/JournalEntry");
const PostingProfile = require("../models/PostingProfile");
const AppError = require("../errors/AppError");
const { resolveCompanyId } = require("./orgController");
const { ensureErpFoundation } = require("../seed/erpSeed");
const { logAudit } = require("../services/auditService");
const postingService = require("../services/postingService");
const { tafqeetEGP, tafqeetEGPEn } = require("../utils/tafqeet");
const { serializeDecimals } = require("../utils/serverTiming");

async function resolveBranchId(req, companyId) {
  const requested = req.query.branchId || req.body?.branchId || req.headers["x-branch-id"];
  if (requested) return requested;
  const main = await Branch.findOne({ companyId, isMain: true }).lean();
  if (main) return main._id;
  const anyBranch = await Branch.findOne({ companyId }).lean();
  if (anyBranch) return anyBranch._id;
  const foundation = await ensureErpFoundation(req.user?._id);
  return foundation.mainBranch._id;
}

// ==================== CHART OF ACCOUNTS ====================

async function listAccounts(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const filter = { companyId };
    if (req.query.type) filter.type = String(req.query.type).toUpperCase();
    if (req.query.postable === "true") filter.isPostable = true;
    if (req.query.active !== "all") filter.isActive = true;
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search).trim(), "i");
      filter.$or = [{ code: rx }, { nameAr: rx }, { nameEn: rx }];
    }

    const runDb = (fn) =>
      req.serverTiming ? req.serverTiming.measure("db", fn, "MongoDB CoA") : fn();
    const rawAccounts = await runDb(() =>
      Account.find(filter)
        .select("code nameAr nameEn type normalBalance parentId parentCode level isPostable isActive currency subledgerType isSystem notes")
        .sort({ code: 1 })
        .lean()
    );
    const accounts = rawAccounts.map((a) => ({ ...a, id: String(a._id) }));
    res.json(accounts);
  } catch (error) {
    next(error);
  }
}

async function createAccount(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const {
      code,
      nameAr,
      nameEn = "",
      type,
      parentId = null,
      isPostable = true,
      currency = "EGP",
      subledgerType = "NONE",
      notes = "",
    } = req.body;

    let resolvedParent = null;
    let level = 1;
    let parentCode = null;

    if (parentId) {
      resolvedParent = await Account.findOne({ _id: parentId, companyId });
      if (!resolvedParent) {
        throw new AppError("Parent account not found", 400, "PARENT_NOT_FOUND");
      }
      if (resolvedParent.isPostable) {
        throw new AppError(
          "Cannot create a child under a postable leaf account",
          400,
          "PARENT_IS_POSTABLE"
        );
      }
      level = resolvedParent.level + 1;
      parentCode = resolvedParent.code;
    }

    const accountType = resolvedParent ? resolvedParent.type : type;
    if (!Account.ACCOUNT_TYPES.includes(accountType)) {
      throw new AppError("Invalid account type", 400, "INVALID_ACCOUNT_TYPE");
    }

    const account = await Account.create({
      companyId,
      code: String(code).trim(),
      nameAr: String(nameAr).trim(),
      nameEn: String(nameEn || "").trim(),
      type: accountType,
      normalBalance: req.body.normalBalance || Account.defaultNormalBalance(accountType),
      parentId: resolvedParent ? resolvedParent._id : null,
      parentCode,
      level,
      isPostable: Boolean(isPostable),
      currency: String(currency || "EGP").toUpperCase(),
      subledgerType,
      notes,
      isSystem: false,
      createdBy: req.user._id,
    });

    await logAudit({
      companyId,
      user: req.user,
      action: "ACCOUNT_CREATED",
      entityType: "Account",
      entityId: account._id,
      entityNumber: account.code,
      after: account.toJSON(),
      ipAddress: req.ip,
    });

    res.status(201).json(account);
  } catch (error) {
    next(error);
  }
}

async function updateAccount(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const account = await Account.findOne({ _id: req.params.id, companyId });
    if (!account) {
      throw new AppError("Account not found", 404, "ACCOUNT_NOT_FOUND");
    }

    const before = account.toJSON();
    if (req.body.nameAr !== undefined) account.nameAr = String(req.body.nameAr).trim();
    if (req.body.nameEn !== undefined) account.nameEn = String(req.body.nameEn).trim();
    if (req.body.notes !== undefined) account.notes = String(req.body.notes).trim();
    if (req.body.type && Account.ACCOUNT_TYPES.includes(req.body.type)) {
      account.type = req.body.type;
      account.normalBalance = Account.defaultNormalBalance(req.body.type);
    }
    if (req.body.currency !== undefined) {
      account.currency = String(req.body.currency || "EGP").toUpperCase();
    }
    if (req.body.isPostable !== undefined) {
      const nextPostable = Boolean(req.body.isPostable);
      if (nextPostable && !account.isPostable) {
        const hasChildren = await Account.exists({ companyId, parentId: account._id });
        if (hasChildren) {
          throw new AppError(
            "Cannot make a parent account with child accounts postable",
            400,
            "ACCOUNT_HAS_CHILDREN"
          );
        }
      }
      account.isPostable = nextPostable;
    }
    if (req.body.isActive !== undefined) {
      account.isActive = Boolean(req.body.isActive);
    }

    await account.save();

    await logAudit({
      companyId,
      user: req.user,
      action: "ACCOUNT_UPDATED",
      entityType: "Account",
      entityId: account._id,
      entityNumber: account.code,
      before,
      after: account.toJSON(),
      ipAddress: req.ip,
    });

    res.json(account);
  } catch (error) {
    next(error);
  }
}

// ==================== FISCAL YEARS & PERIODS ====================

async function listFiscalYears(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const runDb = (fn) =>
      req.serverTiming ? req.serverTiming.measure("db", fn, "MongoDB FiscalYears") : fn();
    const rawYears = await runDb(() =>
      FiscalYear.find({ companyId })
        .select("code nameAr nameEn startDate endDate status periods")
        .sort({ startDate: -1 })
        .lean()
    );
    const years = rawYears.map((y) => ({ ...y, id: String(y._id) }));
    res.json(years);
  } catch (error) {
    next(error);
  }
}

async function createFiscalYear(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const { code, nameAr, nameEn = "", startDate, endDate } = req.body;
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
      throw new AppError("Valid startDate and endDate are required", 400, "INVALID_FISCAL_DATES");
    }

    const fy = await FiscalYear.create({
      companyId,
      code: String(code).trim(),
      nameAr: String(nameAr).trim(),
      nameEn: String(nameEn || nameAr).trim(),
      startDate: start,
      endDate: end,
      status: "OPEN",
      periods: FiscalYear.buildMonthlyPeriods(start),
    });

    await logAudit({
      companyId,
      user: req.user,
      action: "FISCAL_YEAR_CREATED",
      entityType: "FiscalYear",
      entityId: fy._id,
      entityNumber: fy.code,
      after: fy.toJSON(),
      ipAddress: req.ip,
    });

    res.status(201).json(fy);
  } catch (error) {
    next(error);
  }
}

async function updateFiscalPeriodStatus(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const { id, periodNumber } = req.params;
    const { status } = req.body;
    if (!["OPEN", "CLOSED", "LOCKED"].includes(status)) {
      throw new AppError("Status must be OPEN, CLOSED, or LOCKED", 400, "INVALID_STATUS");
    }

    const fy = await FiscalYear.findOne({ _id: id, companyId });
    if (!fy) {
      throw new AppError("Fiscal year not found", 404, "FISCAL_YEAR_NOT_FOUND");
    }
    if (fy.status === "LOCKED") {
      throw new AppError("Locked fiscal year cannot be modified", 400, "FISCAL_YEAR_LOCKED");
    }

    const period = fy.periods.find((p) => p.periodNumber === Number(periodNumber));
    if (!period) {
      throw new AppError("Fiscal period not found", 404, "FISCAL_PERIOD_NOT_FOUND");
    }
    if (period.status === "LOCKED" && status !== "LOCKED") {
      throw new AppError("Locked period cannot be reopened", 400, "PERIOD_LOCKED");
    }

    const prevStatus = period.status;
    period.status = status;
    if (status !== "OPEN") {
      period.closedAt = new Date();
      period.closedBy = req.user._id;
    } else {
      period.closedAt = null;
      period.closedBy = null;
    }
    await fy.save();

    await logAudit({
      companyId,
      user: req.user,
      action: "FISCAL_PERIOD_STATUS_UPDATED",
      entityType: "FiscalYear",
      entityId: fy._id,
      entityNumber: `${fy.code}-P${periodNumber}`,
      before: { status: prevStatus },
      after: { status },
      ipAddress: req.ip,
    });

    res.json(fy);
  } catch (error) {
    next(error);
  }
}

async function closeFiscalYearHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const result = await postingService.closeFiscalYear(req.params.id, branchId, req.user, {
      ipAddress: req.ip,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
}

// ==================== POSTING PROFILE ====================

async function getPostingProfile(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const profile = await PostingProfile.findOne({ companyId });
    res.json(profile);
  } catch (error) {
    next(error);
  }
}

async function updatePostingProfile(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    let profile = await PostingProfile.findOne({ companyId });
    const before = profile ? profile.toJSON() : null;
    if (!profile) {
      profile = await PostingProfile.create({ ...req.body, companyId, updatedBy: req.user._id });
    } else {
      Object.assign(profile, req.body, { updatedBy: req.user._id });
      await profile.save();
    }

    await logAudit({
      companyId,
      user: req.user,
      action: "POSTING_PROFILE_UPDATED",
      entityType: "PostingProfile",
      entityId: profile._id,
      before,
      after: profile.toJSON(),
      ipAddress: req.ip,
    });

    res.json(profile);
  } catch (error) {
    next(error);
  }
}

// ==================== JOURNAL ENTRIES ====================

async function listJournals(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(300, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));

    const filter = { companyId };
    if (req.query.branchId) filter.branchId = req.query.branchId;
    if (req.query.status) filter.status = String(req.query.status).toUpperCase();
    if (req.query.entryType) filter.entryType = String(req.query.entryType).toUpperCase();
    if (req.query.fromDate || req.query.toDate) {
      filter.entryDate = {};
      if (req.query.fromDate) filter.entryDate.$gte = new Date(req.query.fromDate);
      if (req.query.toDate) filter.entryDate.$lte = new Date(req.query.toDate);
    }
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search).trim(), "i");
      filter.$or = [{ entryNumber: rx }, { description: rx }, { referenceNumber: rx }];
    }

    const runDb = (fn) =>
      req.serverTiming ? req.serverTiming.measure("db", fn, "MongoDB Journals") : fn();
    const [rawItems, total] = await runDb(() =>
      Promise.all([
        JournalEntry.find(filter)
          .select(
            "entryNumber entryDate entryType status description currency exchangeRate totalDebit totalCredit totalDebitBase totalCreditBase referenceType referenceNumber lines.accountCode lines.accountNameAr lines.debit lines.credit lines.debitBase lines.creditBase createdAt"
          )
          .sort({ entryDate: -1, createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        JournalEntry.countDocuments(filter),
      ])
    );
    const items = rawItems.map(serializeDecimals);

    res.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    next(error);
  }
}

async function getJournalById(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const entry = await JournalEntry.findOne({ _id: req.params.id, companyId });
    if (!entry) {
      throw new AppError("Journal entry not found", 404, "JOURNAL_NOT_FOUND");
    }
    res.json(entry);
  } catch (error) {
    next(error);
  }
}

async function createJournal(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const payload = {
      ...req.body,
      companyId,
      branchId,
    };

    const autoPost = Boolean(req.body.postImmediately);
    const entry = autoPost
      ? await postingService.createAndPostJournal(payload, req.user, { ipAddress: req.ip })
      : await postingService.createDraftJournal(payload, req.user, { ipAddress: req.ip });

    res.status(201).json(entry);
  } catch (error) {
    next(error);
  }
}

async function postJournalHandler(req, res, next) {
  try {
    const entry = await postingService.postJournal(req.params.id, req.user, {
      ipAddress: req.ip,
    });
    res.json(entry);
  } catch (error) {
    next(error);
  }
}

async function reverseJournalHandler(req, res, next) {
  try {
    const result = await postingService.reverseJournal(
      req.params.id,
      {
        reason: req.body?.reason || "Manual reversal",
        reverseDate: req.body?.reverseDate || new Date(),
      },
      req.user,
      { ipAddress: req.ip }
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
}

// ==================== TRIAL BALANCE & INTEGRITY ====================

async function getTrialBalanceHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const runDb = (fn) =>
      req.serverTiming ? req.serverTiming.measure("db", fn, "MongoDB TrialBalance") : fn();
    const result = await runDb(() =>
      postingService.getTrialBalance({
        companyId,
        branchId: req.query.branchId || null,
        fromDate: req.query.fromDate || null,
        toDate: req.query.toDate || null,
      })
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
}

async function runIntegrityCheckHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const report = await postingService.runIntegrityCheck(companyId);
    res.json(report);
  } catch (error) {
    next(error);
  }
}

function tafqeetHandler(req, res) {
  const amount = req.query.amount ?? 0;
  res.json({
    amount: Number(amount),
    ar: tafqeetEGP(amount),
    en: tafqeetEGPEn(amount),
  });
}

module.exports = {
  listAccounts,
  createAccount,
  updateAccount,
  listFiscalYears,
  createFiscalYear,
  updateFiscalPeriodStatus,
  closeFiscalYearHandler,
  getPostingProfile,
  updatePostingProfile,
  listJournals,
  getJournalById,
  createJournal,
  postJournalHandler,
  reverseJournalHandler,
  getTrialBalanceHandler,
  runIntegrityCheckHandler,
  tafqeetHandler,
};
