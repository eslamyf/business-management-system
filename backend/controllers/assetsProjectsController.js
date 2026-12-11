const Branch = require("../models/Branch");
const FixedAsset = require("../models/FixedAsset");
const Project = require("../models/Project");
const ProgressBilling = require("../models/ProgressBilling");
const { resolveCompanyId } = require("./orgController");
const { ensureErpFoundation } = require("../seed/erpSeed");
const fixedAssetService = require("../services/fixedAssetService");
const projectService = require("../services/projectService");

async function resolveBranchId(req, companyId) {
  const requested = req.query.branchId || req.body?.branchId || req.headers["x-branch-id"];
  if (requested) return requested;
  const main = await Branch.findOne({ companyId, isMain: true }).lean();
  if (main) return main._id;
  const foundation = await ensureErpFoundation(req.user?._id);
  return foundation.mainBranch._id;
}

async function listAssets(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const items = await FixedAsset.find({ companyId }).sort({ createdAt: -1 });
    res.json(items);
  } catch (error) {
    next(error);
  }
}

async function createAssetHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const asset = await fixedAssetService.createAsset({ ...req.body, companyId, branchId }, req.user);
    res.status(201).json(asset);
  } catch (error) {
    next(error);
  }
}

async function runDepreciationHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const result = await fixedAssetService.runMonthlyDepreciation(
      {
        companyId,
        branchId,
        year: Number(req.body.year || new Date().getUTCFullYear()),
        month: Number(req.body.month || new Date().getUTCMonth() + 1),
      },
      req.user,
      { ipAddress: req.ip }
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
}

async function disposeAssetHandler(req, res, next) {
  try {
    const result = await fixedAssetService.disposeAsset(req.params.id, req.body || {}, req.user, {
      ipAddress: req.ip,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
}

async function listProjects(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const [projects, billings] = await Promise.all([
      Project.find({ companyId }).sort({ createdAt: -1 }),
      ProgressBilling.find({ companyId }).populate("projectId", "code nameAr").sort({ billingDate: -1 }),
    ]);
    res.json({ projects, billings });
  } catch (error) {
    next(error);
  }
}

async function createProjectHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const project = await Project.create({
      ...req.body,
      companyId,
      branchId,
      createdBy: req.user._id,
    });
    res.status(201).json(project);
  } catch (error) {
    next(error);
  }
}

async function createBillingHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const billing = await projectService.createProgressBilling(
      { ...req.body, companyId, branchId },
      req.user,
      { ipAddress: req.ip }
    );
    res.status(201).json(billing);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listAssets,
  createAssetHandler,
  runDepreciationHandler,
  disposeAssetHandler,
  listProjects,
  createProjectHandler,
  createBillingHandler,
};
