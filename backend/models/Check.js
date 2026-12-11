const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const CHECK_STATUSES = [
  "UNDER_COLLECTION", // شيك وارد تحت التحصيل
  "DEPOSITED",        // شيك وارد مودع بالبنك
  "COLLECTED",        // شيك وارد محصّل
  "ENDORSED",         // شيك وارد مظهّر لمورد/طرف آخر
  "ISSUED",           // شيك صادر مستحق الدفع
  "CLEARED",          // شيك صادر مصروف من البنك
  "BOUNCED",          // شيك مرتد (مرفوض)
];

const decimalField = {
  type: mongoose.Schema.Types.Decimal128,
  default: () => toDecimal128(0, 2),
  set: (v) => toDecimal128(v, 2),
  get: (v) => fromDecimal128(v, 2),
};

const checkHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: CHECK_STATUSES, required: true },
    date: { type: Date, default: Date.now },
    note: { type: String, trim: true, default: "" },
    journalEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { _id: false }
);

const checkSchema = new mongoose.Schema(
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
    direction: {
      type: String,
      enum: ["INCOMING", "OUTGOING"],
      required: true,
      index: true,
    },
    checkNumber: {
      type: String,
      required: [true, "Check number is required"],
      trim: true,
    },
    bankName: { type: String, trim: true, default: "" },
    drawerName: { type: String, trim: true, default: "" },
    beneficiaryName: { type: String, trim: true, default: "" },
    issueDate: { type: Date, required: true },
    dueDate: { type: Date, required: true, index: true },
    currency: { type: String, trim: true, uppercase: true, default: "EGP" },
    exchangeRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(1, 6),
      set: (v) => toDecimal128(v, 6),
      get: (v) => fromDecimal128(v, 6),
    },
    amount: decimalField,
    amountBase: decimalField,
    partyType: {
      type: String,
      enum: ["NONE", "CUSTOMER", "SUPPLIER", "EMPLOYEE"],
      default: "NONE",
    },
    partyId: { type: mongoose.Schema.Types.ObjectId, default: null },
    partyName: { type: String, trim: true, default: "" },
    treasuryAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TreasuryAccount",
      default: null,
    },
    voucherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Voucher",
      default: null,
    },
    endorsedToName: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: CHECK_STATUSES,
      required: true,
      index: true,
    },
    history: {
      type: [checkHistorySchema],
      default: [],
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

checkSchema.index({ companyId: 1, direction: 1, status: 1, dueDate: 1 });
checkSchema.index({ companyId: 1, checkNumber: 1, bankName: 1 });

checkSchema.statics.CHECK_STATUSES = CHECK_STATUSES;

module.exports = mongoose.model("Check", checkSchema);
