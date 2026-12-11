const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const taxBracketSchema = new mongoose.Schema(
  {
    upTo: { type: Number, default: null }, // null = infinity
    rate: { type: Number, required: true, min: 0, max: 100 },
  },
  { _id: false }
);

const payrollSettingsSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      unique: true,
    },
    effectiveFrom: { type: Date, default: () => new Date("2025-01-01T00:00:00Z") },
    // Egyptian Social Insurance Law 148/2019 (configurable yearly)
    employeeSocialInsuranceRate: { type: Number, default: 11, min: 0, max: 50 },
    employerSocialInsuranceRate: { type: Number, default: 18.75, min: 0, max: 50 },
    socialInsuranceMinWage: { type: Number, default: 2300, min: 0 },
    socialInsuranceMaxWage: { type: Number, default: 14500, min: 0 },
    // Egyptian Payroll Income Tax (كسب العمل — configurable yearly)
    personalExemptionAnnual: { type: Number, default: 20000, min: 0 },
    taxBrackets: {
      type: [taxBracketSchema],
      default: () => [
        { upTo: 40000, rate: 0 },
        { upTo: 55000, rate: 10 },
        { upTo: 70000, rate: 15 },
        { upTo: 200000, rate: 20 },
        { upTo: 400000, rate: 22.5 },
        { upTo: 1200000, rate: 25 },
        { upTo: null, rate: 27.5 },
      ],
    },
    stampDutyRate: { type: Number, default: 0, min: 0, max: 10 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  baseSchemaOptions
);

module.exports = mongoose.model("PayrollSettings", payrollSettingsSchema);
