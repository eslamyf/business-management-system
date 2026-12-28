export const ROLE_LABELS = {
  admin: { ar: "مدير النظام", en: "System Admin" },
  manager: { ar: "مدير", en: "Manager" },
  accountant: { ar: "محاسب", en: "Accountant" },
  company: { ar: "شركة", en: "Company" },
  cashier: { ar: "كاشير", en: "Cashier" },
  staff: { ar: "موظف", en: "Staff" },
  customer: { ar: "عميل", en: "Customer" },
};

const FALLBACK_ROLE_PERMISSIONS = {
  admin: ["*"],
  manager: [
    "org.companies.view",
    "org.branches.view",
    "org.audit.view",
    "settings.company.manage",
    "accounting.*",
    "treasury.*",
    "expenses.*",
    "pos.reports.view",
    "sales.*",
    "customers.*",
    "returns.*",
    "purchases.*",
    "inventory.*",
    "assets.*",
    "projects.*",
    "crm.view",
  ],
  accountant: [
    "org.companies.view",
    "org.branches.view",
    "accounting.*",
    "treasury.*",
    "expenses.*",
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
  customer: ["portal.view", "portal.orders.create", "portal.returns.create"],
};

export function getEffectivePermissionList(user) {
  if (!user) return [];
  if (user.role === "admin") return ["*"];
  if (user.role === "customer") return FALLBACK_ROLE_PERMISSIONS.customer;
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions;
  }
  return FALLBACK_ROLE_PERMISSIONS[user.role] || [];
}

export function hasUserPermission(user, ...requiredPermissions) {
  if (!user) return false;
  if (user.role === "admin") return true;
  const list = getEffectivePermissionList(user);
  if (list.includes("*")) return true;

  return requiredPermissions.some((reqPerm) => {
    if (!reqPerm) return false;
    if (list.includes(reqPerm)) return true;
    const [prefix] = reqPerm.split(".");
    return list.includes(`${prefix}.*`);
  });
}

/**
 * Route-level access rules:
 * - roles: explicit role whitelist (optional)
 * - excludeRoles: roles never allowed on this route
 * - anyPermissions: user must hold at least one of these permissions
 */
export const ROUTE_ACCESS_RULES = {
  "/customer-portal": {
    roles: ["customer", "admin"],
    anyPermissions: ["portal.view"],
  },
  "/dashboard": {
    excludeRoles: ["customer"],
  },
  "/crm-erp": {
    excludeRoles: ["customer"],
    anyPermissions: ["crm.view", "crm.manage"],
  },
  "/general-ledger": {
    excludeRoles: ["customer"],
    anyPermissions: ["accounting.coa.view", "accounting.journals.view"],
  },
  "/chart-of-accounts": {
    excludeRoles: ["customer"],
    anyPermissions: ["accounting.coa.view", "accounting.coa.manage"],
  },
  "/representatives": {
    excludeRoles: ["customer"],
    anyPermissions: ["org.roles.view", "org.roles.manage", "sales.view", "sales.manage", "pos.use"],
  },
  "/treasury": {
    excludeRoles: ["customer"],
    anyPermissions: ["treasury.vouchers.view", "treasury.checks.manage"],
  },
  "/tax-eta": {
    excludeRoles: ["customer"],
    anyPermissions: ["sales.eta.submit", "accounting.reports.view"],
  },
  "/reports": {
    excludeRoles: ["customer"],
    anyPermissions: ["accounting.reports.view"],
  },
  "/expenses": {
    excludeRoles: ["customer"],
    anyPermissions: ["expenses.view", "expenses.manage", "treasury.vouchers.view"],
  },
  "/accounting": {
    excludeRoles: ["customer"],
    anyPermissions: ["accounting.reports.view", "treasury.vouchers.view"],
  },
  "/pos-workspace": {
    excludeRoles: ["customer"],
    anyPermissions: ["pos.use", "pos.reports.view"],
  },
  "/sales-erp": {
    excludeRoles: ["customer"],
    anyPermissions: ["sales.eta.submit", "accounting.journals.view"],
  },
  "/sales": {
    excludeRoles: ["customer"],
    anyPermissions: ["sales.view", "sales.manage"],
  },
  "/customers": {
    excludeRoles: ["customer"],
    anyPermissions: ["customers.view", "customers.manage", "sales.view"],
  },
  "/returns": {
    excludeRoles: ["customer"],
    anyPermissions: ["returns.view", "returns.manage", "sales.view"],
  },
  "/purchasing-erp": {
    excludeRoles: ["customer"],
    anyPermissions: ["purchases.manage", "accounting.journals.view"],
  },
  "/purchases": {
    excludeRoles: ["customer"],
    anyPermissions: ["purchases.view", "purchases.manage"],
  },
  "/products": {
    excludeRoles: ["customer"],
    anyPermissions: ["inventory.view", "inventory.manage"],
  },
  "/items-catalog": {
    excludeRoles: ["customer"],
    anyPermissions: ["inventory.view", "inventory.manage"],
  },
  "/stock-movements": {
    excludeRoles: ["customer"],
    anyPermissions: ["inventory.manage", "accounting.reports.view"],
  },
  "/stock-adjustments/in": {
    excludeRoles: ["customer"],
    anyPermissions: ["inventory.manage", "inventory.view"],
  },
  "/stock-adjustments/out": {
    excludeRoles: ["customer"],
    anyPermissions: ["inventory.manage", "inventory.view"],
  },
  "/hr-payroll": {
    excludeRoles: ["customer"],
    anyPermissions: ["hr.view", "hr.payroll.manage"],
  },
  "/assets-projects": {
    excludeRoles: ["customer"],
    anyPermissions: ["assets.view", "projects.view"],
  },
  "/master-data": {
    excludeRoles: ["customer"],
    anyPermissions: ["org.roles.view", "org.roles.manage"],
  },
  "/settings": {
    excludeRoles: ["customer"],
  },
};

export function getDefaultRouteForUser(user) {
  if (!user) return "/login";
  if (user.role === "customer") return "/customer-portal";
  return "/dashboard";
}

export function canAccessRoute(user, rawPath) {
  if (!user) return false;
  const pathname = String(rawPath || "").split("?")[0];

  if (user.role === "customer") {
    return pathname === "/customer-portal";
  }

  if (user.role === "admin") {
    return true;
  }

  const rule = ROUTE_ACCESS_RULES[pathname];
  if (!rule) return true;

  if (Array.isArray(rule.excludeRoles) && rule.excludeRoles.includes(user.role)) {
    return false;
  }
  if (Array.isArray(rule.roles) && !rule.roles.includes(user.role)) {
    return false;
  }
  if (Array.isArray(rule.anyPermissions) && rule.anyPermissions.length > 0) {
    return hasUserPermission(user, ...rule.anyPermissions);
  }
  return true;
}
