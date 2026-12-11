const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB, disconnectDB } = require("../config/db");
const { ensureErpFoundation } = require("../seed/erpSeed");
const postingService = require("../services/postingService");
const reportsService = require("../services/financialReportsService");
const Account = require("../models/Account");
const User = require("../models/User");

const TEST_DB_URI = "mongodb://127.0.0.1:27017/nexora_erp_phase6_test";

let foundation;
let adminUser;

test.before(async () => {
  process.env.NODE_ENV = "test";
  await disconnectDB();
  await connectDB(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  adminUser = await User.create({
    name: "Reports Admin",
    email: "reports-admin@nexora.eg",
    password: "Password123!",
    role: "admin",
  });
  foundation = await ensureErpFoundation(adminUser._id);

  const [cash, capital, sales, cogs, inventory, rent] = await Promise.all([
    Account.findOne({ companyId: foundation.company._id, code: "110101" }),
    Account.findOne({ companyId: foundation.company._id, code: "3101" }),
    Account.findOne({ companyId: foundation.company._id, code: "4101" }),
    Account.findOne({ companyId: foundation.company._id, code: "5101" }),
    Account.findOne({ companyId: foundation.company._id, code: "110301" }),
    Account.findOne({ companyId: foundation.company._id, code: "5203" }),
  ]);

  const year = new Date().getUTCFullYear();
  const jan10 = new Date(Date.UTC(year, 0, 10));
  const feb15 = new Date(Date.UTC(year, 1, 15));

  // 1. Capital injection: Cash +100,000 / Capital +100,000 (Jan 10)
  await postingService.createAndPostJournal(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      entryDate: jan10,
      description: "إيداع رأس المال",
      lines: [
        { accountId: cash._id, debit: "100000.00", credit: "0.00" },
        { accountId: capital._id, debit: "0.00", credit: "100000.00" },
      ],
    },
    adminUser
  );

  // 2. Buy inventory for cash: Inventory +40,000 / Cash -40,000 (Feb 15)
  await postingService.createAndPostJournal(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      entryDate: feb15,
      description: "شراء بضاعة نقدًا",
      lines: [
        { accountId: inventory._id, debit: "40000.00", credit: "0.00" },
        { accountId: cash._id, debit: "0.00", credit: "40000.00" },
      ],
    },
    adminUser
  );

  // 3. Cash sale 60,000 + COGS 25,000 + Rent 5,000 (Feb 15)
  await postingService.createAndPostJournal(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      entryDate: feb15,
      description: "مبيعات نقدية وتكلفة وإيجار",
      lines: [
        { accountId: cash._id, debit: "60000.00", credit: "0.00" },
        { accountId: sales._id, debit: "0.00", credit: "60000.00" },
        { accountId: cogs._id, debit: "25000.00", credit: "0.00" },
        { accountId: inventory._id, debit: "0.00", credit: "25000.00" },
        { accountId: rent._id, debit: "5000.00", credit: "0.00" },
        { accountId: cash._id, debit: "0.00", credit: "5000.00" },
      ],
    },
    adminUser
  );
});

test.after(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.dropDatabase();
  }
  await disconnectDB();
});

test("Financial Reports: Account Statement, Income Statement, Balance Sheet & Cash Flow reconcile 100%", async () => {
  const cash = await Account.findOne({ companyId: foundation.company._id, code: "110101" });
  const year = new Date().getUTCFullYear();

  // 1. Account Statement for Cash from Feb 1 -> Opening Balance = 100,000, Closing = 115,000
  const stmt = await reportsService.getAccountStatement({
    companyId: foundation.company._id,
    accountId: cash._id,
    fromDate: `${year}-02-01`,
    toDate: `${year}-12-31`,
  });
  assert.equal(stmt.openingBalance, 100000);
  assert.equal(stmt.closingBalance, 115000); // 100k - 40k + 60k - 5k

  // 2. Income Statement: Revenue 60k - COGS 25k = Gross Profit 35k - Rent 5k = Net Income 30k
  const pl = await reportsService.getIncomeStatement({ companyId: foundation.company._id });
  assert.equal(pl.totals.totalRevenue, 60000);
  assert.equal(pl.totals.totalCogs, 25000);
  assert.equal(pl.totals.grossProfit, 35000);
  assert.equal(pl.totals.netIncome, 30000);

  // 3. Balance Sheet: Assets (Cash 115k + Inventory 15k = 130k) === Liabilities (0) + Equity (Capital 100k + Net Income 30k = 130k)
  const bs = await reportsService.getBalanceSheet({ companyId: foundation.company._id });
  assert.equal(bs.totals.totalAssets, 130000);
  assert.equal(bs.totals.totalEquity, 130000);
  assert.equal(bs.totals.isBalanced, true);

  // 4. Cash Flow: Financing +100k, Operating +15k => Closing Cash 115k
  const cf = await reportsService.getCashFlowStatement({ companyId: foundation.company._id });
  assert.equal(cf.financingCashFlow, 100000);
  assert.equal(cf.operatingCashFlow, 15000);
  assert.equal(cf.closingCash, 115000);
});
