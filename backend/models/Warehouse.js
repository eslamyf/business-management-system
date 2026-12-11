const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const warehouseSchema = new mongoose.Schema(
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
    nameAr: { type: String, required: true, trim: true },
    nameEn: { type: String, trim: true, default: "" },
    location: { type: String, trim: true, default: "" },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  baseSchemaOptions
);

warehouseSchema.index({ companyId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model("Warehouse", warehouseSchema);
