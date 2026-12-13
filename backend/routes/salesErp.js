const express = require("express");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const ctrl = require("../controllers/salesErpController");

const router = express.Router();

router.use(authenticate);

// Warehouses & Stock
router.get("/warehouses", requirePermission("inventory.view"), ctrl.listWarehouses);
router.post("/warehouses", requirePermission("inventory.manage"), ctrl.createWarehouse);
router.get("/stock-balances", requirePermission("inventory.view"), ctrl.listStockBalances);
router.post("/stock-receive", requirePermission("inventory.manage"), ctrl.receiveStockHandler);
router.post("/stock-adjust", requirePermission("inventory.manage"), ctrl.adjustStockHandler);
router.get("/stock-transfers", requirePermission("inventory.view"), ctrl.listTransfers);
router.post("/stock-transfers", requirePermission("inventory.manage"), ctrl.createTransferHandler);
router.post("/stock-transfers/:id/receive", requirePermission("inventory.manage"), ctrl.receiveTransferHandler);
router.get("/pos/shifts", requirePermission("sales.view"), ctrl.listPosShifts);
router.post("/pos/shifts", requirePermission("sales.manage"), ctrl.openPosShift);
router.post("/pos/shifts/:id/close", requirePermission("sales.manage"), ctrl.closePosShift);

// Sales Documents (Quotations, Orders, Tax/Service Invoices, POS, Credit/Debit Notes)
router.get("/documents", requirePermission("sales.view"), ctrl.listSalesDocuments);
router.get("/documents/:id", requirePermission("sales.view"), ctrl.getSalesDocumentById);
router.post("/documents", requirePermission("sales.manage"), ctrl.createSalesDocumentHandler);
router.post("/documents/:id/convert", requirePermission("sales.manage"), ctrl.convertSalesDocumentHandler);

module.exports = router;
