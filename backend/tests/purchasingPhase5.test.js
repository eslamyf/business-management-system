const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB, disconnectDB } = require("../config/db");
const { ensureErpFoundation } = require("../seed/erpSeed");
const purchasingService = require("../services/purchasingService");
const postingService = require("../services/postingService");
const Supplier = require("../models/Supplier");
const Product = require("../models/Product");
const StockBalance = require("../models/StockBalance");
const User = require("../models/User");

const TEST_DB_URI = "mongodb://127.0.0.1:27017/nexora_erp_phase5_test";

let foundation;
let adminUser;
let supplier;
let product;

test.before(async () => {
  process.env.NODE_ENV = "test";
  await disconnectDB();
  await connectDB(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  adminUser = await User.create({
    name: "Purchasing Admin",
    email: "purchasing-admin@nexora.eg",
    password: "Password123!",
    role: "admin",
  });
  foundation = await ensureErpFoundation(adminUser._id);

  supplier = await Supplier.create({
    companyId: foundation.company._id,
    code: "SUP-001",
    nameAr: "شركة النيل للتوريدات الصناعية",
    taxRegistrationNumber: "400500600",
    bankName: "CIB Egypt",
    iban: "EG380019000500000000263180002",
    defaultWhtRate: 1,
  });

  product = await Product.create({
    name: "ماكينة طباعة باركود",
    category: "Equipment",
    price: 5000,
    purchasePrice: 3000,
    stock: 0,
  });
});

test.after(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.dropDatabase();
  }
  await disconnectDB();
});

test("PurchasingService: PO -> GRN (with Landed Cost) -> Supplier Invoice (3-Way Match + VAT Input 14% + WHT 1% Form 41)", async () => {
  // 1. Purchase Order (10 units @ 3,000 = 30,000)
  const po = await purchasingService.createPurchaseDocument(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      documentType: "PO",
      supplierId: supplier._id,
      lines: [{ productId: product._id, quantity: 10, unitCost: "3000.00", vatRate: 14, whtRate: 1 }],
    },
    adminUser
  );
  assert.equal(po.status, "DRAFT");

  // 2. GRN (receives 10 units + 2,000 shipping landed cost => effective unit cost = 3,200.00!)
  const grn = await purchasingService.createPurchaseDocument(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      documentType: "GRN",
      supplierId: supplier._id,
      purchaseOrderId: po._id,
      lines: [{ productId: product._id, quantity: 10, unitCost: "3000.00", vatRate: 14, whtRate: 1 }],
      landedCosts: [{ type: "SHIPPING", description: "شحن وتخليص", amount: "2000.00" }],
    },
    adminUser
  );

  const bal = await StockBalance.findOne({ companyId: foundation.company._id, productId: product._id });
  assert.equal(bal.quantityOnHand, 10);
  assert.equal(bal.averageCost, 3200);

  // 3. Supplier Invoice linked to PO + GRN -> 3-Way Match MATCHED + balanced journal (VAT Input 4,200, WHT 300)
  const bill = await purchasingService.createPurchaseDocument(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      documentType: "SUPPLIER_INVOICE",
      supplierId: supplier._id,
      purchaseOrderId: po._id,
      grnId: grn._id,
      lines: [{ productId: product._id, quantity: 10, unitCost: "3000.00", vatRate: 14, whtRate: 1 }],
      landedCosts: [{ type: "SHIPPING", description: "شحن وتخليص", amount: "2000.00" }],
    },
    adminUser
  );

  assert.equal(bill.threeWayMatchStatus, "MATCHED");
  assert.equal(bill.subtotal, 30000);
  assert.equal(bill.vatInputTotal, 4200);
  assert.equal(bill.whtTotal, 300);
  assert.equal(bill.netPayableToSupplier, 33900); // 30,000 + 4,200 - 300
  assert.ok(bill.journalEntryId);

  // Form 41 quarterly report includes this supplier invoice
  const form41 = await purchasingService.getForm41Report({ companyId: foundation.company._id });
  assert.equal(form41.rows.length, 1);
  assert.equal(form41.totalWhtDeducted, 300);
});

test("PurchasingService: Letter of Credit (LC) open and settle posts balanced journals", async () => {
  const lc = await purchasingService.openLetterOfCredit(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      lcNumber: "LC-2026-001",
      bankName: "National Bank of Egypt",
      supplierId: supplier._id,
      supplierName: supplier.nameAr,
      currency: "USD",
      exchangeRate: 50,
      amount: "1000.00", // 50,000 EGP
      bankCharges: "1500.00",
    },
    adminUser
  );
  assert.equal(lc.status, "OPEN");
  assert.ok(lc.openJournalId);

  const settled = await purchasingService.settleLetterOfCredit(lc._id, adminUser);
  assert.equal(settled.status, "SETTLED");
  assert.ok(settled.settleJournalId);

  const integrity = await postingService.runIntegrityCheck(foundation.company._id);
  assert.equal(integrity.healthy, true);
  assert.equal(integrity.trialBalanceBalanced, true);
});
