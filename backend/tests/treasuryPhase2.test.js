const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB, disconnectDB } = require("../config/db");
const { ensureErpFoundation } = require("../seed/erpSeed");
const treasuryService = require("../services/treasuryService");
const postingService = require("../services/postingService");
const Account = require("../models/Account");
const Check = require("../models/Check");
const User = require("../models/User");

const TEST_DB_URI = "mongodb://127.0.0.1:27017/nexora_erp_phase2_test";

let foundation;
let adminUser;
let treasuryAccounts;
let cashSafe;
let mainBank;

test.before(async () => {
  process.env.NODE_ENV = "test";
  await disconnectDB();
  await connectDB(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  adminUser = await User.create({
    name: "Treasury Admin",
    email: "treasury-admin@nexora.eg",
    password: "Password123!",
    role: "admin",
  });
  foundation = await ensureErpFoundation(adminUser._id);
  treasuryAccounts = await treasuryService.ensureDefaultTreasuryAccounts(
    foundation.company._id,
    foundation.mainBranch._id
  );
  cashSafe = treasuryAccounts.find((t) => t.type === "CASH");
  mainBank = treasuryAccounts.find((t) => t.type === "BANK");
});

test.after(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.dropDatabase();
  }
  await disconnectDB();
});

test("Payment Voucher (Cash, multi-line): posts balanced journal, computes Arabic/English Tafqeet", async () => {
  const rent = await Account.findOne({ companyId: foundation.company._id, code: "5203" });
  const utilities = await Account.findOne({ companyId: foundation.company._id, code: "5204" });

  const voucher = await treasuryService.createVoucher(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      voucherType: "PAYMENT",
      paymentMethod: "CASH",
      treasuryAccountId: cashSafe._id,
      beneficiaryName: "شركة النيل للعقارات",
      description: "سداد إيجار ومرافق ديسمبر",
      lines: [
        { accountId: rent._id, amount: "15000.00", description: "إيجار المقر" },
        { accountId: utilities._id, amount: "525.50", description: "كهرباء ومياه" },
      ],
      postImmediately: true,
    },
    adminUser
  );

  assert.equal(voucher.status, "POSTED");
  assert.match(voucher.voucherNumber, /^PV-HQ-\d{4}-000001$/);
  assert.equal(voucher.totalAmount, 15525.5);
  assert.ok(voucher.journalEntryId);
  assert.match(voucher.amountInWordsAr, /خمسة عشر ألفًا وخمسمائة وخمسة وعشرون جنيهًا وخمسون قرشًا/);

  const tb = await postingService.getTrialBalance({ companyId: foundation.company._id });
  assert.equal(tb.totals.isBalanced, true);
});

test("Receipt Voucher (Check) -> Egyptian Check Lifecycle (UNDER_COLLECTION -> DEPOSITED -> COLLECTED)", async () => {
  const ar = await Account.findOne({ companyId: foundation.company._id, code: "110201" });

  const receipt = await treasuryService.createVoucher(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      voucherType: "RECEIPT",
      paymentMethod: "CHECK",
      treasuryAccountId: mainBank._id,
      beneficiaryName: "شركة الدلتا للتجارة",
      checkNumber: "CHK-900123",
      checkDueDate: new Date(),
      checkBankName: "CIB Egypt",
      description: "تحصيل شيك عميل",
      lines: [{ accountId: ar._id, amount: "50000.00", description: "سداد فاتورة" }],
      postImmediately: true,
    },
    adminUser
  );

  assert.equal(receipt.status, "POSTED");
  assert.ok(receipt.checkId);

  let check = await Check.findById(receipt.checkId);
  assert.equal(check.direction, "INCOMING");
  assert.equal(check.status, "UNDER_COLLECTION");

  // Deposit check at bank (status update, no double-count)
  await treasuryService.transitionCheckStatus(
    check._id,
    { nextStatus: "DEPOSITED", treasuryAccountId: mainBank._id, note: "إيداع بالبنك الأهلي" },
    adminUser
  );

  // Collect check -> Debit Bank 50,000 / Credit Checks Under Collection 50,000
  const { check: collected, journal } = await treasuryService.transitionCheckStatus(
    check._id,
    { nextStatus: "COLLECTED", treasuryAccountId: mainBank._id, note: "تم التحصيل" },
    adminUser
  );

  assert.equal(collected.status, "COLLECTED");
  assert.equal(collected.history.length, 3);
  assert.ok(journal);
  assert.equal(journal.totalDebitBase, 50000);

  const tb = await postingService.getTrialBalance({ companyId: foundation.company._id });
  assert.equal(tb.totals.isBalanced, true);
  // Checks Under Collection (110202) should now have 0 net balance!
  const checksRow = tb.rows.find((r) => r.code === "110202");
  assert.equal(checksRow.closingDebit, 0);
  assert.equal(checksRow.closingCredit, 0);
});

test("Payment Voucher (Check) -> Outgoing Check Cleared + Voucher Reversal", async () => {
  const ap = await Account.findOne({ companyId: foundation.company._id, code: "210101" });

  const pvCheck = await treasuryService.createVoucher(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      voucherType: "PAYMENT",
      paymentMethod: "CHECK",
      treasuryAccountId: mainBank._id,
      beneficiaryName: "مؤسسة الأهرام للتوريدات",
      checkNumber: "OUT-778899",
      checkDueDate: new Date(),
      checkBankName: "NBE",
      description: "شيك سداد مورد",
      lines: [{ accountId: ap._id, amount: "10000.00", description: "دفعة مورد" }],
      postImmediately: true,
    },
    adminUser
  );

  const { check: cleared } = await treasuryService.transitionCheckStatus(
    pvCheck.checkId,
    { nextStatus: "CLEARED", treasuryAccountId: mainBank._id },
    adminUser
  );
  assert.equal(cleared.status, "CLEARED");

  // Also test voucher reversal on a cash receipt
  const salesRev = await Account.findOne({ companyId: foundation.company._id, code: "4101" });
  const cashReceipt = await treasuryService.createVoucher(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      voucherType: "RECEIPT",
      paymentMethod: "INSTAPAY",
      treasuryAccountId: mainBank._id,
      bankReference: "IPA-552211",
      description: "تحصيل InstaPay بالخطأ",
      lines: [{ accountId: salesRev._id, amount: "2000.00" }],
      postImmediately: true,
    },
    adminUser
  );

  const { voucher: reversed, reversalJournal } = await treasuryService.reverseVoucher(
    cashReceipt._id,
    { reason: "مبلغ مكرر" },
    adminUser
  );
  assert.equal(reversed.status, "REVERSED");
  assert.ok(reversalJournal);
});

test("Bank Reconciliation: auto-matches bank statement items against posted ledger and verifies zero difference", async () => {
  // Bank received +50,000 (collected check) and paid -10,000 (cleared outgoing check) => bookBalance = 40,000
  const rec = await treasuryService.createBankReconciliation(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      treasuryAccountId: mainBank._id,
      statementDate: new Date(),
      statementBalance: "40000.00",
      items: [
        { date: new Date(), description: "Check CHK-900123 collected", reference: "CHK-900123", credit: "50000.00", debit: "0.00" },
        { date: new Date(), description: "Check OUT-778899 cleared", reference: "OUT-778899", debit: "10000.00", credit: "0.00" },
      ],
    },
    adminUser
  );

  assert.equal(rec.bookBalance, 40000);
  assert.equal(rec.difference, 0);
  assert.equal(rec.status, "RECONCILED");
  assert.equal(rec.items.every((i) => i.matched), true);

  const integrity = await postingService.runIntegrityCheck(foundation.company._id);
  assert.equal(integrity.healthy, true);
  assert.equal(integrity.trialBalanceBalanced, true);
});
