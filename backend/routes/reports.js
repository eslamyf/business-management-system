const express = require("express");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const ctrl = require("../controllers/reportsController");

const router = express.Router();

router.use(authenticate);
router.use(requirePermission("accounting.reports.view"));

router.get("/account-statement", ctrl.accountStatement);
router.get("/income-statement", ctrl.incomeStatement);
router.get("/balance-sheet", ctrl.balanceSheet);
router.get("/cash-flow", ctrl.cashFlow);
router.get("/aging", ctrl.aging);

module.exports = router;
