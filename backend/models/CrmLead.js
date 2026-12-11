const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const crmLeadSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
    title: { type: String, required: true, trim: true },
    contactName: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    source: {
      type: String,
      enum: ["WEBSITE", "WHATSAPP", "REFERRAL", "CALL", "SOCIAL", "OTHER"],
      default: "CALL",
    },
    stage: {
      type: String,
      enum: ["NEW", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "WON", "LOST"],
      default: "NEW",
      index: true,
    },
    estimatedValue: { type: Number, default: 0, min: 0 },
    assignedTo: { type: String, trim: true, default: "" },
    nextTaskDate: { type: Date, default: null },
    nextTaskNote: { type: String, trim: true, default: "" },
    convertedCustomerId: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  baseSchemaOptions
);

crmLeadSchema.index({ companyId: 1, stage: 1, createdAt: -1 });

module.exports = mongoose.model("CrmLead", crmLeadSchema);
