const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB, disconnectDB } = require("../config/db");
const createApp = require("../app");
const { ensureErpFoundation } = require("../seed/erpSeed");
const postingService = require("../services/postingService");
const Account = require("../models/Account");
const AuditLog = require("../models/AuditLog");
const FiscalYear = require("../models/FiscalYear");
const Role = require("../models/Role");
const User = require("../models/User");
const { signToken } = require("../middleware/auth");

const TEST_DB_URI = "mongodb://127.0.0.1:27017/nexora_erp_phase1_test";

let server;
let baseUrl;
let foundation;
let adminUser;
let adminToken;
let auditorToken;

test.before(async () => {
  process.env.NODE_ENV = "test";
  await disconnectDB();
  await connectDB(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  adminUser = await User.create({
    name: "ERP Admin",
    email: "erp-admin@nexora.eg",
    password: "Password123!",
    role: "admin",
  });
  foundation = await ensureErpFoundation(adminUser._id);

  const auditorRole = await Role.findOne({ code: "auditor" });
  const auditorUser = await User.create({
    name: "External Auditor",
    email: "auditor@nexora.eg",
    password: "Password123!",
    role: "staff",
    roleId: auditorRole._id,
    companyId: foundation.company._id,
  });

  adminToken = signToken(adminUser);
  auditorToken = signToken(auditorUser);

  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.dropDatabase();
  }
  await disconnectDB();
});

test("Phase 1 Foundation: Egyptian CoA, Roles, Fiscal Year, and Posting Profile seeded idempotently", async () => {
  const secondRun = await ensureErpFoundation(adminUser._id);
  assert.equal(String(secondRun.company._id), String(foundation.company._id));

  const accountCount = await Account.countDocuments({ companyId: foundation.company._id });
  assert.ok(accountCount >= 40, `Expected at least 40 EAS accounts, got ${accountCount}`);

  const fy = await FiscalYear.findById(foundation.fiscalYear._id);
  assert.equal(fy.periods.length, 12);
  assert.equal(fy.status, "OPEN");
});

test("PostingService: posts balanced sales + 14% VAT journal and maintains balanced Trial Balance", async () => {
  const ar = await Account.findOne({ companyId: foundation.company._id, code: "110201" });
  const sales = await Account.findOne({ companyId: foundation.company._id, code: "4101" });
  const vatOut = await Account.findOne({ companyId: foundation.company._id, code: "210201" });

  const today = new Date();
  const entry = await postingService.createAndPostJournal(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      entryDate: today,
      entryType: "AUTO_SALE",
      description: "فاتورة بيع آجل مع ضريبة قيمة مضافة 14%",
      lines: [
        { accountId: ar._id, debit: "1140.00", credit: "0.00", description: "العميل" },
        { accountId: sales._id, debit: "0.00", credit: "1000.00", description: "إيراد مبيعات" },
        { accountId: vatOut._id, debit: "0.00", credit: "140.00", description: "ض.ق.م 14%" },
      ],
    },
    adminUser
  );

  assert.equal(entry.status, "POSTED");
  assert.match(entry.entryNumber, /^JV-HQ-\d{4}-000001$/);
  assert.equal(entry.totalDebit, 1140);
  assert.equal(entry.totalCredit, 1140);

  const tb = await postingService.getTrialBalance({ companyId: foundation.company._id });
  assert.equal(tb.totals.isBalanced, true);
  assert.equal(tb.totals.debit, 1140);
  assert.equal(tb.totals.credit, 1140);
});

test("PostingService: rejects unbalanced journal and non-postable group account", async () => {
  const ar = await Account.findOne({ companyId: foundation.company._id, code: "110201" });
  const sales = await Account.findOne({ companyId: foundation.company._id, code: "4101" });
  const groupAcc = await Account.findOne({ companyId: foundation.company._id, code: "11" });

  await assert.rejects(
    () =>
      postingService.createAndPostJournal(
        {
          companyId: foundation.company._id,
          branchId: foundation.mainBranch._id,
          entryDate: new Date(),
          lines: [
            { accountId: ar._id, debit: "100.00", credit: "0.00" },
            { accountId: sales._id, debit: "0.00", credit: "99.99" },
          ],
        },
        adminUser
      ),
    (err) => err.code === "UNBALANCED_JOURNAL"
  );

  await assert.rejects(
    () =>
      postingService.createAndPostJournal(
        {
          companyId: foundation.company._id,
          branchId: foundation.mainBranch._id,
          entryDate: new Date(),
          lines: [
            { accountId: groupAcc._id, debit: "100.00", credit: "0.00" },
            { accountId: sales._id, debit: "0.00", credit: "100.00" },
          ],
        },
        adminUser
      ),
    (err) => err.code === "ACCOUNT_NOT_POSTABLE"
  );
});

test("PostingService: supports multi-currency (USD -> EGP) and exact reversal without deleting", async () => {
  const bank = await Account.findOne({ companyId: foundation.company._id, code: "110102" });
  const serviceRev = await Account.findOne({ companyId: foundation.company._id, code: "4102" });

  const fxEntry = await postingService.createAndPostJournal(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      entryDate: new Date(),
      currency: "USD",
      exchangeRate: 49.5,
      description: "تحصيل خدمة بالدولار",
      lines: [
        { accountId: bank._id, debit: "100.00", credit: "0.00" },
        { accountId: serviceRev._id, debit: "0.00", credit: "100.00" },
      ],
    },
    adminUser
  );

  assert.equal(fxEntry.totalDebitBase, 4950);
  assert.equal(fxEntry.totalCreditBase, 4950);

  const { original, reversal } = await postingService.reverseJournal(
    fxEntry._id,
    { reason: "تصحيح سعر صرف" },
    adminUser
  );

  assert.equal(original.status, "REVERSED");
  assert.equal(String(original.reversalEntryId), String(reversal._id));
  assert.equal(reversal.status, "POSTED");
  assert.equal(reversal.totalDebitBase, 4950);

  const integrity = await postingService.runIntegrityCheck(foundation.company._id);
  assert.equal(integrity.healthy, true);
  assert.equal(integrity.trialBalanceBalanced, true);
});

test("PostingService: rejects posting into a CLOSED fiscal period", async () => {
  const fy = await FiscalYear.findById(foundation.fiscalYear._id);
  const janPeriod = fy.periods.find((p) => p.periodNumber === 1);
  janPeriod.status = "CLOSED";
  await fy.save();

  const cash = await Account.findOne({ companyId: foundation.company._id, code: "110101" });
  const rent = await Account.findOne({ companyId: foundation.company._id, code: "5203" });

  const janDate = new Date(Date.UTC(fy.startDate.getUTCFullYear(), 0, 15));
  await assert.rejects(
    () =>
      postingService.createAndPostJournal(
        {
          companyId: foundation.company._id,
          branchId: foundation.mainBranch._id,
          entryDate: janDate,
          lines: [
            { accountId: rent._id, debit: "500.00", credit: "0.00" },
            { accountId: cash._id, debit: "0.00", credit: "500.00" },
          ],
        },
        adminUser
      ),
    (err) => err.code === "FISCAL_PERIOD_CLOSED"
  );

  // Reopen period 1 for subsequent tests
  janPeriod.status = "OPEN";
  await fy.save();
});

test("AuditLog is append-only and blocks mutation/deletion", async () => {
  const logs = await AuditLog.find({ companyId: foundation.company._id });
  assert.ok(logs.length >= 2, "Expected audit logs to be created for journal operations");

  await assert.rejects(
    () => AuditLog.updateOne({ _id: logs[0]._id }, { $set: { action: "TAMPERED" } }),
    /append-only/i
  );
  await assert.rejects(
    () => AuditLog.deleteOne({ _id: logs[0]._id }),
    /append-only/i
  );
});

test("RBAC & HTTP API: auditor can read Trial Balance but is forbidden from posting journals", async () => {
  const tbRes = await fetch(`${baseUrl}/api/accounting/trial-balance`, {
    headers: { Authorization: `Bearer ${auditorToken}` },
  });
  assert.equal(tbRes.status, 200);
  const tbBody = await tbRes.json();
  assert.equal(tbBody.totals.isBalanced, true);

  const postRes = await fetch(`${baseUrl}/api/accounting/journals`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${auditorToken}`,
    },
    body: JSON.stringify({ description: "Unauthorized", lines: [] }),
  });
  assert.equal(postRes.status, 403);

  const integrityRes = await fetch(`${baseUrl}/api/accounting/integrity-check`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(integrityRes.status, 200);
  const integrityBody = await integrityRes.json();
  assert.equal(integrityBody.healthy, true);
});

test("Fiscal Year Closing: transfers net profit to Retained Earnings and keeps Trial Balance balanced", async () => {
  const result = await postingService.closeFiscalYear(
    foundation.fiscalYear._id,
    foundation.mainBranch._id,
    adminUser
  );
  assert.equal(result.fiscalYear.status, "CLOSED");
  assert.equal(result.netProfit, 1000);
  assert.ok(result.closingJournal);

  const tb = await postingService.getTrialBalance({ companyId: foundation.company._id });
  assert.equal(tb.totals.isBalanced, true);
});
