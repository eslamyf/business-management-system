const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const passwordResetSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true, index: true },
  },
  baseSchemaOptions
);


module.exports = mongoose.model("PasswordReset", passwordResetSchema);
