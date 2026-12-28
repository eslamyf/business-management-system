const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
      maxlength: 120,
    },
    itemType: {
      type: String,
      enum: ["service", "stock"],
      default: "stock",
    },
    category: {
      type: String,
      required: true,
      trim: true,
      default: "Electronics",
      maxlength: 60,
    },
    price: {
      type: Number,
      required: [true, "Product price is required"],
      min: [0, "Price cannot be negative"],
    },
    purchasePrice: {
      type: Number,
      min: [0, "Purchase price cannot be negative"],
      default: 0,
    },
    stock: {
      type: Number,
      required: true,
      default: 0,
      min: [0, "Stock cannot be negative"],
    },
    minStock: {
      type: Number,
      default: 5,
      min: 0,
    },
    sku: { type: String, trim: true, default: "" },
    barcode: { type: String, trim: true, default: "" },
    unitCode: { type: String, trim: true, uppercase: true, default: "EA" },
    unitNameAr: { type: String, trim: true, default: "قطعة" },
    etaCodeType: { type: String, enum: ["EGS", "GS1"], default: "EGS" },
    etaItemCode: { type: String, trim: true, default: "" },
    taxable: { type: Boolean, default: true },
    vatRate: { type: Number, min: 0, max: 100, default: 14 },
    averageCost: { type: Number, min: 0, default: 0 },
    imageUrl: { type: String, trim: true, default: "" },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  baseSchemaOptions
);

productSchema.index({ name: 1 });
productSchema.index({ category: 1 });
productSchema.index({ stock: 1 });
productSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Product", productSchema);
