const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const decimalField = {
  type: mongoose.Schema.Types.Decimal128,
  default: () => toDecimal128(0, 2),
  set: (v) => toDecimal128(v, 2),
  get: (v) => fromDecimal128(v, 2),
};

const payslipSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    employeeCode: { type: String, required: true },
    employeeName: { type: String, required: true },
    nationalId: { type: String, default: "" },
    basicSalary: decimalField,
    variableSalary: decimalField,
    allowances: decimalField,
    grossSalary: decimalField,
    insurableWage: decimalField,
    employeeSocialInsurance: decimalField,
    employerSocialInsurance: decimalField,
    monthlyIncomeTax: decimalField,
    stampDuty: decimalField,
    otherDeductions: decimalField,
    netSalary: decimalField,
  },
  { _id: false, toJSON: { getters: true }, toObject: { getters: true } }
);

const payrollRunSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
    },
    runNumber: { type: String, required: true, trim: true },
    periodYear: { type: Number, required: true },
    periodMonth: { type: Number, required: true, min: 1, max: 12 },
    payslips: { type: [payslipSchema], default: [] },
    totalGross: decimalField,
    totalEmployerSocialInsurance: decimalField,
    totalEmployeeSocialInsurance: decimalField,
    totalIncomeTax: decimalField,
    totalStampDuty: decimalField,
    totalOtherDeductions: decimalField,
    totalNetSalary: decimalField,
    status: {
      type: String,
      enum: ["DRAFT", "POSTED"],
      default: "DRAFT",
    },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: "JournalEntry", default: null },
    postedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

payrollRunSchema.index({ companyId: 1, periodYear: 1, periodMonth: 1 }, { unique: true });

module.exports = mongoose.model("PayrollRun", payrollRunSchema);
