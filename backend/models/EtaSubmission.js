const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const etaSubmissionSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    salesInvoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesInvoice",
      required: true,
      index: true,
    },
    invoiceNumber: { type: String, required: true, trim: true },
    documentType: {
      type: String,
      enum: ["I", "C", "D", "R"], // Invoice, Credit Note, Debit Note, e-Receipt
      default: "I",
    },
    environment: {
      type: String,
      enum: ["PREPROD", "PRODUCTION"],
      default: "PREPROD",
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["QUEUED", "SUBMITTED", "VALID", "INVALID", "REJECTED", "CANCELLED"],
      default: "QUEUED",
      index: true,
    },
    submissionId: { type: String, trim: true, default: "" },
    etaUuid: { type: String, trim: true, default: "", index: true },
    longId: { type: String, trim: true, default: "" },
    publicVerificationUrl: { type: String, trim: true, default: "" },
    signatureValue: { type: String, default: "" },
    payloadSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
    validationErrors: { type: [String], default: [] },
    retryCount: { type: Number, default: 0 },
    lastAttemptAt: { type: Date, default: Date.now },
    cancelledAt: { type: Date, default: null },
    cancellationReason: { type: String, trim: true, default: "" },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  baseSchemaOptions
);

etaSubmissionSchema.index({ companyId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model("EtaSubmission", etaSubmissionSchema);
