const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const accountRef = {
  type: mongoose.Schema.Types.ObjectId,
  ref: "Account",
  default: null,
};

/**
 * Configurable account mapping per company (Posting Profile).
 * Modules resolve GL accounts from here rather than hardcoding account codes.
 */
const postingProfileSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      unique: true,
    },
    // Cash & Banks
    cashMain: accountRef,
    bankMain: accountRef,
    checksUnderCollection: accountRef,
    checksPayable: accountRef,

    // Receivables & Payables
    arControl: accountRef,
    apControl: accountRef,
    customerAdvances: accountRef,
    supplierAdvances: accountRef,
    retentionReceivable: accountRef,

    // Inventory & COGS
    inventory: accountRef,
    cogs: accountRef,
    inventoryAdjustment: accountRef,

    // Sales & Purchases
    salesRevenue: accountRef,
    serviceRevenue: accountRef,
    contractingRevenue: accountRef,
    salesReturns: accountRef,
    salesDiscount: accountRef,
    purchaseDiscount: accountRef,

    // Egyptian Taxes
    vatOutput: accountRef,
    vatInput: accountRef,
    scheduleTaxPayable: accountRef,
    withholdingTaxPayable: accountRef,
    withholdingTaxReceivable: accountRef,
    stampDutyPayable: accountRef,

    // Payroll & HR
    salariesExpense: accountRef,
    employerSocialInsuranceExpense: accountRef,
    salariesPayable: accountRef,
    socialInsurancePayable: accountRef,
    payrollIncomeTaxPayable: accountRef,

    // Fixed Assets & Closing & FX
    depreciationExpense: accountRef,
    accumulatedDepreciation: accountRef,
    retainedEarnings: accountRef,
    fxGainLoss: accountRef,
    interBranchClearing: accountRef,

    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  baseSchemaOptions
);

module.exports = mongoose.model("PostingProfile", postingProfileSchema);
