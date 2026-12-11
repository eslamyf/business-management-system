const Project = require("../models/Project");
const ProgressBilling = require("../models/ProgressBilling");
const PostingProfile = require("../models/PostingProfile");
const DocumentSequence = require("../models/DocumentSequence");
const AppError = require("../errors/AppError");
const postingService = require("./postingService");
const { logAudit } = require("./auditService");
const {
  mulDecimals,
  addDecimals,
  subDecimals,
  toMinorUnits,
  roundDecimalString,
} = require("../utils/decimal");

/**
 * Create a Contracting Progress Billing (مستخلص مقاولات) with Retention (ضمان الأعمال),
 * Advance Deduction, VAT 14%, WHT 1% and balanced GL posting (Prompt Example #5).
 */
async function createProgressBilling(payload, user = null, context = {}) {
  const {
    companyId,
    branchId,
    projectId,
    billingDate = new Date(),
    billingType = "INTERIM",
    workValue,
    completionPercentage = 0,
    notes = "",
  } = payload;

  const [project, profile] = await Promise.all([
    Project.findOne({ _id: projectId, companyId }).lean(),
    PostingProfile.findOne({ companyId }).lean(),
  ]);
  if (!project) throw new AppError("Project not found", 404, "PROJECT_NOT_FOUND");
  if (!profile) throw new AppError("Posting Profile not configured", 400, "MISSING_POSTING_PROFILE");

  const workStr = roundDecimalString(workValue, 2);
  const retentionStr =
    project.retentionRate > 0 ? mulDecimals(workStr, project.retentionRate / 100, 2) : "0.00";
  const advanceStr =
    project.advancePaymentRate > 0
      ? mulDecimals(workStr, project.advancePaymentRate / 100, 2)
      : "0.00";
  const vatStr = project.vatRate > 0 ? mulDecimals(workStr, project.vatRate / 100, 2) : "0.00";
  const whtStr = project.whtRate > 0 ? mulDecimals(workStr, project.whtRate / 100, 2) : "0.00";

  const totalDeductions = addDecimals([retentionStr, advanceStr, whtStr], 2);
  const netReceivableStr = subDecimals(addDecimals([workStr, vatStr], 2), totalDeductions, 2);

  const billingNumber = await DocumentSequence.nextNumber({
    companyId,
    branchCode: "PRJ",
    docType: "CERT",
    fiscalYear: new Date(billingDate).getUTCFullYear(),
    prefix: "CERT",
  });

  const jLines = [
    {
      accountId: profile.arControl,
      partyType: project.customerId ? "CUSTOMER" : "NONE",
      partyId: project.customerId || null,
      partyName: project.customerName,
      debit: netReceivableStr,
      credit: "0.00",
      description: `مستخلص ${billingNumber} - ${project.nameAr}`,
    },
  ];
  if (toMinorUnits(retentionStr, 2) > 0n && profile.retentionReceivable) {
    jLines.push({
      accountId: profile.retentionReceivable,
      debit: retentionStr,
      credit: "0.00",
      description: `محتجز ضمان أعمال (حسن التنفيذ) ${billingNumber}`,
    });
  }
  if (toMinorUnits(whtStr, 2) > 0n && profile.withholdingTaxReceivable) {
    jLines.push({
      accountId: profile.withholdingTaxReceivable,
      debit: whtStr,
      credit: "0.00",
      description: `ضريبة خصم وإضافة مقاولات ${billingNumber}`,
    });
  }
  if (toMinorUnits(advanceStr, 2) > 0n && profile.customerAdvances) {
    jLines.push({
      accountId: profile.customerAdvances,
      debit: advanceStr,
      credit: "0.00",
      description: `تسوية دفعة مقدمة ${billingNumber}`,
    });
  }
  jLines.push({
    accountId: profile.contractingRevenue || profile.salesRevenue,
    debit: "0.00",
    credit: workStr,
    description: `إيراد مشروعات ومقاولات ${billingNumber}`,
  });
  if (toMinorUnits(vatStr, 2) > 0n && profile.vatOutput) {
    jLines.push({
      accountId: profile.vatOutput,
      debit: "0.00",
      credit: vatStr,
      description: `ض.ق.م مستخلص ${billingNumber}`,
    });
  }

  const journal = await postingService.createAndPostJournal(
    {
      companyId,
      branchId,
      entryDate: billingDate,
      entryType: "AUTO_PROJECT_BILLING",
      description: `قيد مستخلص مقاولات ${billingNumber} - ${project.nameAr}`,
      referenceType: "PROGRESS_BILLING",
      referenceNumber: billingNumber,
      lines: jLines,
    },
    user,
    context
  );

  const billing = await ProgressBilling.create({
    companyId,
    branchId,
    projectId,
    billingNumber,
    billingDate: new Date(billingDate),
    billingType,
    workValue: workStr,
    completionPercentage,
    advanceDeduction: advanceStr,
    retentionAmount: retentionStr,
    vatAmount: vatStr,
    whtAmount: whtStr,
    netReceivable: netReceivableStr,
    status: "POSTED",
    journalEntryId: journal._id,
    notes,
    createdBy: user?._id || user?.id || null,
  });

  await logAudit({
    companyId,
    branchId,
    user,
    action: "PROGRESS_BILLING_POSTED",
    entityType: "ProgressBilling",
    entityId: billing._id,
    entityNumber: billing.billingNumber,
    after: {
      workValue: billing.workValue,
      retentionAmount: billing.retentionAmount,
      netReceivable: billing.netReceivable,
    },
    ipAddress: context.ipAddress || "",
  });

  return billing;
}

module.exports = {
  createProgressBilling,
};
