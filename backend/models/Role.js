const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const roleSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    nameAr: { type: String, required: true, trim: true },
    nameEn: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    permissions: {
      type: [String],
      default: [],
    },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  baseSchemaOptions
);

module.exports = mongoose.model("Role", roleSchema);
