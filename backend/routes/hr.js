const express = require("express");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const ctrl = require("../controllers/hrController");

const router = express.Router();

router.use(authenticate);

router.get("/employees", requirePermission("hr.view"), ctrl.listEmployees);
router.post("/employees", requirePermission("hr.payroll.manage"), ctrl.createEmployee);

router.get("/payroll-settings", requirePermission("hr.view"), ctrl.getPayrollSettings);
router.put("/payroll-settings", requirePermission("hr.payroll.manage"), ctrl.updatePayrollSettings);

router.get("/payroll-runs", requirePermission("hr.view"), ctrl.listPayrollRuns);
router.post("/payroll-runs", requirePermission("hr.payroll.manage"), ctrl.runPayrollHandler);

module.exports = router;
