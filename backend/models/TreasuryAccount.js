const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const treasuryAccountSchema = new mongoose.Schema(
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
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    nameAr: {
      type: String,
      required: [true, "Treasury account Arabic name is required"],
      trim: true,
      maxlength: 140,
    },
    nameEn: {
      type: String,
      trim: true,
      maxlength: 140,
      default: "",
    },
    type: {
      type: String,
      enum: ["CASH", "BANK", "WALLET", "POS_TERMINAL"],
      required: true,
    },
    glAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },
    bankName: { type: String, trim: true, default: "" },
    bankBranch: { type: String, trim: true, default: "" },
    accountNumber: { type: String, trim: true, default: "" },
    iban: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
      validate: {
        validator(v) {
          return !v || /^EG\d{27}$/.test(v.replace(/\s+/g, ""));
        },
        message: "Egyptian IBAN must start with EG followed by 27 digits",
      },
    },
    swiftCode: { type: String, trim: true, uppercase: true, default: "" },
    currency: { type: String, trim: true, uppercase: true, default: "EGP" },
    cashLimit: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0, 2),
      set: (v) => toDecimal128(v, 2),
      get: (v) => fromDecimal128(v, 2),
    },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

treasuryAccountSchema.index({ companyId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model("TreasuryAccount", treasuryAccountSchema);
