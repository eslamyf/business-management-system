const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const etaConfigSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      unique: true,
    },
    environment: {
      type: String,
      enum: ["PREPROD", "PRODUCTION"],
      default: "PREPROD",
    },
    clientId: { type: String, trim: true, default: "" },
    clientSecretEncrypted: { type: String, default: "", select: false },
    documentVersion: {
      type: String,
      enum: ["0.9", "1.0"],
      default: "1.0",
    },
    signerMode: {
      type: String,
      enum: ["MOCK_DEV", "LOCAL_AGENT", "HSM"],
      default: "MOCK_DEV",
    },
    signerAgentUrl: { type: String, trim: true, default: "http://127.0.0.1:7777/sign" },
    b2cNationalIdThreshold: { type: Number, default: 50000, min: 0 },
    posSerial: { type: String, trim: true, default: "" },
    posOsVersion: { type: String, trim: true, default: "Windows" },
    isEnabled: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  baseSchemaOptions
);

module.exports = mongoose.model("EtaConfig", etaConfigSchema);
