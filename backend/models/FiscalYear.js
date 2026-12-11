const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const fiscalPeriodSchema = new mongoose.Schema(
  {
    periodNumber: { type: Number, required: true, min: 1, max: 13 },
    nameAr: { type: String, required: true, trim: true },
    nameEn: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ["OPEN", "CLOSED", "LOCKED"],
      default: "OPEN",
    },
    closedAt: { type: Date, default: null },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { _id: false }
);

const fiscalYearSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    code: {
      type: String,
      required: true,
      trim: true,
    },
    nameAr: { type: String, required: true, trim: true },
    nameEn: { type: String, trim: true, default: "" },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ["OPEN", "CLOSED", "LOCKED"],
      default: "OPEN",
    },
    periods: {
      type: [fiscalPeriodSchema],
      default: [],
    },
    closingJournalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    closedAt: { type: Date, default: null },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  baseSchemaOptions
);

fiscalYearSchema.index({ companyId: 1, code: 1 }, { unique: true });
fiscalYearSchema.index({ companyId: 1, startDate: 1, endDate: 1 });

const AR_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

const EN_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

fiscalYearSchema.statics.buildMonthlyPeriods = function buildMonthlyPeriods(startDate) {
  const start = new Date(startDate);
  const periods = [];
  for (let i = 0; i < 12; i += 1) {
    const pStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1, 0, 0, 0, 0));
    const pEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i + 1, 0, 23, 59, 59, 999));
    const monthIdx = pStart.getUTCMonth();
    const yearNum = pStart.getUTCFullYear();
    periods.push({
      periodNumber: i + 1,
      nameAr: `${AR_MONTHS[monthIdx]} ${yearNum}`,
      nameEn: `${EN_MONTHS[monthIdx]} ${yearNum}`,
      startDate: pStart,
      endDate: pEnd,
      status: "OPEN",
    });
  }
  return periods;
};

module.exports = mongoose.model("FiscalYear", fiscalYearSchema);
