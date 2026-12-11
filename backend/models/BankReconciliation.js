const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const decimalField = {
  type: mongoose.Schema.Types.Decimal128,
  default: () => toDecimal128(0, 2),
  set: (v) => toDecimal128(v, 2),
  get: (v) => fromDecimal128(v, 2),
};

const bankStatementItemSchema = new mongoose.Schema(
  {
    lineNo: { type: Number, required: true, min: 1 },
    date: { type: Date, required: true },
    description: { type: String, trim: true, default: "" },
    reference: { type: String, trim: true, default: "" },
    debit: decimalField,
    credit: decimalField,
    matched: { type: Boolean, default: false },
    matchedJournalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    matchedEntryNumber: { type: String, trim: true, default: "" },
  },
  { _id: false, toJSON: { getters: true }, toObject: { getters: true } }
);

const bankReconciliationSchema = new mongoose.Schema(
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
    treasuryAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TreasuryAccount",
      required: true,
      index: true,
    },
    statementDate: { type: Date, required: true },
    statementBalance: decimalField,
    bookBalance: decimalField,
    difference: decimalField,
    items: { type: [bankStatementItemSchema], default: [] },
    status: {
      type: String,
      enum: ["DRAFT", "RECONCILED"],
      default: "DRAFT",
    },
    notes: { type: String, trim: true, default: "" },
    reconciledAt: { type: Date, default: null },
    reconciledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

bankReconciliationSchema.index({ companyId: 1, treasuryAccountId: 1, statementDate: -1 });

module.exports = mongoose.model("BankReconciliation", bankReconciliationSchema);
