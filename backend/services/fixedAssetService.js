const Account = require("../models/Account");
const FixedAsset = require("../models/FixedAsset");
const PostingProfile = require("../models/PostingProfile");
const AppError = require("../errors/AppError");
const postingService = require("./postingService");
const { logAudit } = require("./auditService");
const {
  addDecimals,
  subDecimals,
  divDecimals,
  mulDecimals,
  toMinorUnits,
  fromMinorUnits,
} = require("../utils/decimal");

const CATEGORY_ACCOUNT_CODE = {
  BUILDINGS: "120101",
  MACHINERY: "120102",
  VEHICLES: "120103",
  FURNITURE_IT: "120104",
};

async function createAsset(payload, user = null) {
  const { companyId, branchId, category = "MACHINERY", acquisitionCost, salvageValue = 0 } = payload;
  let assetAccountId = payload.assetAccountId || null;
  if (!assetAccountId) {
    const acc = await Account.findOne({
      companyId,
      code: CATEGORY_ACCOUNT_CODE[category] || "120102",
    }).lean();
    assetAccountId = acc?._id || null;
  }

  return FixedAsset.create({
    ...payload,
    companyId,
    branchId,
    assetAccountId,
    accumulatedDepreciation: "0.00",
    netBookValue: acquisitionCost,
    salvageValue,
    status: "ACTIVE",
    createdBy: user?._id || user?.id || null,
  });
}

/**
 * Batch monthly depreciation for all ACTIVE assets (Prompt Example #6).
 */
async function runMonthlyDepreciation({ companyId, branchId, year, month }, user = null, context = {}) {
  const [assets, profile] = await Promise.all([
    FixedAsset.find({ companyId, status: "ACTIVE" }),
    PostingProfile.findOne({ companyId }).lean(),
  ]);

  if (!profile?.depreciationExpense || !profile?.accumulatedDepreciation) {
    throw new AppError("Depreciation GL accounts not configured in Posting Profile", 400, "MISSING_GL_ACCOUNT");
  }

  let totalDepUnits = 0n;
  const processed = [];

  for (const asset of assets) {
    const alreadyRan = (asset.depreciationHistory || []).some(
      (h) => h.year === year && h.month === month
    );
    if (alreadyRan) continue;

    const depreciableBase = subDecimals(asset.acquisitionCost, asset.salvageValue, 2);
    const remainingDep = subDecimals(depreciableBase, asset.accumulatedDepreciation, 2);
    if (toMinorUnits(remainingDep, 2) <= 0n) {
      asset.status = "FULLY_DEPRECIATED";
      await asset.save();
      continue;
    }

    let monthlyStr =
      asset.depreciationMethod === "DECLINING_BALANCE"
        ? mulDecimals(asset.netBookValue, 2 / Number(asset.usefulLifeMonths), 2)
        : divDecimals(depreciableBase, asset.usefulLifeMonths, 2);

    if (toMinorUnits(monthlyStr, 2) > toMinorUnits(remainingDep, 2)) {
      monthlyStr = remainingDep;
    }
    if (toMinorUnits(monthlyStr, 2) <= 0n) continue;

    totalDepUnits += toMinorUnits(monthlyStr, 2);
    processed.push({ asset, monthlyStr });
  }

  if (processed.length === 0) {
    return { count: 0, totalDepreciation: 0, journalEntry: null };
  }

  const totalDepStr = fromMinorUnits(totalDepUnits, 2);
  const entryDate = new Date(Date.UTC(year, month - 1, 28));

  const journal = await postingService.createAndPostJournal(
    {
      companyId,
      branchId,
      entryDate,
      entryType: "AUTO_DEPRECIATION",
      description: `قيد الإهلاك الشهري للأصول الثابتة ${year}-${String(month).padStart(2, "0")}`,
      referenceType: "DEPRECIATION",
      referenceNumber: `DEP-${year}-${String(month).padStart(2, "0")}`,
      lines: [
        { accountId: profile.depreciationExpense, debit: totalDepStr, credit: "0.00", description: "مصروف إهلاك الأصول الثابتة" },
        { accountId: profile.accumulatedDepreciation, debit: "0.00", credit: totalDepStr, description: "مجمع إهلاك الأصول الثابتة" },
      ],
    },
    user,
    context
  );

  for (const { asset, monthlyStr } of processed) {
    const newAccum = addDecimals([asset.accumulatedDepreciation, monthlyStr], 2);
    const newNbv = subDecimals(asset.acquisitionCost, newAccum, 2);
    asset.accumulatedDepreciation = newAccum;
    asset.netBookValue = newNbv;
    if (toMinorUnits(newNbv, 2) <= toMinorUnits(asset.salvageValue, 2)) {
      asset.status = "FULLY_DEPRECIATED";
    }
    asset.depreciationHistory.push({
      year,
      month,
      amount: monthlyStr,
      journalEntryId: journal._id,
    });
    await asset.save();
  }

  await logAudit({
    companyId,
    branchId,
    user,
    action: "DEPRECIATION_BATCH_POSTED",
    entityType: "FixedAsset",
    after: { year, month, assetsCount: processed.length, totalDepreciation: Number(totalDepStr) },
    ipAddress: context.ipAddress || "",
  });

  return {
    count: processed.length,
    totalDepreciation: Number(totalDepStr),
    journalEntry: journal,
  };
}

/**
 * Dispose / sell a Fixed Asset and post capital gain or loss journal.
 */
async function disposeAsset(assetId, { disposalDate = new Date(), disposalProceeds = 0 }, user = null, context = {}) {
  const asset = await FixedAsset.findById(assetId);
  if (!asset) throw new AppError("Fixed asset not found", 404, "ASSET_NOT_FOUND");
  if (asset.status === "DISPOSED") throw new AppError("Asset is already disposed", 400, "ASSET_DISPOSED");

  const profile = await PostingProfile.findOne({ companyId: asset.companyId }).lean();
  const assetAccId =
    asset.assetAccountId ||
    (await Account.findOne({ companyId: asset.companyId, code: "120102" }).lean())?._id;
  const gainLossAcc =
    (await Account.findOne({ companyId: asset.companyId, code: "4202" }).lean())?._id ||
    profile.salesRevenue;

  const gainLossStr = subDecimals(disposalProceeds, asset.netBookValue, 2);
  const gainLossUnits = toMinorUnits(gainLossStr, 2);

  const jLines = [];
  if (toMinorUnits(disposalProceeds, 2) > 0n) {
    jLines.push({ accountId: profile.bankMain, debit: disposalProceeds, credit: "0.00", description: `متحصلات بيع أصل ${asset.assetCode}` });
  }
  if (toMinorUnits(asset.accumulatedDepreciation, 2) > 0n) {
    jLines.push({ accountId: profile.accumulatedDepreciation, debit: asset.accumulatedDepreciation, credit: "0.00", description: `إقفال مجمع إهلاك ${asset.assetCode}` });
  }
  if (gainLossUnits < 0n) {
    jLines.push({ accountId: gainLossAcc, debit: fromMinorUnits(-gainLossUnits, 2), credit: "0.00", description: `خسارة رأسمالية استبعاد ${asset.assetCode}` });
  } else if (gainLossUnits > 0n) {
    jLines.push({ accountId: gainLossAcc, debit: "0.00", credit: gainLossStr, description: `ربح رأسمالي استبعاد ${asset.assetCode}` });
  }
  jLines.push({ accountId: assetAccId, debit: "0.00", credit: asset.acquisitionCost, description: `استبعاد أصل ثابت ${asset.assetCode}` });

  const journal = await postingService.createAndPostJournal(
    {
      companyId: asset.companyId,
      branchId: asset.branchId,
      entryDate: disposalDate,
      entryType: "AUTO_DEPRECIATION",
      description: `استبعاد/بيع أصل ثابت ${asset.assetCode} - ${asset.nameAr}`,
      referenceType: "ASSET_DISPOSAL",
      referenceNumber: asset.assetCode,
      lines: jLines,
    },
    user,
    context
  );

  asset.status = "DISPOSED";
  asset.disposalDate = new Date(disposalDate);
  asset.disposalProceeds = disposalProceeds;
  asset.disposalGainLoss = gainLossStr;
  await asset.save();

  return { asset, journal };
}

module.exports = {
  createAsset,
  runMonthlyDepreciation,
  disposeAsset,
};
