const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const exchangeRateEntrySchema = new mongoose.Schema(
  {
    effectiveDate: { type: Date, required: true },
    rate: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      set: (v) => toDecimal128(v, 6),
      get: (v) => fromDecimal128(v, 6),
    },
    source: { type: String, trim: true, default: "MANUAL" },
  },
  { _id: false, toJSON: { getters: true }, toObject: { getters: true } }
);

const currencySchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 5,
    },
    nameAr: { type: String, required: true, trim: true },
    nameEn: { type: String, required: true, trim: true },
    symbol: { type: String, trim: true, default: "" },
    subUnitAr: { type: String, trim: true, default: "قرش" },
    subUnitEn: { type: String, trim: true, default: "Piaster" },
    decimalPlaces: { type: Number, min: 0, max: 6, default: 2 },
    isBase: { type: Boolean, default: false },
    exchangeRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(1, 6),
      set: (v) => toDecimal128(v, 6),
      get: (v) => fromDecimal128(v, 6),
    },
    rateHistory: { type: [exchangeRateEntrySchema], default: [] },
    isActive: { type: Boolean, default: true },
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

currencySchema.index({ companyId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model("Currency", currencySchema);
