const Branch = require("../models/Branch");
const Employee = require("../models/Employee");
const PayrollSettings = require("../models/PayrollSettings");
const PayrollRun = require("../models/PayrollRun");
const { resolveCompanyId } = require("./orgController");
const { ensureErpFoundation } = require("../seed/erpSeed");
const payrollService = require("../services/payrollService");

async function resolveBranchId(req, companyId) {
  const requested = req.query.branchId || req.body?.branchId || req.headers["x-branch-id"];
  if (requested) return requested;
  const main = await Branch.findOne({ companyId, isMain: true }).lean();
  if (main) return main._id;
  const foundation = await ensureErpFoundation(req.user?._id);
  return foundation.mainBranch._id;
}

async function listEmployees(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const items = await Employee.find({ companyId }).sort({ employeeCode: 1 });
    res.json(items);
  } catch (error) {
    next(error);
  }
}

async function createEmployee(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const emp = await Employee.create({
      ...req.body,
      companyId,
      branchId,
      createdBy: req.user._id,
    });
    res.status(201).json(emp);
  } catch (error) {
    next(error);
  }
}

async function getPayrollSettings(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const settings = await payrollService.ensureDefaultPayrollSettings(companyId);
    res.json(settings);
  } catch (error) {
    next(error);
  }
}

async function updatePayrollSettings(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const settings = await PayrollSettings.findOneAndUpdate(
      { companyId },
      { ...req.body, companyId, updatedBy: req.user._id },
      { upsert: true, new: true, runValidators: true }
    );
    res.json(settings);
  } catch (error) {
    next(error);
  }
}

async function listPayrollRuns(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const runs = await PayrollRun.find({ companyId }).sort({ periodYear: -1, periodMonth: -1 });
    res.json(runs);
  } catch (error) {
    next(error);
  }
}

async function runPayrollHandler(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branchId = await resolveBranchId(req, companyId);
    const run = await payrollService.runMonthlyPayroll(
      {
        companyId,
        branchId,
        periodYear: Number(req.body.periodYear || new Date().getUTCFullYear()),
        periodMonth: Number(req.body.periodMonth || new Date().getUTCMonth() + 1),
        postImmediately: req.body.postImmediately !== false,
      },
      req.user,
      { ipAddress: req.ip }
    );
    res.status(201).json(run);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listEmployees,
  createEmployee,
  getPayrollSettings,
  updatePayrollSettings,
  listPayrollRuns,
  runPayrollHandler,
};
