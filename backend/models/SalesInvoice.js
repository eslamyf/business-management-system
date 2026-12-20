const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const DOCUMENT_TYPES = [
  "QUOTATION",
  "SALES_ORDER",
  "DELIVERY_NOTE",
  "TAX_INVOICE",
  "SERVICE_INVOICE",
  "POS_RECEIPT",
  "CREDIT_NOTE",
  "DEBIT_NOTE",
];

const decimalField = {
  type: mongoose.Schema.Types.Decimal128,
  default: () => toDecimal128(0, 2),
  set: (v) => toDecimal128(v, 2),
  get: (v) => fromDecimal128(v, 2),
};

const salesLineSchema = new mongoose.Schema(
  {
    lineNo: { type: Number, required: true, min: 1 },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null },
    itemCode: { type: String, trim: true, default: "" },
    etaItemCode: { type: String, trim: true, default: "" },
    description: { type: String, required: true, trim: true },
    unitCode: { type: String, trim: true, uppercase: true, default: "EA" },
    unitNameAr: { type: String, trim: true, default: "قطعة" },
    quantity: { type: Number, required: true, min: 0.0001 },
    bonusQuantity: { type: Number, default: 0, min: 0 },
    unitPrice: decimalField,
    discountRate: { type: Number, default: 0, min: 0, max: 100 },
    discountAmount: decimalField,
    grossAmount: decimalField,
    taxableAmount: decimalField,
    vatRate: { type: Number, default: 14, min: 0, max: 100 },
    vatAmount: decimalField,
    scheduleTaxAmount: decimalField,
    lineTotal: decimalField,
    unitCost: decimalField,
    cogsAmount: decimalField,
  },
  { _id: false, toJSON: { getters: true }, toObject: { getters: true } }
);

const salesInvoiceSchema = new mongoose.Schema(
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
    warehouseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Warehouse",
      default: null,
    },
    documentType: {
      type: String,
      enum: DOCUMENT_TYPES,
      required: true,
      index: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
    },
    invoiceDate: {
      type: Date,
      required: true,
      index: true,
    },
    dueDate: { type: Date, default: null },
    source: {
      type: String,
      enum: ["MANUAL", "POS", "ECOMMERCE", "API"],
      default: "MANUAL",
    },
    paymentType: {
      type: String,
      enum: ["CASH", "CREDIT", "BANK_TRANSFER", "VISA", "INSTAPAY", "WALLET", "FAWRY", "MIXED"],
      default: "CREDIT",
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null,
      index: true,
    },
    customerName: { type: String, required: true, trim: true },
    customerType: {
      type: String,
      enum: ["B2B", "B2C", "B2G", "FOREIGN"],
      default: "B2C",
    },
    customerTaxNumber: { type: String, trim: true, default: "" },
    customerNationalId: { type: String, trim: true, default: "" },
    customerAddress: { type: String, trim: true, default: "" },
    salesRepName: { type: String, trim: true, default: "" },
    cashierName: { type: String, trim: true, default: "" },
    ecommerceOrderRef: { type: String, trim: true, default: "" },
    sourceDocumentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesInvoice",
      default: null,
    },
    originalInvoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SalesInvoice",
      default: null,
    },
    currency: { type: String, trim: true, uppercase: true, default: "EGP" },
    exchangeRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(1, 6),
      set: (v) => toDecimal128(v, 6),
      get: (v) => fromDecimal128(v, 6),
    },
    lines: {
      type: [salesLineSchema],
      validate: {
        validator(v) {
          return Array.isArray(v) && v.length >= 1;
        },
        message: "Document must contain at least one line",
      },
    },
    subtotal: decimalField,
    discountTotal: decimalField,
    taxableTotal: decimalField,
    vatTotal: decimalField,
    scheduleTaxTotal: decimalField,
    grandTotal: decimalField,
    grandTotalBase: decimalField,
    paidAmount: decimalField,
    balanceDue: decimalField,
    totalCogs: decimalField,
    amountInWordsAr: { type: String, trim: true, default: "" },
    amountInWordsEn: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    shiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PosShift",
      default: null,
      index: true,
    },
    attachments: [
      {
        name: { type: String, trim: true, default: "" },
        mimeType: { type: String, trim: true, default: "" },
        size: { type: Number, default: 0 },
        data: { type: String, default: "" },
      },
    ],
    status: {
      type: String,
      enum: ["DRAFT", "POSTED", "PARTIALLY_PAID", "PAID", "CONVERTED", "CANCELLED"],
      default: "DRAFT",
      index: true,
    },
    etaStatus: {
      type: String,
      enum: ["NOT_SUBMITTED", "SUBMITTED", "VALID", "INVALID", "REJECTED", "CANCELLED"],
      default: "NOT_SUBMITTED",
      index: true,
    },
    etaUuid: { type: String, trim: true, default: "" },
    etaSubmissionId: { type: String, trim: true, default: "" },
    etaErrors: { type: [String], default: [] },
    journalEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    cogsJournalEntryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    createdByName: { type: String, trim: true, default: "" },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

salesInvoiceSchema.index({ companyId: 1, invoiceNumber: 1 }, { unique: true });
salesInvoiceSchema.index({ companyId: 1, documentType: 1, invoiceDate: -1 });
salesInvoiceSchema.index({ companyId: 1, invoiceDate: -1, createdAt: -1 });
salesInvoiceSchema.index({ companyId: 1, documentType: 1, etaStatus: 1 });
salesInvoiceSchema.index({ companyId: 1, etaStatus: 1 });

salesInvoiceSchema.statics.DOCUMENT_TYPES = DOCUMENT_TYPES;

module.exports = mongoose.model("SalesInvoice", salesInvoiceSchema);
