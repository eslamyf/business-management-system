const express = require("express");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const portalCtrl = require("../controllers/customerPortalController");

const router = express.Router();

router.use(authenticate);

router.get("/overview", requirePermission("portal.view", "sales.view"), portalCtrl.getOverview);
router.post("/orders", requirePermission("portal.orders.create", "sales.manage"), portalCtrl.createOrder);
router.post("/returns", requirePermission("portal.returns.create", "returns.manage"), portalCtrl.createReturnRequest);

module.exports = router;
