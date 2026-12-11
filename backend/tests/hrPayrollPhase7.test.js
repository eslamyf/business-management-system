const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { connectDB, disconnectDB } = require("../config/db");
const { ensureErpFoundation } = require("../seed/erpSeed");
const payrollService = require("../services/payrollService");
const postingService = require("../services/postingService");
const Employee = require("../models/Employee");
const User = require("../models/User");

const TEST_DB_URI = "mongodb://127.0.0.1:27017/nexora_erp_phase7_test";

let foundation;
let adminUser;

test.before(async () => {
  process.env.NODE_ENV = "test";
  await disconnectDB();
  await connectDB(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();

  adminUser = await User.create({
    name: "HR Admin",
    email: "hr-admin@nexora.eg",
    password: "Password123!",
    role: "admin",
  });
  foundation = await ensureErpFoundation(adminUser._id);

  await Employee.create([
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      employeeCode: "EMP-001",
      nameAr: "أحمد محمود السيد",
      nationalId: "29501010101234",
      department: "الحسابات",
      jobTitle: "محاسب أول",
      basicSalary: 12000,
      allowances: 2000,
      insurableWage: 10000,
    },
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      employeeCode: "EMP-002",
      nameAr: "سارة خالد علي",
      nationalId: "29805120105678",
      department: "الهندسة",
      jobTitle: "مهندسة برمجيات",
      basicSalary: 20000,
      insurableWage: 20000, // Should clamp to max 14,500
    },
  ]);
});

test.after(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.dropDatabase();
  }
  await disconnectDB();
});

test("Egyptian Payroll: calculates Law 148 Social Insurance (clamped), progressive Income Tax, and posts balanced journal", async () => {
  const year = new Date().getUTCFullYear();
  const run = await payrollService.runMonthlyPayroll(
    {
      companyId: foundation.company._id,
      branchId: foundation.mainBranch._id,
      periodYear: year,
      periodMonth: 6,
      postImmediately: true,
    },
    adminUser
  );

  assert.equal(run.status, "POSTED");
  assert.equal(run.payslips.length, 2);
  assert.equal(run.totalGross, 34000); // 14,000 + 20,000

  // Employee 2 insurable wage must be clamped to 14,500 max
  const emp2Slip = run.payslips.find((p) => p.employeeCode === "EMP-002");
  assert.equal(emp2Slip.insurableWage, 14500);
  assert.equal(emp2Slip.employeeSocialInsurance, 1595); // 14,500 * 11%
  assert.ok(emp2Slip.monthlyIncomeTax > 0);
  assert.ok(emp2Slip.netSalary < emp2Slip.grossSalary);
  assert.ok(run.journalEntryId);

  const integrity = await postingService.runIntegrityCheck(foundation.company._id);
  assert.equal(integrity.healthy, true);
  assert.equal(integrity.trialBalanceBalanced, true);
});
