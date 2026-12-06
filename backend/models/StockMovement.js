const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const stockMovementSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["IN", "OUT", "ADJUSTMENT"],
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    stockBefore: {
      type: Number,
      required: true,
      min: 0,
    },
    stockAfter: {
      type: Number,
      required: true,
      min: 0,
    },
    referenceId: {
      type: String,
      default: "",
    },
    referenceType: {
      type: String,
      enum: ["SALE", "PURCHASE", "ADJUSTMENT", "SALE_RETURN"],
      required: true,
    },
    date: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  baseSchemaOptions
);

stockMovementSchema.index({ date: -1 });
stockMovementSchema.index({ productId: 1 });
stockMovementSchema.index({ type: 1 });

module.exports = mongoose.model("StockMovement", stockMovementSchema);
