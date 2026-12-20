const express = require("express");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const ctrl = require("../controllers/erpExtrasController");

const router = express.Router();

router.use(authenticate);

router.get(
  "/dashboard-kpis",
  requirePermission("accounting.reports.view", "sales.view", "org.companies.view"),
  ctrl.getErpDashboardKpis
);

router.get("/crm/leads", requirePermission("crm.view"), ctrl.listLeads);
router.post("/crm/leads", requirePermission("crm.manage"), ctrl.createLead);
router.patch("/crm/leads/:id", requirePermission("crm.manage"), ctrl.updateLeadStage);

router.get(
  "/document-templates",
  requirePermission("org.companies.view", "sales.view", "accounting.coa.view"),
  ctrl.listTemplates
);
router.put("/document-templates/:docType", requirePermission("org.companies.manage"), ctrl.updateTemplate);

module.exports = router;
