const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const customerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Customer name is required"],
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, "Customer email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 160,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please enter a valid email"],
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: "",
    },
    address: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    orders: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
    customerType: {
      type: String,
      enum: ["B2B", "B2C", "B2G", "FOREIGN"],
      default: "B2C",
    },
    taxRegistrationNumber: { type: String, trim: true, default: "" },
    commercialRegister: { type: String, trim: true, default: "" },
    nationalId: { type: String, trim: true, default: "" },
    governorate: { type: String, trim: true, default: "القاهرة" },
    city: { type: String, trim: true, default: "" },
    district: { type: String, trim: true, default: "" },
    street: { type: String, trim: true, default: "" },
    buildingNumber: { type: String, trim: true, default: "" },
    creditLimit: { type: Number, min: 0, default: 0 },
    paymentTermsDays: { type: Number, min: 0, default: 0 },
    salesRepName: { type: String, trim: true, default: "" },
    isSuspended: { type: Boolean, default: false },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  baseSchemaOptions
);

customerSchema.index({ name: 1 });
customerSchema.index({ status: 1 });

module.exports = mongoose.model("Customer", customerSchema);
