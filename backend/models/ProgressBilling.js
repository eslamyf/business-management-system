const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const decimalField = {
  type: mongoose.Schema.Types.Decimal128,
  default: () => toDecimal128(0, 2),
  set: (v) => toDecimal128(v, 2),
  get: (v) => fromDecimal128(v, 2),
};

const progressBillingSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true, index: true },
    billingNumber: { type: String, required: true, trim: true },
    billingDate: { type: Date, required: true },
    billingType: { type: String, enum: ["INTERIM", "FINAL"], default: "INTERIM" },
    workValue: decimalField,
    completionPercentage: { type: Number, min: 0, max: 100, default: 0 },
    advanceDeduction: decimalField,
    retentionAmount: decimalField,
    vatAmount: decimalField,
    whtAmount: decimalField,
    netReceivable: decimalField,
    status: {
      type: String,
      enum: ["POSTED", "COLLECTED"],
      default: "POSTED",
      index: true,
    },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: "JournalEntry", default: null },
    notes: { type: String, trim: true, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

progressBillingSchema.index({ companyId: 1, billingNumber: 1 }, { unique: true });
progressBillingSchema.index({ companyId: 1, status: 1 });

module.exports = mongoose.model("ProgressBilling", progressBillingSchema);
