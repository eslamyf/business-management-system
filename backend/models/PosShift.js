const mongoose = require("mongoose");
const baseSchemaOptions = require("./schemaOptions");

const posShiftSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true },
    name: { type: String, required: true, trim: true },
    shiftDate: { type: String, required: true },
    startTime: { type: String, trim: true, default: "" },
    endTime: { type: String, trim: true, default: "" },
    cashierId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    cashierName: { type: String, required: true, trim: true },
    representativeId: { type: mongoose.Schema.Types.ObjectId, ref: "Representative", required: true },
    openingCash: { type: Number, required: true, min: 0, default: 0 },
    closingCash: { type: Number, min: 0, default: null },
    status: { type: String, enum: ["OPEN", "CLOSED"], default: "OPEN", index: true },
    openedAt: { type: Date, default: Date.now },
    closedAt: { type: Date, default: null },
  },
  baseSchemaOptions
);

posShiftSchema.index({ companyId: 1, branchId: 1, shiftDate: -1 });

module.exports = mongoose.model("PosShift", posShiftSchema);
