const Branch = require("../models/Branch");
const Supplier = require("../models/Supplier");
const PurchaseDocument = require("../models/PurchaseDocument");
const LetterOfCredit = require("../models/LetterOfCredit");
const { resolveCompanyId } = require("./orgController");
const { ensureErpFoundation } = require("../seed/erpSeed");
const purchasingService = require("../services/purchasingService");

async function resolveBranchId(req, companyId) {
  const requested = req.query.branchId || req.body?.branchId || req.headers["x-branch-id"];
  if (requested) return requested;
  const main = await Branch.findOne({ companyId, isMain: true }).lean();
  if (main) return main._id;
  const foundation = await ensureErpFoundation(req.user?._id);
  return foundation.mainBranch._id;
}

async function listSuppliers(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const items = await Supplier.find({ companyId }).sort({ createdAt: -1 });
    res.json(items);
  } catch (error) {
    next(error);
  }
}

async function createSupplier(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const item = await Supplier.create({
      ...req.body,
      companyId,
      createdBy: req.user._id,
    });
    res.status(201).json(item);
  } catch (error) {
    next(error);
  }
}

async function listPurchaseDocuments(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const filter = { companyId };
    if (req.query.documentType) filter.documentType = String(req.query.documentType).toUpperCase();
    const items = await PurchaseDocument.find(filter).sort({ documentDate: -1, createdAt: -1 }).limit(100);
    res.json(items);
  } catch (error) {
    next(error);
  }
}

async function createPurchaseDocumentHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const doc = await purchasingService.createPurchaseDocument(
      { ...req.body, companyId, branchId },
      req.user,
      { ipAddress: req.ip }
    );
    res.status(201).json(doc);
  } catch (error) {
    next(error);
  }
}

async function getForm41Handler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const report = await purchasingService.getForm41Report({
      companyId,
      fromDate: req.query.fromDate || null,
      toDate: req.query.toDate || null,
    });
    res.json(report);
  } catch (error) {
    next(error);
  }
}

async function listLcs(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const items = await LetterOfCredit.find({ companyId }).sort({ createdAt: -1 });
    res.json(items);
  } catch (error) {
    next(error);
  }
}

async function openLcHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const lc = await purchasingService.openLetterOfCredit(
      { ...req.body, companyId, branchId },
      req.user,
      { ipAddress: req.ip }
    );
    res.status(201).json(lc);
  } catch (error) {
    next(error);
  }
}

async function settleLcHandler(req, res, next) {
  try {
    const lc = await purchasingService.settleLetterOfCredit(req.params.id, req.user, {
      ipAddress: req.ip,
    });
    res.json(lc);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listSuppliers,
  createSupplier,
  listPurchaseDocuments,
  createPurchaseDocumentHandler,
  getForm41Handler,
  listLcs,
  openLcHandler,
  settleLcHandler,
};
