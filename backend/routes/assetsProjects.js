const express = require("express");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const ctrl = require("../controllers/assetsProjectsController");

const router = express.Router();

router.use(authenticate);

// Fixed Assets
router.get("/assets", requirePermission("assets.view"), ctrl.listAssets);
router.post("/assets", requirePermission("assets.manage"), ctrl.createAssetHandler);
router.post("/assets/depreciate", requirePermission("assets.manage"), ctrl.runDepreciationHandler);
router.post("/assets/:id/dispose", requirePermission("assets.manage"), ctrl.disposeAssetHandler);

// Projects & Progress Billing
router.get("/projects", requirePermission("projects.view"), ctrl.listProjects);
router.post("/projects", requirePermission("projects.manage"), ctrl.createProjectHandler);
router.post("/progress-billings", requirePermission("projects.manage"), ctrl.createBillingHandler);

module.exports = router;
