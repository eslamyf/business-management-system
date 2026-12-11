const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");
const { toDecimal128, fromDecimal128 } = require("../utils/decimal");

const stockTransferSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    transferNumber: { type: String, required: true, trim: true },
    fromWarehouseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Warehouse",
      required: true,
    },
    toWarehouseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Warehouse",
      required: true,
    },
    transferDate: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ["IN_TRANSIT", "RECEIVED"],
      default: "IN_TRANSIT",
    },
    items: [
      {
        productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
        productName: { type: String, trim: true, default: "" },
        quantity: { type: Number, required: true, min: 0.0001 },
        unitCost: {
          type: mongoose.Schema.Types.Decimal128,
          default: () => toDecimal128(0, 2),
          set: (v) => toDecimal128(v, 2),
          get: (v) => fromDecimal128(v, 2),
        },
      },
    ],
    notes: { type: String, trim: true, default: "" },
    receivedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  {
    ...baseSchemaOptions,
    toJSON: { ...baseSchemaOptions.toJSON, getters: true },
    toObject: { ...baseSchemaOptions.toObject, getters: true },
  }
);

stockTransferSchema.index({ companyId: 1, transferNumber: 1 }, { unique: true });

module.exports = mongoose.model("StockTransfer", stockTransferSchema);
