const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const VOUCHER_TYPES = ["PAYMENT", "RECEIPT", "TRANSFER"];
const PAYMENT_METHODS = [
  "CASH",
  "CHECK",
  "BANK_TRANSFER",
  "VISA",
  "INSTAPAY",
  "WALLET",
  "FAWRY",
];

const decimalField = {
  type: mongoose.Schema.Types.Decimal128,
  default: () => toDecimal128(0, 2),
  set: (v) => toDecimal128(v, 2),
  get: (v) => fromDecimal128(v, 2),
};

const voucherLineSchema = new mongoose.Schema(
  {
    lineNo: { type: Number, required: true, min: 1 },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },
    accountCode: { type: String, required: true, trim: true },
    accountNameAr: { type: String, required: true, trim: true },
    accountNameEn: { type: String, trim: true, default: "" },
    partyType: {
      type: String,
      enum: ["NONE", "CUSTOMER", "SUPPLIER", "EMPLOYEE"],
      default: "NONE",
    },
    partyId: { type: mongoose.Schema.Types.ObjectId, default: null },
    partyName: { type: String, trim: true, default: "" },
    costCenterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CostCenter",
      default: null,
    },
    invoiceRef: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, maxlength: 300, default: "" },
    amount: decimalField,
    amountBase: decimalField,
  },
  { _id: false, toJSON: { getters: true }, toObject: { getters: true } }
);

const voucherSchema = new mongoose.Schema(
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
      index: true,
    },
    voucherNumber: {
      type: String,
      required: true,
      trim: true,
    },
    voucherType: {
      type: String,
      enum: VOUCHER_TYPES,
      required: true,
      index: true,
    },
    voucherDate: {
      type: Date,
      required: true,
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: "CASH",
      index: true,
    },
    treasuryAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TreasuryAccount",
      required: true,
    },
    targetTreasuryAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TreasuryAccount",
      default: null,
    },
    currency: { type: String, trim: true, uppercase: true, default: "EGP" },
    exchangeRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(1, 6),
      set: (v) => toDecimal128(v, 6),
      get: (v) => fromDecimal128(v, 6),
    },
    beneficiaryName: { type: String, trim: true, default: "" },
    beneficiaryBankName: { type: String, trim: true, default: "" },
    beneficiaryIban: { type: String, trim: true, uppercase: true, default: "" },
    bankReference: { type: String, trim: true, default: "" },
    checkNumber: { type: String, trim: true, default: "" },
    checkDueDate: { type: Date, default: null },
    checkBankName: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    attachments: [
      {
        name: { type: String, trim: true, default: "" },
        mimeType: { type: String, trim: true, default: "" },
        size: { type: Number, default: 0 },
        data: { type: String, default: "" },
      },
    ],
    lines: {
      type: [voucherLineSchema],
      default: [],
    },
    totalAmount: decimalField,
    totalAmountBase: decimalField,
    amountInWordsAr: { type: String, trim: true, default: "" },
    amountInWordsEn: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: ["DRAFT", "POSTED", "REVERSED"],
      default: "DRAFT",
      index: true,
    },
    journalEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    checkId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Check",
      default: null,
    },
    postedAt: { type: Date, default: null },
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    createdByName: { type: String, trim: true, default: "" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedByName: { type: String, trim: true, default: "" },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

voucherSchema.index({ companyId: 1, voucherNumber: 1 }, { unique: true });
voucherSchema.index({ companyId: 1, voucherType: 1, voucherDate: -1 });

voucherSchema.statics.VOUCHER_TYPES = VOUCHER_TYPES;
voucherSchema.statics.PAYMENT_METHODS = PAYMENT_METHODS;

module.exports = mongoose.model("Voucher", voucherSchema);
