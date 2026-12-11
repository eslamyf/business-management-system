const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB, disconnectDB } = require("../config/db");
const { ensureErpFoundation } = require("../seed/erpSeed");
const taxEngineService = require("../services/taxEngineService");
const etaService = require("../services/etaService");
const salesErpService = require("../services/salesErpService");
const Customer = require("../models/Customer");
const User = require("../models/User");

const TEST_DB_URI = "mongodb://127.0.0.1:27017/nexora_erp_phase4_test";

let foundation;
let adminUser;
let b2bCustomer;
let b2cNoIdCustomer;

test.before(async () => {
  process.env.NODE_ENV = "test";
  await disconnectDB();
  await connectDB(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  adminUser = await User.create({
    name: "Tax Admin",
    email: "tax-admin@nexora.eg",
    password: "Password123!",
    role: "admin",
  });
  foundation = await ensureErpFoundation(adminUser._id);

  b2bCustomer = await Customer.create({
    name: "شركة المقاولون العرب للتجارة",
    email: "b2b@example.eg",
    customerType: "B2B",
    taxRegistrationNumber: "300400500",
  });

  b2cNoIdCustomer = await Customer.create({
    name: "عميل فردي بدون رقم قومي",
    email: "b2c@example.eg",
    customerType: "B2C",
    nationalId: "",
  });
});

test.after(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.dropDatabase();
  }
  await disconnectDB();
});

test("TaxEngine: calculates VAT 14% + Withholding Tax 3% (above threshold) accurately in 2 and 5 decimals", async () => {
  const configs = await taxEngineService.ensureDefaultTaxConfigs(foundation.company._id);
  const vat14 = configs.find((c) => c.code === "VAT_14");
  const wht3 = configs.find((c) => c.code === "WHT_SERVICES_3");

  // Above 300 EGP threshold: 1000 + 140 VAT - 30 WHT = 1110 net payable
  const res = taxEngineService.calculateTaxesForAmount("1000.00", [vat14, wht3], 2);
  assert.equal(res.totalAdditions, "140.00");
  assert.equal(res.totalWithholding, "30.00");
  assert.equal(res.netPayable, "1110.00");

  // Below 300 EGP threshold: WHT should NOT apply!
  const smallRes = taxEngineService.calculateTaxesForAmount("200.00", [vat14, wht3], 2);
  assert.equal(smallRes.totalAdditions, "28.00");
  assert.equal(smallRes.totalWithholding, "0.00");
  assert.equal(smallRes.netPayable, "228.00");

  // 5-decimal ETA precision
  const etaRes = taxEngineService.calculateTaxesForAmount("199.99", [vat14], 5);
  assert.equal(etaRes.totalAdditions, "27.99860");
});

test("ETA Secret Encryption: encrypts and decrypts clientSecret with AES-256-GCM", () => {
  const secret = "eta-live-secret-987654321";
  const cipher = etaService.encryptSecret(secret);
  assert.notEqual(cipher, secret);
  assert.equal(etaService.decryptSecret(cipher), secret);
});

test("ETA Pre-send Validation blocks B2C >= 50,000 EGP without 14-digit National ID", async () => {
  const bigB2cInv = await salesErpService.createSalesDocument(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      documentType: "SERVICE_INVOICE",
      paymentType: "CASH",
      customerId: b2cNoIdCustomer._id,
      lines: [{ description: "استشارة هندسية كبرى", quantity: 1, unitPrice: "50000.00", vatRate: 14 }],
    },
    adminUser
  );

  await assert.rejects(
    () => etaService.submitInvoiceToEta(bigB2cInv._id, adminUser),
    (err) => err.code === "ETA_VALIDATION_FAILED" && err.message.includes("الرقم القومي")
  );
});

test("ETA Submission: signs v1.0 payload, enforces idempotency, supports cancellation, and updates VAT Return", async () => {
  const inv = await salesErpService.createSalesDocument(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      documentType: "SERVICE_INVOICE",
      paymentType: "CREDIT",
      customerId: b2bCustomer._id,
      lines: [
        { description: "تطوير نظام محاسبي", quantity: 1, unitPrice: "10000.00", vatRate: 14, unitCode: "EA" },
      ],
    },
    adminUser
  );

  const sub1 = await etaService.submitInvoiceToEta(inv._id, adminUser);
  assert.equal(sub1.status, "VALID");
  assert.ok(sub1.etaUuid);
  assert.equal(sub1.payloadSnapshot.documentTypeVersion, "1.0");
  assert.equal(sub1.payloadSnapshot.taxTotals[0].taxType, "T1");
  assert.equal(sub1.payloadSnapshot.taxTotals[0].amount, 1400);

  // Idempotent second call returns same submission
  const sub2 = await etaService.submitInvoiceToEta(inv._id, adminUser);
  assert.equal(String(sub2._id), String(sub1._id));

  // VAT Return report reflects 7000 (from bigB2cInv) + 1400 (from inv) = 8400 Output VAT
  const vatReturn = await taxEngineService.getVatReturnReport({ companyId: foundation.company._id });
  assert.equal(vatReturn.vatOutput, 8400);
  assert.equal(vatReturn.netVatPayable, 8400);

  // Cancel submission
  const cancelled = await etaService.cancelEtaSubmission(sub1._id, "خطأ في البيانات", adminUser);
  assert.equal(cancelled.status, "CANCELLED");
});
