const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const ACCOUNT_TYPES = ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"];

function defaultNormalBalance(type) {
  return type === "ASSET" || type === "EXPENSE" ? "DEBIT" : "CREDIT";
}

const accountSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    code: {
      type: String,
      required: [true, "Account code is required"],
      trim: true,
    },
    nameAr: {
      type: String,
      required: [true, "Arabic account name is required"],
      trim: true,
      maxlength: 160,
    },
    nameEn: {
      type: String,
      trim: true,
      maxlength: 160,
      default: "",
    },
    type: {
      type: String,
      enum: ACCOUNT_TYPES,
      required: true,
    },
    normalBalance: {
      type: String,
      enum: ["DEBIT", "CREDIT"],
      default() {
        return defaultNormalBalance(this.type);
      },
    },
    parentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      default: null,
    },
    parentCode: {
      type: String,
      trim: true,
      default: null,
    },
    level: {
      type: Number,
      min: 1,
      max: 10,
      default: 1,
    },
    isPostable: {
      type: Boolean,
      default: true,
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: "EGP",
    },
    systemRole: {
      type: String,
      trim: true,
      default: null,
    },
    subledgerType: {
      type: String,
      enum: ["NONE", "CUSTOMER", "SUPPLIER", "EMPLOYEE", "BANK", "CASH", "FIXED_ASSET", "PROJECT"],
      default: "NONE",
    },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    notes: { type: String, trim: true, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  baseSchemaOptions
);

accountSchema.index({ companyId: 1, code: 1 }, { unique: true });
accountSchema.index({ companyId: 1, parentId: 1 });
accountSchema.index({ companyId: 1, type: 1, isPostable: 1 });
accountSchema.index({ companyId: 1, systemRole: 1 });

accountSchema.statics.ACCOUNT_TYPES = ACCOUNT_TYPES;
accountSchema.statics.defaultNormalBalance = defaultNormalBalance;

module.exports = mongoose.model("Account", accountSchema);
