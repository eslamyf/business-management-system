const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const PURCHASE_DOC_TYPES = ["PR", "PO", "GRN", "SUPPLIER_INVOICE", "PURCHASE_RETURN"];

const decimalField = {
  type: mongoose.Schema.Types.Decimal128,
  default: () => toDecimal128(0, 2),
  set: (v) => toDecimal128(v, 2),
  get: (v) => fromDecimal128(v, 2),
};

const purchaseLineSchema = new mongoose.Schema(
  {
    lineNo: { type: Number, required: true, min: 1 },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null },
    expenseAccountId: { type: mongoose.Schema.Types.ObjectId, ref: "Account", default: null },
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0.0001 },
    unitCost: decimalField,
    grossAmount: decimalField,
    landedCostAllocated: decimalField,
    effectiveUnitCost: decimalField,
    vatRate: { type: Number, default: 14, min: 0, max: 100 },
    vatAmount: decimalField,
    whtRate: { type: Number, default: 0, min: 0, max: 20 },
    whtAmount: decimalField,
    lineTotal: decimalField,
  },
  { _id: false, toJSON: { getters: true }, toObject: { getters: true } }
);

const landedCostSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["SHIPPING", "CUSTOMS", "INSURANCE", "CLEARANCE", "OTHER"],
      default: "SHIPPING",
    },
    description: { type: String, trim: true, default: "" },
    amount: decimalField,
  },
  { _id: false, toJSON: { getters: true }, toObject: { getters: true } }
);

const purchaseDocumentSchema = new mongoose.Schema(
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
      enum: PURCHASE_DOC_TYPES,
      required: true,
      index: true,
    },
    documentNumber: { type: String, required: true, trim: true },
    documentDate: { type: Date, required: true, index: true },
    dueDate: { type: Date, default: null },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: "Supplier", default: null, index: true },
    supplierName: { type: String, required: true, trim: true },
    supplierTaxNumber: { type: String, trim: true, default: "" },
    supplierInvoiceRef: { type: String, trim: true, default: "" },
    purchaseOrderId: { type: mongoose.Schema.Types.ObjectId, ref: "PurchaseDocument", default: null },
    grnId: { type: mongoose.Schema.Types.ObjectId, ref: "PurchaseDocument", default: null },
    currency: { type: String, trim: true, uppercase: true, default: "EGP" },
    exchangeRate: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(1, 6),
      set: (v) => toDecimal128(v, 6),
      get: (v) => fromDecimal128(v, 6),
    },
    paymentType: {
      type: String,
      enum: ["CREDIT", "CASH", "BANK_TRANSFER", "LC"],
      default: "CREDIT",
    },
    lines: {
      type: [purchaseLineSchema],
      validate: {
        validator(v) {
          return Array.isArray(v) && v.length >= 1;
        },
        message: "Purchase document must have at least one line",
      },
    },
    landedCosts: { type: [landedCostSchema], default: [] },
    subtotal: decimalField,
    landedCostTotal: decimalField,
    vatInputTotal: decimalField,
    whtTotal: decimalField,
    netPayableToSupplier: decimalField,
    totalCostCapitalized: decimalField,
    threeWayMatchStatus: {
      type: String,
      enum: ["NOT_APPLICABLE", "MATCHED", "MISMATCHED"],
      default: "NOT_APPLICABLE",
    },
    threeWayMatchNotes: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: ["DRAFT", "POSTED", "PARTIALLY_PAID", "PAID", "CANCELLED"],
      default: "DRAFT",
      index: true,
    },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: "JournalEntry", default: null },
    amountInWordsAr: { type: String, trim: true, default: "" },
    amountInWordsEn: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

purchaseDocumentSchema.index({ companyId: 1, documentNumber: 1 }, { unique: true });
purchaseDocumentSchema.index({ companyId: 1, documentType: 1, documentDate: -1 });

purchaseDocumentSchema.statics.PURCHASE_DOC_TYPES = PURCHASE_DOC_TYPES;

module.exports = mongoose.model("PurchaseDocument", purchaseDocumentSchema);
