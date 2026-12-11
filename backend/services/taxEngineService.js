const TaxConfig = require("../models/TaxConfig");
const JournalEntry = require("../models/JournalEntry");
const PostingProfile = require("../models/PostingProfile");
const { DEFAULT_EGYPTIAN_TAX_CONFIGS } = require("../seed/etaReferenceCodes");
const {
  mulDecimals,
  addDecimals,
  subDecimals,
  toMinorUnits,
  fromMinorUnits,
  roundDecimalString,
} = require("../utils/decimal");

async function ensureDefaultTaxConfigs(companyId) {
  const existing = await TaxConfig.find({ companyId }).sort({ category: 1, code: 1 });
  if (existing.length >= DEFAULT_EGYPTIAN_TAX_CONFIGS.length) {
    return existing;
  }
  await Promise.all(
    DEFAULT_EGYPTIAN_TAX_CONFIGS.map((cfg) =>
      TaxConfig.findOneAndUpdate(
        { companyId, code: cfg.code },
        { $setOnInsert: { ...cfg, companyId } },
        { upsert: true, new: true }
      )
    )
  );
  return TaxConfig.find({ companyId }).sort({ category: 1, code: 1 });
}

/**
 * Calculate line-level Egyptian taxes from configurable TaxConfig records.
 * Supports 2-decimal display precision and 5-decimal ETA SDK precision.
 */
function calculateTaxesForAmount(taxableAmount, taxConfigs = [], scale = 2) {
  const taxableStr = roundDecimalString(taxableAmount, scale);
  const taxableNum = Number(taxableStr);

  const items = [];
  let totalAdditions = fromMinorUnits(0n, scale);
  let totalWithholding = fromMinorUnits(0n, scale);

  for (const cfg of taxConfigs) {
    if (cfg.isActive === false) continue;
    if (cfg.minThreshold > 0 && taxableNum < cfg.minThreshold) continue;

    const amountStr =
      cfg.calcMode === "FIXED"
        ? roundDecimalString(cfg.fixedAmount || 0, scale)
        : mulDecimals(taxableStr, Number(cfg.rate || 0) / 100, scale);

    items.push({
      code: cfg.code,
      category: cfg.category,
      taxType: cfg.etaTaxType,
      subType: cfg.etaSubType,
      rate: Number(cfg.rate || 0),
      amount: amountStr,
    });

    if (cfg.category === "WITHHOLDING_TAX") {
      totalWithholding = addDecimals([totalWithholding, amountStr], scale);
    } else {
      totalAdditions = addDecimals([totalAdditions, amountStr], scale);
    }
  }

  const netPayable = subDecimals(addDecimals([taxableStr, totalAdditions], scale), totalWithholding, scale);

  return {
    taxableAmount: taxableStr,
    taxItems: items,
    totalAdditions,
    totalWithholding,
    netPayable,
  };
}

/**
 * Monthly Egyptian VAT Return helper report (Output VAT 210201 vs Input VAT 110401).
 */
async function getVatReturnReport({ companyId, fromDate = null, toDate = null }) {
  const profile = await PostingProfile.findOne({ companyId }).lean();
  const match = {
    companyId,
    status: { $in: ["POSTED", "REVERSED", "LOCKED"] },
  };
  if (fromDate || toDate) {
    match.entryDate = {};
    if (fromDate) match.entryDate.$gte = new Date(fromDate);
    if (toDate) match.entryDate.$lte = new Date(toDate);
  }

  const journals = await JournalEntry.find(match).lean();
  let outputVatUnits = 0n;
  let inputVatUnits = 0n;
  let whtPayableUnits = 0n;

  for (const jv of journals) {
    for (const line of jv.lines || []) {
      const accId = String(line.accountId);
      const d = toMinorUnits(line.debitBase ?? line.debit ?? 0, 2);
      const c = toMinorUnits(line.creditBase ?? line.credit ?? 0, 2);

      if (profile?.vatOutput && accId === String(profile.vatOutput)) {
        outputVatUnits += c - d;
      } else if (profile?.vatInput && accId === String(profile.vatInput)) {
        inputVatUnits += d - c;
      } else if (profile?.withholdingTaxPayable && accId === String(profile.withholdingTaxPayable)) {
        whtPayableUnits += c - d;
      }
    }
  }

  const netVatUnits = outputVatUnits - inputVatUnits;

  return {
    period: { fromDate, toDate },
    vatOutput: Number(fromMinorUnits(outputVatUnits, 2)),
    vatInput: Number(fromMinorUnits(inputVatUnits, 2)),
    netVatPayable: netVatUnits > 0n ? Number(fromMinorUnits(netVatUnits, 2)) : 0,
    creditCarryForward: netVatUnits < 0n ? Number(fromMinorUnits(-netVatUnits, 2)) : 0,
    withholdingTaxPayable: Number(fromMinorUnits(whtPayableUnits, 2)),
  };
}

module.exports = {
  ensureDefaultTaxConfigs,
  calculateTaxesForAmount,
  getVatReturnReport,
};
