const Company = require("../models/Company");
const Branch = require("../models/Branch");
const CostCenter = require("../models/CostCenter");
const Currency = require("../models/Currency");
const FiscalYear = require("../models/FiscalYear");
const Account = require("../models/Account");
const PostingProfile = require("../models/PostingProfile");
const Role = require("../models/Role");
const { ensureDefaultTreasuryAccounts } = require("../services/treasuryService");
const { ensureDefaultWarehouse } = require("../services/inventoryService");
const { ensureDefaultTaxConfigs } = require("../services/taxEngineService");
const mongoose = require("mongoose");
const {
  EGYPTIAN_COA_TEMPLATE,
  DEFAULT_CURRENCIES,
  DEFAULT_ROLES,
} = require("./egyptianCoa");

let cachedFoundation = null;
let foundationPromise = null;
let cachedConnKey = null;

function getConnKey() {
  return `${mongoose.connection?.id ?? "0"}:${mongoose.connection?.name ?? "default"}`;
}

function resetErpFoundationCache() {
  cachedFoundation = null;
  foundationPromise = null;
  cachedConnKey = null;
}

/**
 * Idempotently initialize the Egyptian ERP foundation for a company.
 * Cached per active DB connection so repeated requests take 0ms (no Atlas round-trips).
 */
async function ensureErpFoundation(userId = null, { forceRefresh = false } = {}) {
  const key = getConnKey();
  if (!forceRefresh && cachedFoundation && cachedConnKey === key) {
    return cachedFoundation;
  }
  if (!forceRefresh && foundationPromise && cachedConnKey === key) {
    return foundationPromise;
  }

  cachedConnKey = key;
  foundationPromise = _initErpFoundation(userId)
    .then((result) => {
      cachedFoundation = result;
      return result;
    })
    .catch((err) => {
      foundationPromise = null;
      throw err;
    });

  return foundationPromise;
}

async function _initErpFoundation(userId = null) {
  // Fast path: on an already-seeded database, resolve core records in 1 parallel round-trip
  // instead of running 15+ sequential count/upsert/find queries on every serverless cold start.
  const currentYear = new Date().getUTCFullYear();
  const fyCode = `FY-${currentYear}`;

  let company = await Company.findOne({ isDefault: true }).lean();
  if (!company) {
    company = await Company.findOne({ code: "NEXORA-EG" }).lean();
  }

  if (company) {
    const [mainBranch, costCenter, fiscalYear, postingProfile] = await Promise.all([
      Branch.findOne({ companyId: company._id, isMain: true }).lean(),
      CostCenter.findOne({ companyId: company._id, code: "CC-001" }).lean(),
      FiscalYear.findOne({ companyId: company._id, code: fyCode }).lean(),
      PostingProfile.findOne({ companyId: company._id }).lean(),
    ]);

    if (mainBranch && costCenter && fiscalYear && postingProfile) {
      return {
        company,
        mainBranch,
        costCenter,
        fiscalYear,
        postingProfile,
      };
    }
  }

  // Full idempotent seed path (only runs on fresh/empty databases)
  const existingRolesCount = await Role.countDocuments();
  if (existingRolesCount < DEFAULT_ROLES.length) {
    await Promise.all(
      DEFAULT_ROLES.map((roleData) =>
        Role.findOneAndUpdate(
          { code: roleData.code },
          { $setOnInsert: roleData },
          { upsert: true, new: true }
        )
      )
    );
  }

  // 2. Default Company
  if (!company) {
    company = await Company.create({
      code: "NEXORA-EG",
      nameAr: "شركة نيكسورا للتجارة وإدارة الأعمال",
      nameEn: "NEXORA Trading & Business Solutions",
      taxRegistrationNumber: "100200300",
      commercialRegister: "145820",
      etaActivityCode: "4610",
      phone: "+20 2 2555 0100",
      email: "info@nexora.eg",
      address: {
        countryCode: "EG",
        governorate: "القاهرة",
        city: "القاهرة الجديدة",
        district: "التجمع الخامس",
        street: "شارع التسعين الشمالي",
        buildingNumber: "12",
      },
      baseCurrency: "EGP",
      fiscalYearStartMonth: 1,
      isDefault: true,
      createdBy: userId,
    });
  }

  // 3. Main Branch
  let mainBranch = await Branch.findOne({ companyId: company._id, isMain: true });
  if (!mainBranch) {
    mainBranch = await Branch.findOneAndUpdate(
      { companyId: company._id, code: "HQ" },
      {
        $setOnInsert: {
          companyId: company._id,
          code: "HQ",
          nameAr: "الفرع الرئيسي - القاهرة",
          nameEn: "Headquarters - Cairo",
          etaBranchId: "0",
          governorate: "القاهرة",
          city: "القاهرة الجديدة",
          isMain: true,
        },
      },
      { upsert: true, new: true }
    );
  }

  // 4. Default Cost Center
  const costCenter = await CostCenter.findOneAndUpdate(
    { companyId: company._id, code: "CC-001" },
    {
      $setOnInsert: {
        companyId: company._id,
        code: "CC-001",
        nameAr: "الإدارة العامة",
        nameEn: "General Management",
      },
    },
    { upsert: true, new: true }
  );

  // 5. Currencies (only upsert if missing)
  const existingCurrenciesCount = await Currency.countDocuments({ companyId: company._id });
  if (existingCurrenciesCount < DEFAULT_CURRENCIES.length) {
    await Promise.all(
      DEFAULT_CURRENCIES.map((cur) =>
        Currency.findOneAndUpdate(
          { companyId: company._id, code: cur.code },
          { $setOnInsert: { ...cur, companyId: company._id } },
          { upsert: true, new: true }
        )
      )
    );
  }

  // 6. Current Fiscal Year
  let fiscalYear = await FiscalYear.findOne({ companyId: company._id, code: fyCode });
  if (!fiscalYear) {
    const startDate = new Date(Date.UTC(currentYear, 0, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(currentYear, 11, 31, 23, 59, 59, 999));
    fiscalYear = await FiscalYear.create({
      companyId: company._id,
      code: fyCode,
      nameAr: `السنة المالية ${currentYear}`,
      nameEn: `Fiscal Year ${currentYear}`,
      startDate,
      endDate,
      status: "OPEN",
      periods: FiscalYear.buildMonthlyPeriods(startDate),
    });
  }

  // 7. Egyptian Chart of Accounts (EAS)
  const codeToId = new Map();
  const existingAccounts = await Account.find({ companyId: company._id }).lean();
  for (const acc of existingAccounts) {
    codeToId.set(acc.code, acc._id);
  }

  for (const tpl of EGYPTIAN_COA_TEMPLATE) {
    if (!codeToId.has(tpl.code)) {
      const parentId = tpl.parentCode ? codeToId.get(tpl.parentCode) || null : null;
      const created = await Account.create({
        companyId: company._id,
        code: tpl.code,
        nameAr: tpl.nameAr,
        nameEn: tpl.nameEn,
        type: tpl.type,
        normalBalance: tpl.normalBalance || Account.defaultNormalBalance(tpl.type),
        parentId,
        parentCode: tpl.parentCode,
        level: tpl.level,
        isPostable: tpl.isPostable,
        currency: company.baseCurrency || "EGP",
        systemRole: tpl.systemRole || null,
        subledgerType: tpl.subledgerType || "NONE",
        isSystem: true,
        isActive: true,
        createdBy: userId,
      });
      codeToId.set(created.code, created._id);
    }
  }

  // 8. Default Posting Profile mapped from systemRole
  let postingProfile = await PostingProfile.findOne({ companyId: company._id });
  if (!postingProfile) {
    const roleAccounts = await Account.find({
      companyId: company._id,
      systemRole: { $ne: null },
    }).lean();

    const mapping = { companyId: company._id, updatedBy: userId };
    for (const acc of roleAccounts) {
      mapping[acc.systemRole] = acc._id;
    }
    postingProfile = await PostingProfile.create(mapping);
  }

  // 9. Default Egyptian Treasury Accounts, Warehouse & Tax Configs (in parallel)
  await Promise.all([
    ensureDefaultTreasuryAccounts(company._id, mainBranch._id),
    ensureDefaultWarehouse(company._id, mainBranch._id),
    ensureDefaultTaxConfigs(company._id),
  ]);

  return {
    company,
    mainBranch,
    costCenter,
    fiscalYear,
    postingProfile,
  };
}

module.exports = {
  ensureErpFoundation,
  resetErpFoundationCache,
};
