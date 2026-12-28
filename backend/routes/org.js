const express = require("express");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const ctrl = require("../controllers/orgController");

const router = express.Router();

router.use(authenticate);

router.get(
  "/bootstrap",
  requirePermission("org.companies.view", "accounting.coa.view", "sales.view", "pos.use", "inventory.view"),
  ctrl.bootstrapErp
);

router.get("/companies", requirePermission("org.companies.view"), ctrl.listCompanies);
router.post("/companies", requirePermission("org.companies.manage"), ctrl.createCompany);
router.put("/companies/:id", requirePermission("org.companies.manage"), ctrl.updateCompany);

router.get("/branches", requirePermission("org.branches.view"), ctrl.listBranches);
router.post("/branches", requirePermission("org.branches.manage"), ctrl.createBranch);

router.get("/cost-centers", requirePermission("org.companies.view"), ctrl.listCostCenters);
router.post("/cost-centers", requirePermission("org.companies.manage"), ctrl.createCostCenter);

router.get("/currencies", requirePermission("org.companies.view"), ctrl.listCurrencies);
router.patch("/currencies/:id/rate", requirePermission("org.companies.manage"), ctrl.updateCurrencyRate);

router.get("/roles", requirePermission("org.roles.view"), ctrl.listRoles);
router.post("/roles", requirePermission("org.roles.manage"), ctrl.createRole);
router.put("/roles/:id", requirePermission("org.roles.manage"), ctrl.updateRole);

router.get("/users", requirePermission("org.roles.view"), ctrl.listUsers);
router.post("/users", requirePermission("org.roles.manage"), ctrl.createUser);
router.put("/users/:id", requirePermission("org.roles.manage"), ctrl.updateUser);
router.delete("/users/:id", requirePermission("org.roles.manage"), ctrl.deleteUser);

router.get("/representatives", requirePermission("org.roles.view", "pos.use", "sales.view"), ctrl.listRepresentatives);
router.post("/representatives", requirePermission("org.roles.manage", "sales.manage"), ctrl.createRepresentative);
router.put("/representatives/:id", requirePermission("org.roles.manage", "sales.manage"), ctrl.updateRepresentative);
router.delete("/representatives/:id", requirePermission("org.roles.manage", "sales.manage"), ctrl.deleteRepresentative);

router.get("/audit-logs", requirePermission("org.audit.view"), ctrl.listAuditLogs);

module.exports = router;
