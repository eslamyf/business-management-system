const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const documentSequenceSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },
    branchCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "HQ",
    },
    docType: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    fiscalYear: {
      type: Number,
      required: true,
    },
    prefix: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    padding: {
      type: Number,
      min: 3,
      max: 10,
      default: 6,
    },
    lastNumber: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  baseSchemaOptions
);

documentSequenceSchema.index(
  { companyId: 1, branchCode: 1, docType: 1, fiscalYear: 1 },
  { unique: true }
);

/**
 * Atomically increment and return the next gapless sequential document number.
 * Concurrency-safe via MongoDB atomic findOneAndUpdate + $inc.
 */
documentSequenceSchema.statics.nextNumber = async function nextNumber({
  companyId,
  branchCode = "HQ",
  docType,
  fiscalYear = new Date().getUTCFullYear(),
  prefix,
  padding = 6,
}) {
  const cleanBranch = String(branchCode || "HQ").trim().toUpperCase();
  const cleanType = String(docType).trim().toUpperCase();
  const resolvedPrefix = String(prefix || cleanType).trim().toUpperCase();

  const doc = await this.findOneAndUpdate(
    {
      companyId,
      branchCode: cleanBranch,
      docType: cleanType,
      fiscalYear: Number(fiscalYear),
    },
    {
      $inc: { lastNumber: 1 },
      $setOnInsert: {
        prefix: resolvedPrefix,
        padding,
      },
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    }
  );

  const padded = String(doc.lastNumber).padStart(doc.padding || padding, "0");
  return `${doc.prefix}-${cleanBranch}-${fiscalYear}-${padded}`;
};

module.exports = mongoose.model("DocumentSequence", documentSequenceSchema);
