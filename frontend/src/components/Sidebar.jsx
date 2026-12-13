import { memo, useMemo, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import Logo from "./Logo";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { canAccessRoute, hasUserPermission } from "../utils/permissions";

const icons = {
  dashboard: <i className="fa-solid fa-table-cells-large" />,
  crmErp: <i className="fa-solid fa-handshake" />,
  customers: <i className="fa-solid fa-users" />,
  products: <i className="fa-solid fa-boxes-stacked" />,
  sales: <i className="fa-solid fa-chart-line" />,
  salesErp: <i className="fa-solid fa-file-invoice" />,
  purchases: <i className="fa-solid fa-cart-shopping" />,
  purchasingErp: <i className="fa-solid fa-truck-field" />,
  returns: <i className="fa-solid fa-rotate-left" />,
  stock: <i className="fa-solid fa-right-left" />,
  expenses: <i className="fa-solid fa-wallet" />,
  accounting: <i className="fa-solid fa-file-invoice-dollar" />,
  generalLedger: <i className="fa-solid fa-scale-balanced" />,
  treasury: <i className="fa-solid fa-vault" />,
  taxEta: <i className="fa-solid fa-stamp" />,
  reports: <i className="fa-solid fa-chart-pie" />,
  hr: <i className="fa-solid fa-people-group" />,
  assetsProjects: <i className="fa-solid fa-building-shield" />,
  settings: <i className="fa-solid fa-gear" />,
  profile: <i className="fa-solid fa-user-shield" />,
  masterData: <i className="fa-solid fa-address-card" />,
  pos: <i className="fa-solid fa-cash-register" />,
  store: <i className="fa-solid fa-store" />,
};

function Sidebar({ isOpen = false, onClose }) {
  const { user } = useAuth();
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const location = useLocation();
  const isCustomer = user?.role === "customer";
  const canManageCompanySettings = hasUserPermission(user, "settings.company.manage");

  const customerNavItems = useMemo(
    () => [
      {
        tab: "overview",
        to: "/customer-portal?tab=overview",
        icon: "dashboard",
        label: isArabic ? "ملخص حسابي" : "My Dashboard",
      },
      {
        tab: "shop",
        to: "/customer-portal?tab=shop",
        icon: "store",
        label: isArabic ? "تصفح الأصناف وطلب أوردر" : "Browse & Place Order",
      },
      {
        tab: "invoices",
        to: "/customer-portal?tab=invoices",
        icon: "salesErp",
        label: isArabic ? "فواتيري وكشف الحساب" : "Invoices & Statement",
      },
      {
        tab: "returns",
        to: "/customer-portal?tab=returns",
        icon: "returns",
        label: isArabic ? "مرتجعاتي" : "My Returns",
      },
    ],
    [isArabic]
  );

  const menuGroups = useMemo(() => {
    if (isCustomer) return [];

    const rawGroups = [
      {
        id: "overview",
        title: isArabic ? "الرئيسية" : "OVERVIEW",
        icon: "fa-compass",
        items: [
          { path: "/dashboard", icon: "dashboard", label: isArabic ? "لوحة التحكم" : "Dashboard" },
          { path: "/crm-erp", icon: "crmErp", label: isArabic ? "مؤشرات ERP و CRM" : "ERP KPIs & CRM" },
        ],
      },
      {
        id: "finance",
        title: isArabic ? "المالية والمحاسبة (EAS)" : "FINANCE & ACCOUNTING",
        icon: "fa-landmark",
        items: [
          { path: "/general-ledger", icon: "generalLedger", label: isArabic ? "المحاسبة العامة" : "General Ledger" },
          { path: "/treasury", icon: "treasury", label: isArabic ? "الصندوق والبنوك والسندات" : "Cash, Banks & Vouchers" },
          { path: "/tax-eta", icon: "taxEta", label: isArabic ? "الضرائب و ETA" : "Taxes & ETA" },
          { path: "/reports", icon: "reports", label: isArabic ? "التقارير المالية (EAS)" : "Financial Reports" },
          { path: "/expenses", icon: "expenses", label: isArabic ? "المصروفات" : "Expenses" },
          { path: "/accounting", icon: "accounting", label: isArabic ? "ملخص الحسابات" : "Accounting Summary" },
        ],
      },
      {
        id: "sales_ops",
        title: isArabic ? "المبيعات والعملاء" : "SALES & CUSTOMERS",
        icon: "fa-bag-shopping",
        items: [
          { path: "/pos-workspace", icon: "pos", label: isArabic ? "نقاط البيع والورديات والتقارير" : "POS, Shifts & Reports" },
          { path: "/sales-erp", icon: "salesErp", label: isArabic ? "المبيعات الضريبية و POS" : "Tax Sales & POS" },
          { path: "/sales", icon: "sales", label: isArabic ? "المبيعات السريعة" : "Quick Sales" },
          { path: "/customers", icon: "customers", label: isArabic ? "العملاء" : "Customers" },
          { path: "/returns", icon: "returns", label: isArabic ? "المرتجعات" : "Returns" },
        ],
      },
      {
        id: "supply",
        title: isArabic ? "المشتريات والمخازن" : "PURCHASING & INVENTORY",
        icon: "fa-warehouse",
        items: [
          { path: "/purchasing-erp", icon: "purchasingErp", label: isArabic ? "الموردون والاعتمادات" : "Suppliers & LCs" },
          { path: "/purchases", icon: "purchases", label: isArabic ? "المشتريات السريعة" : "Quick Purchases" },
          { path: "/products", icon: "products", label: isArabic ? "المنتجات" : "Products" },
          { path: "/stock-movements", icon: "stock", label: isArabic ? "حركات المخزون" : "Stock Movements" },
        ],
      },
      {
        id: "enterprise",
        title: isArabic ? "الموارد والأصول والمشاريع" : "HR, ASSETS & PROJECTS",
        icon: "fa-briefcase",
        items: [
          { path: "/hr-payroll", icon: "hr", label: isArabic ? "الموارد البشرية والرواتب" : "HR & Payroll" },
          { path: "/assets-projects", icon: "assetsProjects", label: isArabic ? "الأصول والمشاريع" : "Assets & Projects" },
          { path: "/master-data", icon: "masterData", label: isArabic ? "البيانات والمستخدمون والصلاحيات" : "Master Data, Users & Permissions" },
        ],
      },
    ];

    return rawGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => canAccessRoute(user, item.path)),
      }))
      .filter((group) => group.items.length > 0);
  }, [isArabic, isCustomer, user]);

  const activeGroupId = useMemo(() => {
    const found = menuGroups.find((g) => g.items.some((i) => location.pathname.startsWith(i.path)));
    return found ? found.id : menuGroups[0]?.id || "overview";
  }, [location.pathname, menuGroups]);

  const [openGroupId, setOpenGroupId] = useState(null);
  const currentOpenId = openGroupId ?? activeGroupId;

  const toggleGroup = (id) => {
    setOpenGroupId((prev) => {
      const effective = prev ?? activeGroupId;
      return effective === id ? "" : id;
    });
  };

  const currentPortalTab = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.get("tab") || "overview";
  }, [location.search]);

  return (
    <aside
      className={`sidebar ${isOpen ? "open" : ""}`}
      aria-label={isArabic ? "القائمة الجانبية" : "Sidebar Navigation"}
    >
      <div className="sidebar-brand">
        <Logo />
        <div className="sidebar-brand-caption">
          {isCustomer
            ? isArabic
              ? "بوابة العميل الخاصة"
              : "CUSTOMER PORTAL"
            : isArabic
              ? "نظام إدارة الأعمال ERP"
              : "ENTERPRISE ERP"}
        </div>
      </div>

      <nav className="sidebar-menu sidebar-menu-clean" aria-label={isArabic ? "القائمة الرئيسية" : "Main menu"}>
        {isCustomer ? (
          <div className="sidebar-group">
            <div className="sidebar-label">{isArabic ? "خدمات حسابي" : "MY ACCOUNT"}</div>
            <div className="sidebar-group-items">
              {customerNavItems.map((item) => {
                const isActive =
                  location.pathname === "/customer-portal" && currentPortalTab === item.tab;
                return (
                  <Link
                    key={item.tab}
                    to={item.to}
                    onClick={() => onClose?.()}
                    className={`menu-item ${isActive ? "active" : ""}`}
                  >
                    <span className="menu-icon" aria-hidden="true">
                      {icons[item.icon]}
                    </span>
                    <span className="menu-item-label">{item.label}</span>
                    {isActive && <span className="menu-active-indicator" />}
                  </Link>
                );
              })}
            </div>
          </div>
        ) : (
          menuGroups.map((group) => {
            const isOverview = group.id === "overview";
            const isExpanded = isOverview || currentOpenId === group.id;

            return (
              <div className="sidebar-group sidebar-accordion-group" key={group.id}>
                {isOverview ? (
                  <div className="sidebar-label">{group.title}</div>
                ) : (
                  <button
                    type="button"
                    className={`sidebar-accordion-trigger ${isExpanded ? "expanded" : ""}`}
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={isExpanded}
                  >
                    <span className="sidebar-accordion-title">
                      <i className={`fa-solid ${group.icon}`} aria-hidden="true" />
                      <span>{group.title}</span>
                    </span>
                    <i
                      className={`fa-solid fa-chevron-${isExpanded ? "up" : "down"} sidebar-accordion-chevron`}
                      aria-hidden="true"
                    />
                  </button>
                )}

                {isExpanded && (
                  <div className={`sidebar-group-items ${isOverview ? "" : "sidebar-submenu-tree"}`}>
                    {group.items.map((item) => (
                      <NavLink
                        key={item.path}
                        to={item.path}
                        onClick={() => {
                          setOpenGroupId(group.id);
                          onClose?.();
                        }}
                        className={({ isActive }) => `menu-item ${isActive ? "active" : ""}`}
                      >
                        {({ isActive }) => (
                          <>
                            <span className="menu-icon" aria-hidden="true">
                              {icons[item.icon]}
                            </span>
                            <span className="menu-item-label">{item.label}</span>
                            {isActive && <span className="menu-active-indicator" />}
                          </>
                        )}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </nav>

      <div className="sidebar-bottom">
        {isCustomer ? (
          <Link
            to="/customer-portal?tab=profile"
            onClick={onClose}
            className={`menu-item ${
              location.pathname === "/customer-portal" && currentPortalTab === "profile" ? "active" : ""
            }`}
          >
            <span className="menu-icon" aria-hidden="true">
              {icons.profile}
            </span>
            <span className="menu-item-label">
              {isArabic ? "بياناتي والأمان" : "My Profile & Security"}
            </span>
            {location.pathname === "/customer-portal" && currentPortalTab === "profile" && (
              <span className="menu-active-indicator" />
            )}
          </Link>
        ) : (
          <NavLink
            to="/settings"
            onClick={onClose}
            className={({ isActive }) => `menu-item ${isActive ? "active" : ""}`}
          >
            {({ isActive }) => (
              <>
                <span className="menu-icon" aria-hidden="true">
                  {canManageCompanySettings ? icons.settings : icons.profile}
                </span>
                <span className="menu-item-label">
                  {canManageCompanySettings
                    ? isArabic
                      ? "الإعدادات"
                      : "Settings"
                    : isArabic
                      ? "ملفي الشخصي"
                      : "My Profile"}
                </span>
                {isActive && <span className="menu-active-indicator" />}
              </>
            )}
          </NavLink>
        )}

        <div className="sidebar-version">
          <span className="version-dot" aria-hidden="true" />
          <div className="sidebar-version-text">
            <strong>{isCustomer ? (isArabic ? "بوابة عملاء ميزان" : "Mizan Customer Portal") : "NEXORA Egyptian ERP"}</strong>
            <span>
              {isCustomer
                ? isArabic
                  ? "حساب عميل مؤمّن"
                  : "Verified Client Account"
                : isArabic
                  ? "الإصدار 2.9 · EAS & ETA"
                  : "Version 2.9 · EAS & ETA"}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}

export default memo(Sidebar);
