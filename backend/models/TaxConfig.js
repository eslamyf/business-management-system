const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const taxConfigSchema = new mongoose.Schema(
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
    },
    nameAr: { type: String, required: true, trim: true },
    nameEn: { type: String, trim: true, default: "" },
    category: {
      type: String,
      enum: ["VAT", "SCHEDULE_TAX", "WITHHOLDING_TAX", "STAMP_DUTY", "OTHER"],
      required: true,
    },
    etaTaxType: { type: String, required: true, trim: true, uppercase: true },
    etaSubType: { type: String, required: true, trim: true },
    calcMode: {
      type: String,
      enum: ["PERCENTAGE", "FIXED"],
      default: "PERCENTAGE",
    },
    rate: { type: Number, required: true, min: 0, max: 100 },
    fixedAmount: { type: Number, default: 0, min: 0 },
    minThreshold: { type: Number, default: 0, min: 0 },
    effectiveFrom: { type: Date, default: () => new Date("2024-01-01T00:00:00Z") },
    isDefaultSales: { type: Boolean, default: false },
    isDefaultPurchase: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  baseSchemaOptions
);

taxConfigSchema.index({ companyId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model("TaxConfig", taxConfigSchema);
