const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const saleSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },
    customer: {
      type: String,
      required: true,
      trim: true,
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
      min: 0,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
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
    attachments: [
      {
        name: { type: String, trim: true, default: "" },
        mimeType: { type: String, trim: true, default: "" },
        size: { type: Number, default: 0 },
        data: { type: String, default: "" },
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  baseSchemaOptions
);

saleSchema.index({ date: -1 });
saleSchema.index({ customerId: 1, createdAt: -1 });
saleSchema.index({ productId: 1 });

module.exports = mongoose.model("Sale", saleSchema);
