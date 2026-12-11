const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB, disconnectDB } = require("../config/db");
const { ensureErpFoundation } = require("../seed/erpSeed");
const inventoryService = require("../services/inventoryService");
const salesErpService = require("../services/salesErpService");
const postingService = require("../services/postingService");
const Customer = require("../models/Customer");
const Product = require("../models/Product");
const Warehouse = require("../models/Warehouse");
const StockBalance = require("../models/StockBalance");
const User = require("../models/User");

const TEST_DB_URI = "mongodb://127.0.0.1:27017/nexora_erp_phase3_test";

let foundation;
let adminUser;
let mainWh;
let secondWh;
let customer;
let product;

test.before(async () => {
  process.env.NODE_ENV = "test";
  await disconnectDB();
  await connectDB(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  adminUser = await User.create({
    name: "Sales Admin",
    email: "sales-admin@nexora.eg",
    password: "Password123!",
    role: "admin",
  });
  foundation = await ensureErpFoundation(adminUser._id);
  mainWh = await inventoryService.ensureDefaultWarehouse(
    foundation.company._id,
    foundation.mainBranch._id
  );
  secondWh = await Warehouse.create({
    companyId: foundation.company._id,
    branchId: foundation.mainBranch._id,
    code: "WH-ALEX",
    nameAr: "مخزن الإسكندرية",
    nameEn: "Alexandria Warehouse",
  });

  customer = await Customer.create({
    name: "شركة الأهرام للتجارة",
    email: "ahram@example.eg",
    phone: "01001234567",
    customerType: "B2B",
    taxRegistrationNumber: "200300400",
    creditLimit: 500000,
  });

  product = await Product.create({
    name: "لابتوب ديل Latitude",
    category: "Electronics",
    sku: "LAP-DELL-01",
    price: 20000,
    purchasePrice: 15000,
    stock: 0,
    vatRate: 14,
  });
});

test.after(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.dropDatabase();
  }
  await disconnectDB();
});

test("InventoryService: calculates Weighted Average Cost accurately across receipts and blocks negative stock", async () => {
  // Receipt 1: 10 units @ 14,000 = 140,000
  await inventoryService.receiveStock({
    companyId: foundation.company._id,
    warehouseId: mainWh._id,
    productId: product._id,
    quantity: 10,
    unitCost: "14000.00",
    batchNumber: "B-2026-01",
    user: adminUser,
  });

  // Receipt 2: 10 units @ 16,000 = 160,000 => Weighted Avg = 300,000 / 20 = 15,000.00
  const bal = await inventoryService.receiveStock({
    companyId: foundation.company._id,
    warehouseId: mainWh._id,
    productId: product._id,
    quantity: 10,
    unitCost: "16000.00",
    batchNumber: "B-2026-02",
    user: adminUser,
  });

  assert.equal(bal.quantityOnHand, 20);
  assert.equal(bal.averageCost, 15000);
  assert.equal(bal.totalValue, 300000);

  // Attempting to issue 25 units must be blocked (allowNegativeStock = false)
  await assert.rejects(
    () =>
      inventoryService.issueStock({
        companyId: foundation.company._id,
        warehouseId: mainWh._id,
        productId: product._id,
        quantity: 25,
        allowNegativeStock: false,
      }),
    (err) => err.code === "INSUFFICIENT_STOCK"
  );
});

test("SalesErpService: Quotation -> Tax Invoice with 14% VAT, discount, bonus qty, and automatic COGS journal", async () => {
  // 1. Create Quotation (does not affect stock or GL)
  const quote = await salesErpService.createSalesDocument(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      warehouseId: mainWh._id,
      documentType: "QUOTATION",
      paymentType: "CREDIT",
      customerId: customer._id,
      lines: [
        {
          productId: product._id,
          quantity: 4,
          bonusQuantity: 1, // 4 billed + 1 bonus = 5 units issued from stock
          unitPrice: "20000.00",
          discountRate: 5, // 5% of 80,000 = 4,000 -> taxable 76,000 -> VAT 14% = 10,640 -> total 86,640
          vatRate: 14,
        },
      ],
    },
    adminUser
  );

  assert.equal(quote.status, "DRAFT");
  assert.equal(quote.journalEntryId, null);

  // Stock still 20 after quotation
  let bal = await StockBalance.findOne({ companyId: foundation.company._id, warehouseId: mainWh._id, productId: product._id });
  assert.equal(bal.quantityOnHand, 20);

  // 2. Convert Quotation -> Tax Invoice
  const inv = await salesErpService.convertSalesDocument(quote._id, "TAX_INVOICE", {}, adminUser);

  assert.equal(inv.documentType, "TAX_INVOICE");
  assert.equal(inv.status, "POSTED");
  assert.equal(inv.subtotal, 80000);
  assert.equal(inv.discountTotal, 4000);
  assert.equal(inv.taxableTotal, 76000);
  assert.equal(inv.vatTotal, 10640);
  assert.equal(inv.grandTotal, 86640);
  // COGS = (4 + 1 bonus) * 15,000 = 75,000
  assert.equal(inv.totalCogs, 75000);
  assert.ok(inv.journalEntryId);
  assert.ok(inv.cogsJournalEntryId);

  // Stock decremented from 20 to 15
  bal = await StockBalance.findOne({ companyId: foundation.company._id, warehouseId: mainWh._id, productId: product._id });
  assert.equal(bal.quantityOnHand, 15);

  const tb = await postingService.getTrialBalance({ companyId: foundation.company._id });
  assert.equal(tb.totals.isBalanced, true);
});

test("SalesErpService: Credit Note (Sales Return) restores stock and posts balanced revenue/VAT/COGS reversal", async () => {
  const cn = await salesErpService.createSalesDocument(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      warehouseId: mainWh._id,
      documentType: "CREDIT_NOTE",
      paymentType: "CREDIT",
      customerId: customer._id,
      lines: [
        {
          productId: product._id,
          quantity: 1,
          unitPrice: "20000.00",
          vatRate: 14,
        },
      ],
    },
    adminUser
  );

  assert.equal(cn.grandTotal, 22800); // 20,000 + 2,800 VAT
  assert.ok(cn.journalEntryId);
  assert.ok(cn.cogsJournalEntryId);

  // Stock restored from 15 to 16
  const bal = await StockBalance.findOne({ companyId: foundation.company._id, warehouseId: mainWh._id, productId: product._id });
  assert.equal(bal.quantityOnHand, 16);

  const integrity = await postingService.runIntegrityCheck(foundation.company._id);
  assert.equal(integrity.healthy, true);
  assert.equal(integrity.trialBalanceBalanced, true);
});

test("InventoryService: Inter-warehouse transfer moves stock cleanly upon receipt", async () => {
  const trf = await inventoryService.createStockTransfer(
    {
      companyId: foundation.company._id,
      fromWarehouseId: mainWh._id,
      toWarehouseId: secondWh._id,
      items: [{ productId: product._id, quantity: 6 }],
    },
    adminUser
  );
  assert.equal(trf.status, "IN_TRANSIT");

  await inventoryService.receiveStockTransfer(trf._id, adminUser);

  const [balMain, balAlex] = await Promise.all([
    StockBalance.findOne({ companyId: foundation.company._id, warehouseId: mainWh._id, productId: product._id }),
    StockBalance.findOne({ companyId: foundation.company._id, warehouseId: secondWh._id, productId: product._id }),
  ]);

  assert.equal(balMain.quantityOnHand, 10);
  assert.equal(balAlex.quantityOnHand, 6);
  assert.equal(balAlex.averageCost, 15000);
});
