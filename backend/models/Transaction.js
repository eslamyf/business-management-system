const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const transactionSchema = new mongoose.Schema(
  {
    referenceId: {
      type: String,
      required: true,
    },
    referenceType: {
      type: String,
      enum: ["SALE", "PURCHASE", "EXPENSE", "SALE_RETURN"],
      required: true,
    },
    type: {
      type: String,
      enum: ["IN", "OUT"],
      required: true,
    },
    category: {
      type: String,
      trim: true,
      default: "GENERAL",
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    description: {
      type: String,
      trim: true,
      default: "",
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

transactionSchema.index({ referenceId: 1, referenceType: 1 });
transactionSchema.index({ date: -1 });

module.exports = mongoose.model("Transaction", transactionSchema);
