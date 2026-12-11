const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const costCenterSchema = new mongoose.Schema(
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
      required: [true, "Cost center Arabic name is required"],
      trim: true,
      maxlength: 120,
    },
    nameEn: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    parentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CostCenter",
      default: null,
    },
    isActive: { type: Boolean, default: true },
  },
  baseSchemaOptions
);

costCenterSchema.index({ companyId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model("CostCenter", costCenterSchema);
