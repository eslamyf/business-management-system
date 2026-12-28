const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const representativeSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    nameAr: { type: String, required: true, trim: true },
    nameEn: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    linkedCustomerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Customer" }],
    linkedCashierIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    linkedAccountIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Account" }],
    isActive: { type: Boolean, default: true },
  },
  baseSchemaOptions
);

representativeSchema.index({ companyId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model("Representative", representativeSchema);
