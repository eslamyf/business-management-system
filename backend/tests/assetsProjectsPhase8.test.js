const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB, disconnectDB } = require("../config/db");
const { ensureErpFoundation } = require("../seed/erpSeed");
const fixedAssetService = require("../services/fixedAssetService");
const projectService = require("../services/projectService");
const postingService = require("../services/postingService");
const Project = require("../models/Project");
const User = require("../models/User");

const TEST_DB_URI = "mongodb://127.0.0.1:27017/nexora_erp_phase8_test";

let foundation;
let adminUser;

test.before(async () => {
  process.env.NODE_ENV = "test";
  await disconnectDB();
  await connectDB(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  adminUser = await User.create({
    name: "Assets Admin",
    email: "assets-admin@nexora.eg",
    password: "Password123!",
    role: "admin",
  });
  foundation = await ensureErpFoundation(adminUser._id);
});

test.after(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.dropDatabase();
  }
  await disconnectDB();
});

test("FixedAssetService: runs straight-line monthly depreciation and disposes asset with capital gain", async () => {
  const asset = await fixedAssetService.createAsset(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      assetCode: "VEH-001",
      nameAr: "سيارة توزيع شيفروليه",
      category: "VEHICLES",
      acquisitionDate: new Date(),
      acquisitionCost: "600000.00",
      salvageValue: "60000.00",
      usefulLifeMonths: 60, // (600k - 60k) / 60 = 9,000 / month
      depreciationMethod: "STRAIGHT_LINE",
    },
    adminUser
  );

  const year = new Date().getUTCFullYear();
  const dep = await fixedAssetService.runMonthlyDepreciation(
    { companyId: foundation.company._id, branchId: foundation.mainBranch._id, year, month: 3 },
    adminUser
  );
  assert.equal(dep.count, 1);
  assert.equal(dep.totalDepreciation, 9000);
  assert.ok(dep.journalEntry);

  // Dispose for 600,000 (NBV = 591,000 => Capital Gain = 9,000)
  const { asset: disposed, journal } = await fixedAssetService.disposeAsset(
    asset._id,
    { disposalProceeds: "600000.00" },
    adminUser
  );
  assert.equal(disposed.status, "DISPOSED");
  assert.equal(disposed.disposalGainLoss, 9000);
  assert.ok(journal);
});

test("ProjectService: creates Contracting Progress Billing (مستخلص) with 5% retention, 1% WHT, 14% VAT & balanced journal", async () => {
  const project = await Project.create({
    companyId: foundation.company._id,
    branchId: foundation.mainBranch._id,
    code: "PRJ-CAIRO-01",
    nameAr: "تشطيب مبنى إداري بالعاصمة الإدارية",
    customerName: "شركة العاصمة للتطوير",
    contractValue: "1000000.00",
    retentionRate: 5,
    whtRate: 1,
    vatRate: 14,
  });

  const billing = await projectService.createProgressBilling(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      projectId: project._id,
      workValue: "200000.00",
      completionPercentage: 20,
    },
    adminUser
  );

  assert.equal(billing.retentionAmount, 10000); // 5%
  assert.equal(billing.whtAmount, 2000);        // 1%
  assert.equal(billing.vatAmount, 28000);       // 14%
  assert.equal(billing.netReceivable, 216000);  // 200k + 28k - 10k - 2k
  assert.ok(billing.journalEntryId);

  const integrity = await postingService.runIntegrityCheck(foundation.company._id);
  assert.equal(integrity.healthy, true);
  assert.equal(integrity.trialBalanceBalanced, true);
});
