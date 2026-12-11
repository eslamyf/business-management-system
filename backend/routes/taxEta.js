const express = require("express");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const ctrl = require("../controllers/taxEtaController");

const router = express.Router();

router.use(authenticate);

// Configurable Egyptian Taxes & VAT Return
router.get("/configs", requirePermission("accounting.coa.view"), ctrl.listTaxConfigs);
router.put("/configs", requirePermission("accounting.coa.manage"), ctrl.upsertTaxConfig);
router.get("/vat-return", requirePermission("accounting.reports.view"), ctrl.getVatReturn);

// ETA e-Invoice / e-Receipt
router.get("/eta/reference-codes", ctrl.getReferenceCodes);
router.get("/eta/config", requirePermission("accounting.coa.view"), ctrl.getEtaConfig);
router.put("/eta/config", requirePermission("org.companies.manage"), ctrl.updateEtaConfig);
router.get("/eta/validate/:invoiceId", requirePermission("sales.view"), ctrl.validateInvoiceForEta);
router.post("/eta/submit/:invoiceId", requirePermission("sales.eta.submit"), ctrl.submitInvoiceHandler);
router.get("/eta/submissions", requirePermission("sales.view"), ctrl.listSubmissions);
router.post("/eta/submissions/:id/cancel", requirePermission("sales.eta.submit"), ctrl.cancelSubmissionHandler);

module.exports = router;
