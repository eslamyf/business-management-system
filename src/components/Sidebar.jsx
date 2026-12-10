import { memo, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import Logo from "./Logo";
import { useLanguage } from "../context/languageContext";
import { useData } from "../context/dataContext";

const icons = {
  dashboard: <i className="fa-solid fa-table-cells-large" />,
  customers: <i className="fa-solid fa-users" />,
  products: <i className="fa-solid fa-boxes-stacked" />,
  sales: <i className="fa-solid fa-receipt" />,
  purchases: <i className="fa-solid fa-cart-flatbed" />,
  returns: <i className="fa-solid fa-rotate-left" />,
  stock: <i className="fa-solid fa-right-left" />,
  expenses: <i className="fa-solid fa-money-check-dollar" />,
  accounting: <i className="fa-solid fa-scale-balanced" />,
  settings: <i className="fa-solid fa-gear" />,
};

function Sidebar({ isOpen = false, onClose }) {
  const { language } = useLanguage();
  const { settings } = useData();
  const isArabic = language === "ar";
  const [menuFilter, setMenuFilter] = useState("");

  const companyDisplay = useMemo(() => {
    if (isArabic) return settings?.companyName || "ميزان لإدارة الأعمال";
    return settings?.companyNameEn || "Mizan Business Suite";
  }, [isArabic, settings]);

  const menuGroups = useMemo(
    () => [
      {
        title: isArabic ? "الرئيسية" : "OVERVIEW",
        items: [
          { path: "/dashboard", icon: "dashboard", label: isArabic ? "لوحة التحكم" : "Dashboard" },
        ],
      },
      {
        title: isArabic ? "البيع والعملاء" : "SALES & CRM",
        items: [
          { path: "/customers", icon: "customers", label: isArabic ? "العملاء" : "Customers" },
          { path: "/sales", icon: "sales", label: isArabic ? "فواتير البيع" : "Sales Invoices" },
          { path: "/returns", icon: "returns", label: isArabic ? "المرتجعات" : "Sales Returns" },
        ],
      },
      {
        title: isArabic ? "الشراء والمخزن" : "INVENTORY & SUPPLY",
        items: [
          { path: "/products", icon: "products", label: isArabic ? "الأصناف والمنتجات" : "Products" },
          { path: "/purchases", icon: "purchases", label: isArabic ? "فواتير الشراء" : "Purchases" },
          { path: "/stock-movements", icon: "stock", label: isArabic ? "حركة المخزن" : "Stock Ledger" },
        ],
      },
      {
        title: isArabic ? "الخزنة والحسابات" : "FINANCE & VOUCHERS",
        items: [
          { path: "/expenses", icon: "expenses", label: isArabic ? "المصروفات وأذون الصرف" : "Expenses & Vouchers" },
          { path: "/accounting", icon: "accounting", label: isArabic ? "الخزنة والحسابات" : "Accounting" },
        ],
      },
    ],
    [isArabic]
  );

  const visibleGroups = useMemo(() => {
    const q = menuFilter.trim().toLowerCase();
    if (!q) return menuGroups;
    return menuGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => item.label.toLowerCase().includes(q)),
      }))
      .filter((group) => group.items.length > 0);
  }, [menuGroups, menuFilter]);

  return (
    <aside
      className={`sidebar ${isOpen ? "open" : ""}`}
      aria-label={isArabic ? "القائمة الجانبية" : "Sidebar Navigation"}
    >
      <div className="sidebar-brand">
        <Logo />
        <div className="sidebar-org-sub" title={companyDisplay}>
          {companyDisplay}
        </div>
      </div>

      <div className="sidebar-quick-search">
        <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
        <input
          type="text"
          value={menuFilter}
          onChange={(e) => setMenuFilter(e.target.value)}
          placeholder={isArabic ? "دوّر في القايمة..." : "Filter menu..."}
          aria-label={isArabic ? "تصفية القائمة" : "Filter menu"}
        />
        {menuFilter ? (
          <button
            type="button"
            className="nav-search-clear"
            onClick={() => setMenuFilter("")}
            aria-label={isArabic ? "مسح" : "Clear"}
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        ) : (
          <kbd>Ctrl+K</kbd>
        )}
      </div>

      <nav className="sidebar-menu" aria-label={isArabic ? "القائمة الرئيسية" : "Main menu"}>
        {visibleGroups.map((group) => (
          <div className="sidebar-group" key={group.title}>
            <div className="sidebar-label">{group.title}</div>

            <div className="sidebar-group-items">
              {group.items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={onClose}
                  className={({ isActive }) => `menu-item ${isActive ? "active" : ""}`}
                >
                  <span className="menu-icon" aria-hidden="true">
                    {icons[item.icon]}
                  </span>
                  <span className="menu-item-label">{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-label">
          {isArabic ? "إدارة النظام" : "SYSTEM"}
        </div>

        <NavLink
          to="/settings"
          onClick={onClose}
          className={({ isActive }) => `menu-item ${isActive ? "active" : ""}`}
        >
          <span className="menu-icon" aria-hidden="true">
            {icons.settings}
          </span>
          <span className="menu-item-label">
            {isArabic ? "الإعدادات" : "Settings"}
          </span>
        </NavLink>

        <div className="sidebar-version">
          <span className="version-dot" aria-hidden="true" />
          <div className="sidebar-version-text">
            <strong>{isArabic ? "برنامج ميزان" : "Mizan ERP"}</strong>
            <span>
              {isArabic ? "الإصدار 2.0 · شغال" : "v2.0 · Live DB"}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}

export default memo(Sidebar);
