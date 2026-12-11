const express = require("express");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const ctrl = require("../controllers/purchasingController");

const router = express.Router();

router.use(authenticate);

router.get("/suppliers", requirePermission("purchases.view"), ctrl.listSuppliers);
router.post("/suppliers", requirePermission("purchases.manage"), ctrl.createSupplier);

router.get("/documents", requirePermission("purchases.view"), ctrl.listPurchaseDocuments);
router.post("/documents", requirePermission("purchases.manage"), ctrl.createPurchaseDocumentHandler);

router.get("/form-41", requirePermission("accounting.reports.view"), ctrl.getForm41Handler);

router.get("/lcs", requirePermission("purchases.view"), ctrl.listLcs);
router.post("/lcs", requirePermission("purchases.manage"), ctrl.openLcHandler);
router.post("/lcs/:id/settle", requirePermission("purchases.manage"), ctrl.settleLcHandler);

module.exports = router;
