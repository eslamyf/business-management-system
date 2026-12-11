const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const supplierSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    code: { type: String, required: true, trim: true, uppercase: true },
    nameAr: { type: String, required: [true, "Supplier Arabic name is required"], trim: true },
    nameEn: { type: String, trim: true, default: "" },
    taxRegistrationNumber: {
      type: String,
      trim: true,
      default: "",
      validate: {
        validator(v) {
          return !v || /^\d{9}$/.test(v);
        },
        message: "Supplier Tax Registration Number must be 9 digits",
      },
    },
    commercialRegister: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    address: { type: String, trim: true, default: "" },
    bankName: { type: String, trim: true, default: "" },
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
    defaultWhtRate: { type: Number, min: 0, max: 20, default: 1 },
    paymentTermsDays: { type: Number, min: 0, default: 30 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  baseSchemaOptions
);

supplierSchema.index({ companyId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model("Supplier", supplierSchema);
