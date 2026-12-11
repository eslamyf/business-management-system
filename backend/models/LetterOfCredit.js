const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const decimalField = {
  type: mongoose.Schema.Types.Decimal128,
  default: () => toDecimal128(0, 2),
  set: (v) => toDecimal128(v, 2),
  get: (v) => fromDecimal128(v, 2),
};

const letterOfCreditSchema = new mongoose.Schema(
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
    lcNumber: { type: String, required: true, trim: true, uppercase: true },
    bankName: { type: String, required: true, trim: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: "Supplier", default: null },
    supplierName: { type: String, required: true, trim: true },
    purchaseOrderId: { type: mongoose.Schema.Types.ObjectId, ref: "PurchaseDocument", default: null },
    openDate: { type: Date, required: true },
    expiryDate: { type: Date, required: true },
    currency: { type: String, trim: true, uppercase: true, default: "USD" },
    exchangeRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(49.5, 6),
      set: (v) => toDecimal128(v, 6),
      get: (v) => fromDecimal128(v, 6),
    },
    amount: decimalField,
    amountBase: decimalField,
    bankCharges: decimalField,
    marginPercentage: { type: Number, min: 0, max: 100, default: 100 },
    status: {
      type: String,
      enum: ["OPEN", "SHIPPED", "SETTLED", "CANCELLED"],
      default: "OPEN",
      index: true,
    },
    openJournalId: { type: mongoose.Schema.Types.ObjectId, ref: "JournalEntry", default: null },
    settleJournalId: { type: mongoose.Schema.Types.ObjectId, ref: "JournalEntry", default: null },
    notes: { type: String, trim: true, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

letterOfCreditSchema.index({ companyId: 1, lcNumber: 1 }, { unique: true });

module.exports = mongoose.model("LetterOfCredit", letterOfCreditSchema);
