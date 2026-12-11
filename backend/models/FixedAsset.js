const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const decimalField = {
  type: mongoose.Schema.Types.Decimal128,
  default: () => toDecimal128(0, 2),
  set: (v) => toDecimal128(v, 2),
  get: (v) => fromDecimal128(v, 2),
};

const fixedAssetSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true },
    assetCode: { type: String, required: true, trim: true, uppercase: true },
    nameAr: { type: String, required: true, trim: true },
    nameEn: { type: String, trim: true, default: "" },
    category: {
      type: String,
      enum: ["BUILDINGS", "MACHINERY", "VEHICLES", "FURNITURE_IT"],
      default: "MACHINERY",
    },
    acquisitionDate: { type: Date, required: true },
    acquisitionCost: decimalField,
    salvageValue: decimalField,
    usefulLifeMonths: { type: Number, required: true, min: 1 },
    depreciationMethod: {
      type: String,
      enum: ["STRAIGHT_LINE", "DECLINING_BALANCE"],
      default: "STRAIGHT_LINE",
    },
    accumulatedDepreciation: decimalField,
    netBookValue: decimalField,
    assetAccountId: { type: mongoose.Schema.Types.ObjectId, ref: "Account", default: null },
    location: { type: String, trim: true, default: "" },
    custodianName: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: ["ACTIVE", "FULLY_DEPRECIATED", "DISPOSED"],
      default: "ACTIVE",
      index: true,
    },
    disposalDate: { type: Date, default: null },
    disposalProceeds: decimalField,
    disposalGainLoss: decimalField,
    depreciationHistory: [
      {
        year: Number,
        month: Number,
        amount: decimalField,
        journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: "JournalEntry" },
      },
    ],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

fixedAssetSchema.index({ companyId: 1, assetCode: 1 }, { unique: true });

module.exports = mongoose.model("FixedAsset", fixedAssetSchema);
