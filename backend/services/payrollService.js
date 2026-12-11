const Employee = require("../models/Employee");
const PayrollSettings = require("../models/PayrollSettings");
const PayrollRun = require("../models/PayrollRun");
const PostingProfile = require("../models/PostingProfile");
const DocumentSequence = require("../models/DocumentSequence");
const AppError = require("../errors/AppError");
const postingService = require("./postingService");
const { logAudit } = require("./auditService");
const {
  addDecimals,
  subDecimals,
  mulDecimals,
  divDecimals,
  toMinorUnits,
  fromMinorUnits,
  roundDecimalString,
} = require("../utils/decimal");

async function ensureDefaultPayrollSettings(companyId) {
  let settings = await PayrollSettings.findOne({ companyId });
  if (!settings) {
    settings = await PayrollSettings.create({ companyId });
  }
  return settings;
}

/**
 * Compute progressive annual Egyptian payroll income tax from configurable brackets.
 */
function computeAnnualIncomeTax(annualTaxable, brackets = []) {
  if (Number(annualTaxable) <= 0) return "0.00";
  let previousLimit = 0;
  let totalTax = "0.00";
  const taxableNum = Number(annualTaxable);

  for (const b of brackets) {
    const upper = b.upTo === null || b.upTo === undefined ? Infinity : Number(b.upTo);
    if (taxableNum <= previousLimit) break;
    const sliceAmount = Math.min(taxableNum, upper) - previousLimit;
    if (sliceAmount > 0 && Number(b.rate) > 0) {
      const sliceTax = mulDecimals(sliceAmount, Number(b.rate) / 100, 2);
      totalTax = addDecimals([totalTax, sliceTax], 2);
    }
    previousLimit = upper;
  }

  return totalTax;
}

/**
 * Calculate a single employee's monthly Egyptian payslip (Law 148 + Income Tax + Stamp Duty).
 */
function calculateEmployeePayslip(employee, settings, overrides = {}) {
  const basic = roundDecimalString(employee.basicSalary || 0, 2);
  const variable = roundDecimalString(employee.variableSalary || 0, 2);
  const allowances = roundDecimalString(employee.allowances || 0, 2);
  const gross = addDecimals([basic, variable, allowances], 2);

  // Clamp insurable wage to configurable Egyptian Social Insurance min/max limits
  const rawInsurable = Number(employee.insurableWage || employee.basicSalary || 0);
  const clampedInsurable = Math.min(
    Number(settings.socialInsuranceMaxWage),
    Math.max(Number(settings.socialInsuranceMinWage), rawInsurable)
  );
  const insurableWage = roundDecimalString(clampedInsurable, 2);

  const employeeSI = mulDecimals(insurableWage, Number(settings.employeeSocialInsuranceRate) / 100, 2);
  const employerSI = mulDecimals(insurableWage, Number(settings.employerSocialInsuranceRate) / 100, 2);

  // Annual taxable income = max(0, (gross - employeeSI) * 12 - personalExemptionAnnual)
  const monthlyAfterSI = subDecimals(gross, employeeSI, 2);
  const annualAfterSI = mulDecimals(monthlyAfterSI, 12, 2);
  const annualTaxableNum = Math.max(0, Number(annualAfterSI) - Number(settings.personalExemptionAnnual || 0));
  const annualTax = computeAnnualIncomeTax(annualTaxableNum, settings.taxBrackets || []);
  const monthlyIncomeTax = divDecimals(annualTax, 12, 2);

  const stampDuty =
    Number(settings.stampDutyRate || 0) > 0
      ? mulDecimals(gross, Number(settings.stampDutyRate) / 100, 2)
      : "0.00";

  const otherDeductions = roundDecimalString(overrides.otherDeductions || 0, 2);
  const totalDeductions = addDecimals([employeeSI, monthlyIncomeTax, stampDuty, otherDeductions], 2);
  const netSalary = subDecimals(gross, totalDeductions, 2);

  return {
    employeeId: employee._id,
    employeeCode: employee.employeeCode,
    employeeName: employee.nameAr,
    nationalId: employee.nationalId,
    basicSalary: basic,
    variableSalary: variable,
    allowances,
    grossSalary: gross,
    insurableWage,
    employeeSocialInsurance: employeeSI,
    employerSocialInsurance: employerSI,
    monthlyIncomeTax,
    stampDuty,
    otherDeductions,
    netSalary,
  };
}

/**
 * Run monthly payroll for all active employees and post balanced payroll journal (Example #4).
 */
async function runMonthlyPayroll(
  { companyId, branchId, periodYear, periodMonth, postImmediately = true },
  user = null,
  context = {}
) {
  const existing = await PayrollRun.findOne({ companyId, periodYear, periodMonth });
  if (existing) {
    throw new AppError(
      `Payroll for ${periodYear}-${String(periodMonth).padStart(2, "0")} already exists`,
      409,
      "PAYROLL_EXISTS"
    );
  }

  const [settings, employees, profile] = await Promise.all([
    ensureDefaultPayrollSettings(companyId),
    Employee.find({ companyId, isActive: true }).sort({ employeeCode: 1 }).lean(),
    PostingProfile.findOne({ companyId }).lean(),
  ]);

  if (employees.length === 0) {
    throw new AppError("No active employees found for payroll", 400, "NO_ACTIVE_EMPLOYEES");
  }

  const payslips = employees.map((emp) => calculateEmployeePayslip(emp, settings));

  const sumField = (field) =>
    fromMinorUnits(
      payslips.reduce((acc, p) => acc + toMinorUnits(p[field], 2), 0n),
      2
    );

  const totalGross = sumField("grossSalary");
  const totalEmployerSI = sumField("employerSocialInsurance");
  const totalEmployeeSI = sumField("employeeSocialInsurance");
  const totalIncomeTax = sumField("monthlyIncomeTax");
  const totalStampDuty = sumField("stampDuty");
  const totalOtherDeductions = sumField("otherDeductions");
  const totalNetSalary = sumField("netSalary");

  const runNumber = await DocumentSequence.nextNumber({
    companyId,
    branchCode: "HR",
    docType: "PAY",
    fiscalYear: periodYear,
    prefix: "PAY",
  });

  let journal = null;
  if (postImmediately) {
    if (!profile) throw new AppError("Posting Profile not configured", 400, "MISSING_POSTING_PROFILE");
    const totalSocialInsurancePayable = addDecimals([totalEmployeeSI, totalEmployerSI], 2);
    const totalNetPlusOther = addDecimals([totalNetSalary, totalOtherDeductions], 2);

    const jLines = [
      { accountId: profile.salariesExpense, debit: totalGross, credit: "0.00", description: `مصروف مرتبات ${periodYear}/${periodMonth}` },
    ];
    if (toMinorUnits(totalEmployerSI, 2) > 0n) {
      jLines.push({
        accountId: profile.employerSocialInsuranceExpense,
        debit: totalEmployerSI,
        credit: "0.00",
        description: `حصة صاحب العمل تأمينات اجتماعية ${periodYear}/${periodMonth}`,
      });
    }
    jLines.push({
      accountId: profile.salariesPayable,
      debit: "0.00",
      credit: totalNetPlusOther,
      description: `صافي المرتبات المستحقة ${periodYear}/${periodMonth}`,
    });
    if (toMinorUnits(totalSocialInsurancePayable, 2) > 0n) {
      jLines.push({
        accountId: profile.socialInsurancePayable,
        debit: "0.00",
        credit: totalSocialInsurancePayable,
        description: `الهيئة القومية للتأمين الاجتماعي (حصة موظف + منشأة)`,
      });
    }
    if (toMinorUnits(totalIncomeTax, 2) > 0n) {
      jLines.push({
        accountId: profile.payrollIncomeTaxPayable,
        debit: "0.00",
        credit: totalIncomeTax,
        description: `ضريبة كسب العمل المستحقة ${periodYear}/${periodMonth}`,
      });
    }
    if (toMinorUnits(totalStampDuty, 2) > 0n && profile.stampDutyPayable) {
      jLines.push({
        accountId: profile.stampDutyPayable,
        debit: "0.00",
        credit: totalStampDuty,
        description: `ضريبة الدمغة على المرتبات ${periodYear}/${periodMonth}`,
      });
    }

    const entryDate = new Date(Date.UTC(periodYear, periodMonth - 1, 28));
    journal = await postingService.createAndPostJournal(
      {
        companyId,
        branchId,
        entryDate,
        entryType: "AUTO_PAYROLL",
        description: `قيد مسير الرواتب الشهري ${periodYear}-${String(periodMonth).padStart(2, "0")}`,
        referenceType: "PAYROLL",
        referenceNumber: runNumber,
        lines: jLines,
      },
      user,
      context
    );
  }

  const run = await PayrollRun.create({
    companyId,
    branchId,
    runNumber,
    periodYear,
    periodMonth,
    payslips,
    totalGross,
    totalEmployerSocialInsurance: totalEmployerSI,
    totalEmployeeSocialInsurance: totalEmployeeSI,
    totalIncomeTax,
    totalStampDuty,
    totalOtherDeductions,
    totalNetSalary,
    status: journal ? "POSTED" : "DRAFT",
    journalEntryId: journal?._id || null,
    postedAt: journal ? new Date() : null,
    createdBy: user?._id || user?.id || null,
  });

  await logAudit({
    companyId,
    branchId,
    user,
    action: "PAYROLL_RUN_POSTED",
    entityType: "PayrollRun",
    entityId: run._id,
    entityNumber: run.runNumber,
    after: {
      periodYear,
      periodMonth,
      employeesCount: payslips.length,
      totalGross: run.totalGross,
      totalNetSalary: run.totalNetSalary,
    },
    ipAddress: context.ipAddress || "",
  });

  return run;
}

module.exports = {
  ensureDefaultPayrollSettings,
  computeAnnualIncomeTax,
  calculateEmployeePayslip,
  runMonthlyPayroll,
};
