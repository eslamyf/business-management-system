const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const decimalField = {
  type: mongoose.Schema.Types.Decimal128,
  default: () => toDecimal128(0, 2),
  set: (v) => toDecimal128(v, 2),
  get: (v) => fromDecimal128(v, 2),
};

const batchSchema = new mongoose.Schema(
  {
    batchNumber: { type: String, trim: true, required: true },
    expiryDate: { type: Date, default: null },
    quantity: { type: Number, required: true, min: 0 },
    unitCost: decimalField,
  },
  { _id: false, toJSON: { getters: true }, toObject: { getters: true } }
);

const stockBalanceSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    warehouseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Warehouse",
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    quantityOnHand: { type: Number, default: 0 },
    averageCost: decimalField,
    totalValue: decimalField,
    batches: { type: [batchSchema], default: [] },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

stockBalanceSchema.index({ companyId: 1, warehouseId: 1, productId: 1 }, { unique: true });

module.exports = mongoose.model("StockBalance", stockBalanceSchema);
