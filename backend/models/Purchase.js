const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const purchaseSchema = new mongoose.Schema(
  {
    supplier: {
      type: String,
      required: [true, "Supplier name is required"],
      trim: true,
      maxlength: 120,
    },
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
    description: {
      type: String,
      trim: true,
      default: "",
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0.01,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    status: {
      type: String,
      enum: ["Paid", "Pending"],
      default: "Paid",
    },
    date: {
      type: String,
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  baseSchemaOptions
);

purchaseSchema.index({ date: -1 });
purchaseSchema.index({ productId: 1 });

module.exports = mongoose.model("Purchase", purchaseSchema);
