const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const addressSchema = new mongoose.Schema(
  {
    countryCode: { type: String, trim: true, uppercase: true, default: "EG" },
    governorate: { type: String, trim: true, default: "القاهرة" },
    city: { type: String, trim: true, default: "" },
    district: { type: String, trim: true, default: "" },
    street: { type: String, trim: true, default: "" },
    buildingNumber: { type: String, trim: true, default: "" },
    postalCode: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const companySchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    nameAr: {
      type: String,
      required: [true, "Arabic company name is required"],
      trim: true,
      maxlength: 160,
    },
    nameEn: {
      type: String,
      trim: true,
      maxlength: 160,
      default: "",
    },
    taxRegistrationNumber: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator(v) {
          return !v || /^\d{9}$/.test(v);
        },
        message: "Egyptian Tax Registration Number must be exactly 9 digits",
      },
    },
    commercialRegister: { type: String, trim: true, default: "" },
    taxCardNumber: { type: String, trim: true, default: "" },
    etaActivityCode: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    address: { type: addressSchema, default: () => ({}) },
    baseCurrency: { type: String, trim: true, uppercase: true, default: "EGP" },
    fiscalYearStartMonth: { type: Number, min: 1, max: 12, default: 1 },
    inventoryValuationMethod: {
      type: String,
      enum: ["WEIGHTED_AVERAGE", "FIFO"],
      default: "WEIGHTED_AVERAGE",
    },
    allowNegativeStock: { type: Boolean, default: false },
    enabledModules: {
      pos: { type: Boolean, default: true },
      contracting: { type: Boolean, default: true },
      fixedAssets: { type: Boolean, default: true },
      hr: { type: Boolean, default: true },
      crm: { type: Boolean, default: true },
      gold: { type: Boolean, default: false },
    },
    logoUrl: { type: String, trim: true, default: "" },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  baseSchemaOptions
);

companySchema.index({ isDefault: 1 });

module.exports = mongoose.model("Company", companySchema);
