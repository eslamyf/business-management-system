const mongoose = require("mongoose");
const Company = require("../models/Company");
const Branch = require("../models/Branch");
const CostCenter = require("../models/CostCenter");
const Currency = require("../models/Currency");
const Role = require("../models/Role");
const AuditLog = require("../models/AuditLog");
const User = require("../models/User");
const Customer = require("../models/Customer");
const Representative = require("../models/Representative");
const AppError = require("../errors/AppError");
const { ensureErpFoundation } = require("../seed/erpSeed");
const { logAudit } = require("../services/auditService");
const { PERMISSION_CATALOG } = require("../middleware/rbac");
const { invalidateUserCache } = require("../middleware/auth");
const { ensureLinkedCustomerForUser } = require("./authController");

async function resolveCompanyId(req) {
  const requestedRaw = req.query?.companyId || req.body?.companyId || req.headers["x-company-id"];
  const requested = requestedRaw ? String(requestedRaw).trim() : "";

  const userCompanyId = req.user?.companyId ? String(req.user.companyId) : "";
  const allowedCompanyIds = new Set(
    [
      userCompanyId,
      ...(Array.isArray(req.user?.companyIds) ? req.user.companyIds.map((id) => String(id)) : []),
    ].filter(Boolean)
  );
  const isPlatformSuperAdmin = req.user?.isSuperAdmin === true;

  if (requested) {
    if (!mongoose.Types.ObjectId.isValid(requested)) {
      throw new AppError("معرّف الشركة غير صالح.", 400, "INVALID_COMPANY_ID");
    }

    if (allowedCompanyIds.has(requested)) {
      return requested;
    }

    if (isPlatformSuperAdmin) {
      logAudit({
        companyId: requested,
        userId: req.user?._id,
        action: "COMPANY_SWITCH",
        entityType: "Company",
        entityId: requested,
        metadata: { source: "resolveCompanyId", path: req.originalUrl },
      }).catch(() => {});
      return requested;
    }

    // Legacy user without explicit companyId may only access the default foundation company
    if (allowedCompanyIds.size === 0) {
      const foundation = await ensureErpFoundation(req.user?._id);
      if (String(foundation.company._id) === requested) {
        return requested;
      }
    }

    throw new AppError("غير مصرح لك بالوصول إلى بيانات هذه الشركة.", 403, "COMPANY_ACCESS_DENIED");
  }

  if (userCompanyId) return userCompanyId;
  const foundation = await ensureErpFoundation(req.user?._id);
  return foundation.company._id;
}

async function bootstrapErp(req, res, next) {
  try {
    const foundation = await ensureErpFoundation(req.user?._id);
    const [companies, branches, costCenters, currencies, roles] = await Promise.all([
      Company.find({ isActive: true }).sort({ isDefault: -1, nameAr: 1 }),
      Branch.find({ companyId: foundation.company._id, isActive: true }).sort({ isMain: -1, code: 1 }),
      CostCenter.find({ companyId: foundation.company._id, isActive: true }).sort({ code: 1 }),
      Currency.find({ companyId: foundation.company._id, isActive: true }).sort({ isBase: -1, code: 1 }),
      Role.find({ isActive: true }).sort({ code: 1 }),
    ]);

    res.json({
      company: foundation.company,
      mainBranch: foundation.mainBranch,
      fiscalYear: foundation.fiscalYear,
      companies,
      branches,
      costCenters,
      currencies,
      roles,
    });
  } catch (error) {
    next(error);
  }
}

async function listCompanies(req, res, next) {
  try {
    await ensureErpFoundation(req.user?._id);
    const companies = await Company.find().sort({ isDefault: -1, createdAt: 1 });
    res.json(companies);
  } catch (error) {
    next(error);
  }
}

async function createCompany(req, res, next) {
  try {
    const company = await Company.create({
      ...req.body,
      createdBy: req.user._id,
    });

    await logAudit({
      companyId: company._id,
      user: req.user,
      action: "COMPANY_CREATED",
      entityType: "Company",
      entityId: company._id,
      entityNumber: company.code,
      after: company.toJSON(),
      ipAddress: req.ip,
    });

    res.status(201).json(company);
  } catch (error) {
    next(error);
  }
}

async function updateCompany(req, res, next) {
  try {
    const existing = await Company.findById(req.params.id);
    if (!existing) {
      throw new AppError("Company not found", 404, "COMPANY_NOT_FOUND");
    }
    const before = existing.toJSON();
    Object.assign(existing, req.body);
    await existing.save();

    await logAudit({
      companyId: existing._id,
      user: req.user,
      action: "COMPANY_UPDATED",
      entityType: "Company",
      entityId: existing._id,
      entityNumber: existing.code,
      before,
      after: existing.toJSON(),
      ipAddress: req.ip,
    });

    res.json(existing);
  } catch (error) {
    next(error);
  }
}

async function listBranches(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branches = await Branch.find({ companyId }).sort({ isMain: -1, code: 1 });
    res.json(branches);
  } catch (error) {
    next(error);
  }
}

async function createBranch(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const branch = await Branch.create({
      ...req.body,
      companyId,
    });

    await logAudit({
      companyId,
      branchId: branch._id,
      user: req.user,
      action: "BRANCH_CREATED",
      entityType: "Branch",
      entityId: branch._id,
      entityNumber: branch.code,
      after: branch.toJSON(),
      ipAddress: req.ip,
    });

    res.status(201).json(branch);
  } catch (error) {
    next(error);
  }
}

async function listCostCenters(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const items = await CostCenter.find({ companyId }).sort({ code: 1 });
    res.json(items);
  } catch (error) {
    next(error);
  }
}

async function createCostCenter(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const item = await CostCenter.create({
      ...req.body,
      companyId,
    });
    res.status(201).json(item);
  } catch (error) {
    next(error);
  }
}

async function listCurrencies(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const currencies = await Currency.find({ companyId }).sort({ isBase: -1, code: 1 });
    res.json(currencies);
  } catch (error) {
    next(error);
  }
}

async function updateCurrencyRate(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const currency = await Currency.findOne({ _id: req.params.id, companyId });
    if (!currency) {
      throw new AppError("Currency not found", 404, "CURRENCY_NOT_FOUND");
    }
    if (currency.isBase) {
      throw new AppError("Base currency exchange rate is always 1", 400, "BASE_CURRENCY_FIXED");
    }
    const rate = Number(req.body.exchangeRate);
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new AppError("Exchange rate must be greater than zero", 400, "INVALID_EXCHANGE_RATE");
    }

    const before = currency.toJSON();
    currency.exchangeRate = rate;
    currency.rateHistory.push({
      effectiveDate: req.body.effectiveDate ? new Date(req.body.effectiveDate) : new Date(),
      rate,
      source: req.body.source || "MANUAL",
    });
    await currency.save();

    await logAudit({
      companyId,
      user: req.user,
      action: "CURRENCY_RATE_UPDATED",
      entityType: "Currency",
      entityId: currency._id,
      entityNumber: currency.code,
      before,
      after: currency.toJSON(),
      ipAddress: req.ip,
    });

    res.json(currency);
  } catch (error) {
    next(error);
  }
}

async function listRoles(req, res, next) {
  try {
    await ensureErpFoundation(req.user?._id);
    const roles = await Role.find().sort({ code: 1 });
    res.json({ roles, permissionCatalog: PERMISSION_CATALOG });
  } catch (error) {
    next(error);
  }
}

async function createRole(req, res, next) {
  try {
    const role = await Role.create({
      code: req.body.code,
      nameAr: req.body.nameAr,
      nameEn: req.body.nameEn || req.body.nameAr,
      description: req.body.description || "",
      permissions: Array.isArray(req.body.permissions) ? req.body.permissions : [],
      isSystem: false,
    });
    res.status(201).json(role);
  } catch (error) {
    next(error);
  }
}

async function updateRole(req, res, next) {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) throw new AppError("Role not found", 404, "ROLE_NOT_FOUND");
    if (typeof req.body.nameAr === "string" && req.body.nameAr.trim()) {
      role.nameAr = req.body.nameAr.trim();
    }
    if (typeof req.body.nameEn === "string" && req.body.nameEn.trim()) {
      role.nameEn = req.body.nameEn.trim();
    }
    if (typeof req.body.description === "string") {
      role.description = req.body.description.trim();
    }
    if (Array.isArray(req.body.permissions)) {
      role.permissions = req.body.permissions;
    }
    await role.save();
    res.json(role);
  } catch (error) {
    next(error);
  }
}

async function listAuditLogs(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const filter = { companyId };
    if (req.query.entityType) filter.entityType = req.query.entityType;
    if (req.query.action) filter.action = String(req.query.action).toUpperCase();

    const [items, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      AuditLog.countDocuments(filter),
    ]);

    res.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    next(error);
  }
}

async function listUsers(req, res, next) {
  try {
    const [users, customers] = await Promise.all([
      User.find()
        .populate("representativeId", "nameAr code")
        .populate("roleId", "nameAr nameEn code")
        .populate("customerId", "name email phone")
        .sort({ name: 1 }),
      Customer.find().select("name email phone").sort({ name: 1 }),
    ]);
    res.json({ users, customers });
  } catch (error) {
    next(error);
  }
}

async function createUser(req, res, next) {
  try {
    const existing = await User.findOne({ email: String(req.body.email || "").trim().toLowerCase() });
    if (existing) throw new AppError("An account with this email already exists", 409, "USER_EXISTS");
    const user = await User.create({
      name: req.body.name,
      email: String(req.body.email || "").trim().toLowerCase(),
      password: req.body.password,
      role: req.body.role || "staff",
      roleId: req.body.roleId || null,
      representativeId: req.body.representativeId || null,
      customerId: req.body.customerId || null,
      phone: req.body.phone || "",
      address: req.body.address || "",
      companyName: typeof req.body.companyName === "string" ? req.body.companyName.trim() : "",
      companyId: req.body.companyId || null,
      customPermissions: Array.isArray(req.body.customPermissions) ? req.body.customPermissions : [],
      isActive: req.body.isActive !== false,
    });
    if (user.role === "customer" && !user.customerId) {
      await ensureLinkedCustomerForUser(user);
    }
    res.status(201).json(user);
  } catch (error) {
    next(error);
  }
}

async function updateUser(req, res, next) {
  try {
    const user = await User.findById(req.params.id).select("+password");
    if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");

    if (typeof req.body.name === "string" && req.body.name.trim()) {
      user.name = req.body.name.trim();
    }
    if (typeof req.body.companyName === "string") {
      user.companyName = req.body.companyName.trim();
    }
    if (["admin", "manager", "accountant", "company", "cashier", "staff", "customer"].includes(req.body.role)) {
      user.role = req.body.role;
    }
    if (req.body.roleId !== undefined) {
      user.roleId = req.body.roleId || null;
    }
    if (req.body.representativeId !== undefined) {
      user.representativeId = req.body.representativeId || null;
    }
    if (req.body.customerId !== undefined) {
      user.customerId = req.body.customerId || null;
    }
    if (Array.isArray(req.body.customPermissions)) {
      user.customPermissions = req.body.customPermissions;
    }
    if (typeof req.body.isActive === "boolean") {
      user.isActive = req.body.isActive;
    }
    if (typeof req.body.password === "string" && req.body.password.length >= 6) {
      user.password = req.body.password;
    }

    await user.save();
    invalidateUserCache(user._id);
    if (user.role === "customer" && !user.customerId) {
      await ensureLinkedCustomerForUser(user);
    }
    res.json(user);
  } catch (error) {
    next(error);
  }
}

async function deleteUser(req, res, next) {
  try {
    const targetId = String(req.params.id || "").trim();
    if (!mongoose.Types.ObjectId.isValid(targetId)) {
      throw new AppError("معرّف المستخدم غير صالح.", 400, "INVALID_USER_ID");
    }
    if (String(req.user?._id) === targetId) {
      throw new AppError("لا يمكنك حذف حسابك الحالي الذي تسجّل به الدخول.", 400, "CANNOT_DELETE_SELF");
    }

    const user = await User.findById(targetId);
    if (!user) throw new AppError("الحساب غير موجود.", 404, "USER_NOT_FOUND");

    await User.deleteOne({ _id: user._id });
    invalidateUserCache(user._id);

    await logAudit({
      companyId: user.companyId || req.user?.companyId || null,
      userId: req.user?._id,
      action: "USER_DELETED",
      entityType: "User",
      entityId: String(user._id),
      metadata: { email: user.email, role: user.role },
    }).catch(() => {});

    return res.json({ message: "تم حذف الحساب بنجاح.", deletedId: String(user._id) });
  } catch (error) {
    return next(error);
  }
}

async function listRepresentatives(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const items = await Representative.find({ companyId })
      .populate("linkedCustomerIds", "name phone email")
      .populate("linkedCashierIds", "name email role")
      .populate("linkedAccountIds", "code nameAr nameEn")
      .sort({ code: 1 });
    res.json(items);
  } catch (error) {
    next(error);
  }
}

async function createRepresentative(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const payload = {
      companyId,
      code: String(req.body.code || "").trim().toUpperCase(),
      nameAr: String(req.body.nameAr || "").trim(),
      nameEn: String(req.body.nameEn || "").trim(),
      phone: String(req.body.phone || "").trim(),
      email: String(req.body.email || "").trim().toLowerCase(),
      linkedCustomerIds: Array.isArray(req.body.linkedCustomerIds) ? req.body.linkedCustomerIds : [],
      linkedCashierIds: Array.isArray(req.body.linkedCashierIds) ? req.body.linkedCashierIds : [],
      linkedAccountIds: Array.isArray(req.body.linkedAccountIds) ? req.body.linkedAccountIds : [],
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
    };
    const item = await Representative.create(payload);
    if (payload.linkedCashierIds.length > 0) {
      await User.updateMany(
        { _id: { $in: payload.linkedCashierIds } },
        { $set: { representativeId: item._id } }
      );
    }
    const populated = await Representative.findById(item._id)
      .populate("linkedCustomerIds", "name phone email")
      .populate("linkedCashierIds", "name email role")
      .populate("linkedAccountIds", "code nameAr nameEn");
    res.status(201).json(populated);
  } catch (error) {
    next(error);
  }
}

async function updateRepresentative(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const item = await Representative.findOne({ _id: req.params.id, companyId });
    if (!item) {
      throw new AppError("Representative not found", 404, "REPRESENTATIVE_NOT_FOUND");
    }

    if (typeof req.body.code === "string" && req.body.code.trim()) {
      item.code = req.body.code.trim().toUpperCase();
    }
    if (typeof req.body.nameAr === "string" && req.body.nameAr.trim()) {
      item.nameAr = req.body.nameAr.trim();
    }
    if (typeof req.body.nameEn === "string") {
      item.nameEn = req.body.nameEn.trim();
    }
    if (typeof req.body.phone === "string") {
      item.phone = req.body.phone.trim();
    }
    if (typeof req.body.email === "string") {
      item.email = req.body.email.trim().toLowerCase();
    }
    if (typeof req.body.isActive === "boolean") {
      item.isActive = req.body.isActive;
    }
    if (Array.isArray(req.body.linkedCustomerIds)) {
      item.linkedCustomerIds = req.body.linkedCustomerIds;
    }
    if (Array.isArray(req.body.linkedAccountIds)) {
      item.linkedAccountIds = req.body.linkedAccountIds;
    }
    if (Array.isArray(req.body.linkedCashierIds)) {
      item.linkedCashierIds = req.body.linkedCashierIds;
      await User.updateMany(
        { representativeId: item._id, _id: { $nin: item.linkedCashierIds } },
        { $set: { representativeId: null } }
      );
      if (item.linkedCashierIds.length > 0) {
        await User.updateMany(
          { _id: { $in: item.linkedCashierIds } },
          { $set: { representativeId: item._id } }
        );
      }
    }

    await item.save();
    const populated = await Representative.findById(item._id)
      .populate("linkedCustomerIds", "name phone email")
      .populate("linkedCashierIds", "name email role")
      .populate("linkedAccountIds", "code nameAr nameEn");
    res.json(populated);
  } catch (error) {
    next(error);
  }
}

async function deleteRepresentative(req, res, next) {
  try {
    const companyId = await resolveCompanyId(req);
    const item = await Representative.findOneAndDelete({ _id: req.params.id, companyId });
    if (!item) {
      throw new AppError("Representative not found", 404, "REPRESENTATIVE_NOT_FOUND");
    }
    await User.updateMany({ representativeId: item._id }, { $set: { representativeId: null } });
    res.json({ message: "Representative deleted successfully", deletedId: String(item._id) });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  resolveCompanyId,
  bootstrapErp,
  listCompanies,
  createCompany,
  updateCompany,
  listBranches,
  createBranch,
  listCostCenters,
  createCostCenter,
  listCurrencies,
  updateCurrencyRate,
  listRoles,
  createRole,
  updateRole,
  listAuditLogs,
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  listRepresentatives,
  createRepresentative,
  updateRepresentative,
  deleteRepresentative,
};
