const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const branchSchema = new mongoose.Schema(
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
    nameAr: {
      type: String,
      required: [true, "Branch Arabic name is required"],
      trim: true,
      maxlength: 120,
    },
    nameEn: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    etaBranchId: { type: String, trim: true, default: "0" },
    governorate: { type: String, trim: true, default: "القاهرة" },
    city: { type: String, trim: true, default: "" },
    address: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    isMain: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  baseSchemaOptions
);

branchSchema.index({ companyId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model("Branch", branchSchema);
