const { resolveCompanyId } = require("./orgController");
const reportsService = require("../services/financialReportsService");

async function accountStatement(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const data = await reportsService.getAccountStatement({
      companyId,
      accountId: req.query.accountId,
      branchId: req.query.branchId || null,
      fromDate: req.query.fromDate || null,
      toDate: req.query.toDate || null,
      debitOnly: req.query.debitOnly === "true",
      creditOnly: req.query.creditOnly === "true",
      excludeOpening: req.query.excludeOpening === "true",
    });
    res.json(data);
  } catch (error) {
    next(error);
  }
}

async function incomeStatement(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const data = await reportsService.getIncomeStatement({
      companyId,
      branchId: req.query.branchId || null,
      fromDate: req.query.fromDate || null,
      toDate: req.query.toDate || null,
    });
    res.json(data);
  } catch (error) {
    next(error);
  }
}

async function balanceSheet(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const data = await reportsService.getBalanceSheet({
      companyId,
      branchId: req.query.branchId || null,
      asOfDate: req.query.asOfDate || null,
    });
    res.json(data);
  } catch (error) {
    next(error);
  }
}

async function cashFlow(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const data = await reportsService.getCashFlowStatement({
      companyId,
      branchId: req.query.branchId || null,
      fromDate: req.query.fromDate || null,
      toDate: req.query.toDate || null,
    });
    res.json(data);
  } catch (error) {
    next(error);
  }
}

async function aging(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const data = await reportsService.getAgingReport({
      companyId,
      type: String(req.query.type || "AR").toUpperCase(),
      asOfDate: req.query.asOfDate ? new Date(req.query.asOfDate) : new Date(),
    });
    res.json(data);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  accountStatement,
  incomeStatement,
  balanceSheet,
  cashFlow,
  aging,
};
