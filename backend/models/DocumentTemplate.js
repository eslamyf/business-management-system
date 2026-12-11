const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const documentTemplateSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
    docType: {
      type: String,
      enum: ["TAX_INVOICE", "PAYMENT_VOUCHER", "RECEIPT_VOUCHER", "QUOTATION", "PAYSLIP"],
      required: true,
    },
    nameAr: { type: String, required: true, trim: true },
    primaryColor: { type: String, trim: true, default: "#1e3a8a" },
    headerNote: { type: String, trim: true, default: "" },
    footerNote: { type: String, trim: true, default: "شكرًا لتعاملكم معنا — NEXORA ERP" },
    showQr: { type: Boolean, default: true },
    showTafqeet: { type: Boolean, default: true },
    showEnglish: { type: Boolean, default: true },
    showSignatures: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  baseSchemaOptions
);

documentTemplateSchema.index({ companyId: 1, docType: 1 }, { unique: true });

module.exports = mongoose.model("DocumentTemplate", documentTemplateSchema);
