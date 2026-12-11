const express = require("express");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const ctrl = require("../controllers/treasuryController");

const router = express.Router();

router.use(authenticate);

// Safes & Bank Accounts
router.get("/accounts", requirePermission("treasury.vouchers.view"), ctrl.listTreasuryAccounts);
router.post("/accounts", requirePermission("treasury.vouchers.post"), ctrl.createTreasuryAccount);

// Payment / Receipt / Transfer Vouchers
router.get("/vouchers", requirePermission("treasury.vouchers.view"), ctrl.listVouchers);
router.get("/vouchers/:id", requirePermission("treasury.vouchers.view"), ctrl.getVoucherById);
router.post("/vouchers", requirePermission("treasury.vouchers.create"), ctrl.createVoucherHandler);
router.post("/vouchers/:id/post", requirePermission("treasury.vouchers.post"), ctrl.postVoucherHandler);
router.post("/vouchers/:id/reverse", requirePermission("treasury.vouchers.post"), ctrl.reverseVoucherHandler);

// Egyptian Checks & Commercial Papers
router.get("/checks", requirePermission("treasury.vouchers.view"), ctrl.listChecks);
router.post("/checks/:id/transition", requirePermission("treasury.checks.manage"), ctrl.transitionCheckHandler);

// Bank Reconciliation
router.get("/reconciliations", requirePermission("treasury.vouchers.view"), ctrl.listReconciliations);
router.post("/reconciliations", requirePermission("treasury.reconciliation.manage"), ctrl.createReconciliationHandler);

module.exports = router;
