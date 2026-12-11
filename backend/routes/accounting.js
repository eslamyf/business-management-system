const express = require("express");
const { authenticate } = require("../middleware/auth");
const { requirePermission } = require("../middleware/rbac");
const ctrl = require("../controllers/accountingController");

const router = express.Router();

router.use(authenticate);

// Chart of Accounts
router.get("/accounts", requirePermission("accounting.coa.view"), ctrl.listAccounts);
router.post("/accounts", requirePermission("accounting.coa.manage"), ctrl.createAccount);
router.put("/accounts/:id", requirePermission("accounting.coa.manage"), ctrl.updateAccount);

// Fiscal Years & Periods
router.get("/fiscal-years", requirePermission("accounting.fiscal.view"), ctrl.listFiscalYears);
router.post("/fiscal-years", requirePermission("accounting.fiscal.manage"), ctrl.createFiscalYear);
router.patch(
  "/fiscal-years/:id/periods/:periodNumber",
  requirePermission("accounting.fiscal.manage"),
  ctrl.updateFiscalPeriodStatus
);
router.post(
  "/fiscal-years/:id/close",
  requirePermission("accounting.fiscal.manage"),
  ctrl.closeFiscalYearHandler
);

// Posting Profile
router.get("/posting-profile", requirePermission("accounting.coa.view"), ctrl.getPostingProfile);
router.put("/posting-profile", requirePermission("accounting.coa.manage"), ctrl.updatePostingProfile);

// Journal Entries (no DELETE route — posted entries must be reversed, never deleted)
router.get("/journals", requirePermission("accounting.journals.view"), ctrl.listJournals);
router.get("/journals/:id", requirePermission("accounting.journals.view"), ctrl.getJournalById);
router.post("/journals", requirePermission("accounting.journals.create"), ctrl.createJournal);
router.post("/journals/:id/post", requirePermission("accounting.journals.post"), ctrl.postJournalHandler);
router.post(
  "/journals/:id/reverse",
  requirePermission("accounting.journals.reverse"),
  ctrl.reverseJournalHandler
);

// Reports & Integrity
router.get("/trial-balance", requirePermission("accounting.reports.view"), ctrl.getTrialBalanceHandler);
router.get("/integrity-check", requirePermission("accounting.integrity.run"), ctrl.runIntegrityCheckHandler);
router.get("/tafqeet", ctrl.tafqeetHandler);

module.exports = router;
