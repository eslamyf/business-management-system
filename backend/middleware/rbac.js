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

  // Cash, Banks & Vouchers
  "treasury.vouchers.view",
  "treasury.vouchers.create",
  "treasury.vouchers.post",
  "treasury.checks.manage",
  "treasury.reconciliation.manage",

  // Sales, Purchases, Inventory, Taxes, HR, Assets, Projects, CRM
  "sales.view",
  "sales.manage",
  "sales.eta.submit",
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
];

// Default permissions fallback for legacy roles when user has no roleId assigned yet
const LEGACY_ROLE_PERMISSIONS = {
  admin: ["*"],
  manager: PERMISSION_CATALOG.filter((p) => !p.endsWith(".manage") || !p.startsWith("org.roles")),
  staff: [
    "org.companies.view",
    "org.branches.view",
    "accounting.coa.view",
    "accounting.journals.view",
    "accounting.journals.create",
    "accounting.fiscal.view",
    "accounting.reports.view",
    "treasury.vouchers.view",
    "treasury.vouchers.create",
    "sales.view",
    "sales.manage",
    "purchases.view",
    "inventory.view",
    "crm.view",
  ],
};

async function resolveUserPermissions(user) {
  if (!user) return new Set();
  if (user.role === "admin") return new Set(["*"]);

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
  resolveUserPermissions,
  hasPermission,
  requirePermission,
};
