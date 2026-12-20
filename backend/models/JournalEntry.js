const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const {
  toDecimal128,
  fromDecimal128,
  toMinorUnits,
  fromMinorUnits,
} = require("../utils/decimal");

const ENTRY_TYPES = [
  "MANUAL",
  "OPENING",
  "ADJUSTMENT",
  "CLOSING",
  "REVERSAL",
  "AUTO_SALE",
  "AUTO_SALE_RETURN",
  "AUTO_PURCHASE",
  "AUTO_PURCHASE_RETURN",
  "AUTO_RECEIPT_VOUCHER",
  "AUTO_PAYMENT_VOUCHER",
  "AUTO_CHECK",
  "AUTO_EXPENSE",
  "AUTO_PAYROLL",
  "AUTO_DEPRECIATION",
  "AUTO_PROJECT_BILLING",
];

const ENTRY_STATUSES = ["DRAFT", "POSTED", "REVERSED", "LOCKED"];

const decimalField = {
  type: mongoose.Schema.Types.Decimal128,
  default: () => toDecimal128(0, 2),
  set: (v) => toDecimal128(v, 2),
  get: (v) => fromDecimal128(v, 2),
};

const journalLineSchema = new mongoose.Schema(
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
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      default: null,
    },
    description: { type: String, trim: true, maxlength: 300, default: "" },
    debit: decimalField,
    credit: decimalField,
    debitBase: decimalField,
    creditBase: decimalField,
  },
  { _id: false, toJSON: { getters: true }, toObject: { getters: true } }
);

const journalEntrySchema = new mongoose.Schema(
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
    entryNumber: {
      type: String,
      required: true,
      trim: true,
    },
    entryDate: {
      type: Date,
      required: true,
      index: true,
    },
    fiscalYearId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FiscalYear",
      required: true,
    },
    periodNumber: {
      type: Number,
      required: true,
      min: 1,
      max: 13,
    },
    entryType: {
      type: String,
      enum: ENTRY_TYPES,
      default: "MANUAL",
    },
    status: {
      type: String,
      enum: ENTRY_STATUSES,
      default: "DRAFT",
      index: true,
    },
    referenceType: { type: String, trim: true, default: "" },
    referenceId: { type: String, trim: true, default: "" },
    referenceNumber: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    currency: { type: String, trim: true, uppercase: true, default: "EGP" },
    exchangeRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(1, 6),
      set: (v) => toDecimal128(v, 6),
      get: (v) => fromDecimal128(v, 6),
    },
    lines: {
      type: [journalLineSchema],
      validate: {
        validator(lines) {
          return Array.isArray(lines) && lines.length >= 2;
        },
        message: "Journal entry must contain at least 2 lines",
      },
    },
    totalDebit: decimalField,
    totalCredit: decimalField,
    totalDebitBase: decimalField,
    totalCreditBase: decimalField,
    attachments: [
      {
        name: { type: String, trim: true },
        url: { type: String, trim: true },
        mimeType: { type: String, trim: true },
      },
    ],
    reversedEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    reversalEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    reversalReason: { type: String, trim: true, default: "" },
    postedAt: { type: Date, default: null },
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  {
    ...baseSchemaOptions,
    toJSON: {
      ...baseSchemaOptions.toJSON,
      getters: true,
    },
    toObject: {
      ...baseSchemaOptions.toObject,
      getters: true,
    },
  }
);

journalEntrySchema.index({ companyId: 1, entryNumber: 1 }, { unique: true });
journalEntrySchema.index({ companyId: 1, entryDate: -1, createdAt: -1 });
journalEntrySchema.index({ companyId: 1, entryDate: -1 });
journalEntrySchema.index({ companyId: 1, status: 1, entryDate: -1 });
journalEntrySchema.index({ companyId: 1, "lines.accountId": 1, entryDate: 1 });
journalEntrySchema.index({ companyId: 1, referenceType: 1, referenceId: 1 });

/**
 * Server-side accounting invariant:
 * - No negative debit/credit
 * - A single line cannot have both debit > 0 and credit > 0
 * - Totals are recomputed in exact minor units (no floats)
 * - POSTED / LOCKED entries MUST be strictly balanced (debit === credit > 0)
 */
journalEntrySchema.pre("validate", function validateBalance(next) {
  let debitUnits = 0n;
  let creditUnits = 0n;
  let debitBaseUnits = 0n;
  let creditBaseUnits = 0n;

  for (const line of this.lines || []) {
    const d = toMinorUnits(line.debit ?? 0, 2);
    const c = toMinorUnits(line.credit ?? 0, 2);
    const dBase = toMinorUnits(line.debitBase ?? line.debit ?? 0, 2);
    const cBase = toMinorUnits(line.creditBase ?? line.credit ?? 0, 2);

    if (d < 0n || c < 0n || dBase < 0n || cBase < 0n) {
      return next(new Error("Journal line amounts cannot be negative"));
    }
    if (d > 0n && c > 0n) {
      return next(new Error(`Line ${line.lineNo}: cannot have both debit and credit`));
    }
    debitUnits += d;
    creditUnits += c;
    debitBaseUnits += dBase;
    creditBaseUnits += cBase;
  }

  this.totalDebit = fromMinorUnits(debitUnits, 2);
  this.totalCredit = fromMinorUnits(creditUnits, 2);
  this.totalDebitBase = fromMinorUnits(debitBaseUnits, 2);
  this.totalCreditBase = fromMinorUnits(creditBaseUnits, 2);

  if (this.status === "POSTED" || this.status === "LOCKED") {
    if (debitUnits <= 0n) {
      return next(new Error("Posted journal entry total must be greater than zero"));
    }
    if (debitUnits !== creditUnits || debitBaseUnits !== creditBaseUnits) {
      const diff = fromMinorUnits(debitBaseUnits - creditBaseUnits, 2);
      return next(
        new Error(`Journal entry is not balanced (difference: ${diff})`)
      );
    }
  }

  return next();
});

journalEntrySchema.statics.ENTRY_TYPES = ENTRY_TYPES;
journalEntrySchema.statics.ENTRY_STATUSES = ENTRY_STATUSES;

module.exports = mongoose.model("JournalEntry", journalEntrySchema);
