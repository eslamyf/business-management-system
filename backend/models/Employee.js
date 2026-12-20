const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const employeeSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
    },
    employeeCode: { type: String, required: true, trim: true, uppercase: true },
    nameAr: { type: String, required: [true, "Employee Arabic name is required"], trim: true },
    nameEn: { type: String, trim: true, default: "" },
    nationalId: {
      type: String,
      required: [true, "Egyptian National ID (14 digits) is required"],
      trim: true,
      validate: {
        validator(v) {
          return /^\d{14}$/.test(v);
        },
        message: "Egyptian National ID must be exactly 14 digits",
      },
    },
    socialInsuranceNumber: { type: String, trim: true, default: "" },
    department: { type: String, trim: true, default: "الإدارة العامة" },
    jobTitle: { type: String, trim: true, default: "" },
    hireDate: { type: Date, default: Date.now },
    contractEndDate: { type: Date, default: null },
    basicSalary: { type: Number, required: true, min: 0 },
    variableSalary: { type: Number, default: 0, min: 0 },
    allowances: { type: Number, default: 0, min: 0 },
    insurableWage: { type: Number, default: 0, min: 0 },
    bankName: { type: String, trim: true, default: "" },
    iban: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
      validate: {
        validator(v) {
          return !v || /^EG\d{27}$/.test(v.replace(/\s+/g, ""));
        },
        message: "Egyptian IBAN must start with EG followed by 27 digits",
      },
    },
    annualLeaveBalance: { type: Number, default: 21, min: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  baseSchemaOptions
);

employeeSchema.index({ companyId: 1, employeeCode: 1 }, { unique: true });
employeeSchema.index({ companyId: 1, nationalId: 1 }, { unique: true });
employeeSchema.index({ companyId: 1, isActive: 1 });

module.exports = mongoose.model("Employee", employeeSchema);
