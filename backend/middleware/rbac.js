const Role = require("../models/Role");
const AppError = require("../errors/AppError");

const PERMISSION_CATALOG = [
  // Organization & System
  "org.companies.view",
  "org.companies.manage",
  "org.branches.view",
  "org.branches.manage",
  "org.roles.view",
  "org.roles.manage",
  "org.audit.view",
  "settings.company.manage",

  // Accounting Core
  "accounting.coa.view",
  "accounting.coa.manage",
  "accounting.journals.view",
  "accounting.journals.create",
  "accounting.journals.post",
  "accounting.journals.reverse",
  "accounting.fiscal.view",
  "accounting.fiscal.manage",
  "accounting.reports.view",
  "accounting.integrity.run",

  // Cash, Banks, Vouchers & Expenses
  "treasury.vouchers.view",
  "treasury.vouchers.create",
  "treasury.vouchers.post",
  "treasury.checks.manage",
  "treasury.reconciliation.manage",
  "expenses.view",
  "expenses.manage",

  // Sales, POS, Purchases, Inventory, Taxes, HR, Assets, Projects, CRM
  "pos.use",
  "pos.reports.view",
  "sales.view",
  "sales.manage",
  "sales.eta.submit",
  "customers.view",
  "customers.manage",
  "returns.view",
  "returns.manage",
  "purchases.view",
  "purchases.manage",
  "inventory.view",
  "inventory.manage",
  "hr.view",
  "hr.payroll.manage",
  "assets.view",
  "assets.manage",
  "projects.view",
  "projects.manage",
  "crm.view",
  "crm.manage",

  // Customer Self-Service Portal
  "portal.view",
  "portal.orders.create",
  "portal.returns.create",
];

// Default permissions fallback for roles when user has no custom roleId assigned
const LEGACY_ROLE_PERMISSIONS = {
  admin: ["*"],
  manager: [
    "org.companies.view",
    "org.branches.view",
    "org.audit.view",
    "settings.company.manage",
    "accounting.coa.view",
    "accounting.coa.manage",
    "accounting.journals.view",
    "accounting.journals.create",
    "accounting.journals.post",
    "accounting.journals.reverse",
    "accounting.fiscal.view",
    "accounting.fiscal.manage",
    "accounting.reports.view",
    "accounting.integrity.run",
    "treasury.vouchers.view",
    "treasury.vouchers.create",
    "treasury.vouchers.post",
    "treasury.checks.manage",
    "treasury.reconciliation.manage",
    "expenses.view",
    "expenses.manage",
    "pos.reports.view",
    "sales.view",
    "sales.manage",
    "sales.eta.submit",
    "customers.view",
    "customers.manage",
    "returns.view",
    "returns.manage",
    "purchases.view",
    "purchases.manage",
    "inventory.view",
    "inventory.manage",
    "assets.view",
    "assets.manage",
    "projects.view",
    "projects.manage",
    "crm.view",
  ],
  accountant: [
    "org.companies.view",
    "org.branches.view",
    "accounting.coa.view",
    "accounting.coa.manage",
    "accounting.journals.view",
    "accounting.journals.create",
    "accounting.journals.post",
    "accounting.journals.reverse",
    "accounting.fiscal.view",
    "accounting.reports.view",
    "accounting.integrity.run",
    "treasury.vouchers.view",
    "treasury.vouchers.create",
    "treasury.vouchers.post",
    "treasury.checks.manage",
    "treasury.reconciliation.manage",
    "expenses.view",
    "expenses.manage",
    "sales.view",
    "sales.eta.submit",
    "customers.view",
    "returns.view",
    "purchases.view",
    "assets.view",
  ],
  cashier: [
    "pos.use",
    "pos.reports.view",
    "sales.view",
    "sales.manage",
    "customers.view",
    "customers.manage",
    "returns.view",
    "returns.manage",
    "inventory.view",
  ],
  staff: [
    "sales.view",
    "sales.manage",
    "customers.view",
    "customers.manage",
    "returns.view",
    "returns.manage",
    "inventory.view",
    "crm.view",
  ],
  company: [
    "portal.view",
    "portal.orders.create",
    "portal.returns.create",
    "sales.view",
    "customers.view",
    "inventory.view",
  ],
  customer: [
    "portal.view",
    "portal.orders.create",
    "portal.returns.create",
  ],
};

async function resolveUserPermissions(user) {
  if (!user) return new Set();
  if (user.role === "admin") return new Set(["*"]);
  if (user.role === "customer") {
    return new Set(LEGACY_ROLE_PERMISSIONS.customer);
  }

  // If the admin explicitly configured customPermissions for a non-admin user
  // (without a custom roleId), treat them as the exact allowlist of features.
  if (Array.isArray(user.customPermissions) && user.customPermissions.length > 0 && !user.roleId) {
    return new Set(user.customPermissions);
  }

  const perms = new Set(user.customPermissions || []);
  if (user.roleId) {
    const roleDoc = await Role.findById(user.roleId).lean();
    if (roleDoc && roleDoc.isActive) {
      for (const perm of roleDoc.permissions || []) {
        perms.add(perm);
      }
    }
  } else {
    for (const perm of LEGACY_ROLE_PERMISSIONS[user.role] || []) {
      perms.add(perm);
    }
  }

  return perms;
}

async function serializeUserWithPermissions(user) {
  if (!user) return null;
  const plain = typeof user.toJSON === "function" ? user.toJSON() : { ...user };
  const permSet = await resolveUserPermissions(user);
  plain.permissions = Array.from(permSet);
  return plain;
}

function hasPermission(permSet, requiredPermission) {
  if (permSet.has("*")) return true;
  if (permSet.has(requiredPermission)) return true;
  const [modulePrefix] = requiredPermission.split(".");
  if (permSet.has(`${modulePrefix}.*`)) return true;
  return false;
}

function requirePermission(...requiredPermissions) {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return next(new AppError("Authentication required", 401, "UNAUTHORIZED"));
      }

      if (!req.userPermissions) {
        req.userPermissions = await resolveUserPermissions(req.user);
      }

      const allowed = requiredPermissions.some((perm) =>
        hasPermission(req.userPermissions, perm)
      );

      if (!allowed) {
        return next(
          new AppError(
            "You do not have permission to perform this action",
            403,
            "FORBIDDEN"
          )
        );
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = {
  PERMISSION_CATALOG,
  LEGACY_ROLE_PERMISSIONS,
  resolveUserPermissions,
  serializeUserWithPermissions,
  hasPermission,
  requirePermission,
};
