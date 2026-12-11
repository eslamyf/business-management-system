const Branch = require("../models/Branch");
const TreasuryAccount = require("../models/TreasuryAccount");
const Voucher = require("../models/Voucher");
const Check = require("../models/Check");
const BankReconciliation = require("../models/BankReconciliation");
const AppError = require("../errors/AppError");
const { resolveCompanyId } = require("./orgController");
const { ensureErpFoundation } = require("../seed/erpSeed");
const treasuryService = require("../services/treasuryService");

async function resolveBranchId(req, companyId) {
  const requested = req.query.branchId || req.body?.branchId || req.headers["x-branch-id"];
  if (requested) return requested;
  const main = await Branch.findOne({ companyId, isMain: true }).lean();
  if (main) return main._id;
  const foundation = await ensureErpFoundation(req.user?._id);
  return foundation.mainBranch._id;
}

// ==================== TREASURY ACCOUNTS (SAFES & BANKS) ====================

async function listTreasuryAccounts(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const accounts = await treasuryService.ensureDefaultTreasuryAccounts(companyId, branchId);
    res.json(accounts);
  } catch (error) {
    next(error);
  }
}

async function createTreasuryAccount(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const account = await TreasuryAccount.create({
      ...req.body,
      companyId,
      branchId,
    });
    res.status(201).json(account);
  } catch (error) {
    next(error);
  }
}

// ==================== VOUCHERS (PAYMENT / RECEIPT / TRANSFER) ====================

async function listVouchers(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(300, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));

    const filter = { companyId };
    if (req.query.voucherType) filter.voucherType = String(req.query.voucherType).toUpperCase();
    if (req.query.paymentMethod) filter.paymentMethod = String(req.query.paymentMethod).toUpperCase();
    if (req.query.status) filter.status = String(req.query.status).toUpperCase();
    if (req.query.branchId) filter.branchId = req.query.branchId;
    if (req.query.fromDate || req.query.toDate) {
      filter.voucherDate = {};
      if (req.query.fromDate) filter.voucherDate.$gte = new Date(req.query.fromDate);
      if (req.query.toDate) filter.voucherDate.$lte = new Date(req.query.toDate);
    }
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search).trim(), "i");
      filter.$or = [
        { voucherNumber: rx },
        { beneficiaryName: rx },
        { description: rx },
        { checkNumber: rx },
        { bankReference: rx },
      ];
    }

    const [items, total, stats] = await Promise.all([
      Voucher.find(filter)
        .populate("treasuryAccountId", "code nameAr nameEn type bankName iban")
        .sort({ voucherDate: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Voucher.countDocuments(filter),
      treasuryService.getVoucherStats({
        companyId,
        voucherType: filter.voucherType || null,
        fromDate: req.query.fromDate || null,
        toDate: req.query.toDate || null,
      }),
    ]);

    res.json({
      items,
      stats,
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

async function getVoucherById(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const voucher = await Voucher.findOne({ _id: req.params.id, companyId }).populate(
      "treasuryAccountId",
      "code nameAr nameEn type bankName iban"
    );
    if (!voucher) throw new AppError("Voucher not found", 404, "VOUCHER_NOT_FOUND");
    res.json(voucher);
  } catch (error) {
    next(error);
  }
}

async function createVoucherHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const voucher = await treasuryService.createVoucher(
      { ...req.body, companyId, branchId },
      req.user,
      { ipAddress: req.ip }
    );
    res.status(201).json(voucher);
  } catch (error) {
    next(error);
  }
}

async function postVoucherHandler(req, res, next) {
  try {
    const voucher = await treasuryService.postVoucher(req.params.id, req.user, {
      ipAddress: req.ip,
    });
    res.json(voucher);
  } catch (error) {
    next(error);
  }
}

async function reverseVoucherHandler(req, res, next) {
  try {
    const result = await treasuryService.reverseVoucher(
      req.params.id,
      { reason: req.body?.reason || "Manual voucher reversal" },
      req.user,
      { ipAddress: req.ip }
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
}

// ==================== CHECKS & COMMERCIAL PAPERS ====================

async function listChecks(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const filter = { companyId };
    if (req.query.direction) filter.direction = String(req.query.direction).toUpperCase();
    if (req.query.status) filter.status = String(req.query.status).toUpperCase();
    if (req.query.dueSoon === "true") {
      const now = new Date();
      const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      filter.dueDate = { $lte: in7Days };
      filter.status = { $in: ["UNDER_COLLECTION", "DEPOSITED", "ISSUED"] };
    }

    const checks = await Check.find(filter)
      .populate("treasuryAccountId", "code nameAr bankName")
      .sort({ dueDate: 1, createdAt: -1 });
    res.json(checks);
  } catch (error) {
    next(error);
  }
}

async function transitionCheckHandler(req, res, next) {
  try {
    const result = await treasuryService.transitionCheckStatus(
      req.params.id,
      req.body,
      req.user,
      { ipAddress: req.ip }
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
}

// ==================== BANK RECONCILIATION ====================

async function listReconciliations(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const items = await BankReconciliation.find({ companyId })
      .populate("treasuryAccountId", "code nameAr bankName")
      .sort({ statementDate: -1, createdAt: -1 });
    res.json(items);
  } catch (error) {
    next(error);
  }
}

async function createReconciliationHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const rec = await treasuryService.createBankReconciliation(
      { ...req.body, companyId, branchId },
      req.user,
      { ipAddress: req.ip }
    );
    res.status(201).json(rec);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listTreasuryAccounts,
  createTreasuryAccount,
  listVouchers,
  getVoucherById,
  createVoucherHandler,
  postVoucherHandler,
  reverseVoucherHandler,
  listChecks,
  transitionCheckHandler,
  listReconciliations,
  createReconciliationHandler,
};
