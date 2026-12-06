const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const settingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: "default",
    },
    companyName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "هايبر الرائد",
    },
    companyNameEn: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "HYPER ELRAED",
    },
    slogan: {
      type: String,
      trim: true,
      maxlength: 160,
      default: "جودة .. توفير .. دائماً",
    },
    currency: {
      type: String,
      enum: ["EGP", "USD", "SAR", "EUR"],
      default: "EGP",
    },
    lowStockThreshold: {
      type: Number,
      min: 0,
      max: 10000,
      default: 5,
    },
    taxRate: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  baseSchemaOptions
);

module.exports = mongoose.model("Setting", settingSchema);
