import { memo, useMemo } from "react";
import { NavLink } from "react-router-dom";
import Logo from "./Logo";
import { useLanguage } from "../context/languageContext";

const icons = {
  dashboard: <i className="fa-solid fa-table-cells-large" />,
  customers: <i className="fa-solid fa-users" />,
  products: <i className="fa-solid fa-boxes-stacked" />,
  sales: <i className="fa-solid fa-chart-line" />,
  purchases: <i className="fa-solid fa-cart-shopping" />,
  returns: <i className="fa-solid fa-rotate-left" />,
  stock: <i className="fa-solid fa-right-left" />,
  expenses: <i className="fa-solid fa-wallet" />,
  accounting: <i className="fa-solid fa-file-invoice-dollar" />,
  settings: <i className="fa-solid fa-gear" />,
};

function Sidebar({ isOpen = false, onClose }) {
  const { language } = useLanguage();
  const isArabic = language === "ar";

  const menuGroups = useMemo(
    () => [
      {
        title: isArabic ? "الرئيسية" : "OVERVIEW",
        items: [
          { path: "/dashboard", icon: "dashboard", label: isArabic ? "لوحة التحكم" : "Dashboard" },
        ],
      },
      {
        title: isArabic ? "إدارة الأعمال" : "BUSINESS MANAGEMENT",
        items: [
          { path: "/customers", icon: "customers", label: isArabic ? "العملاء" : "Customers" },
          { path: "/products", icon: "products", label: isArabic ? "المنتجات" : "Products" },
          { path: "/sales", icon: "sales", label: isArabic ? "المبيعات" : "Sales" },
          { path: "/purchases", icon: "purchases", label: isArabic ? "المشتريات" : "Purchases" },
        ],
      },
      {
        title: isArabic ? "المخزون والمالية" : "INVENTORY & FINANCE",
        items: [
          { path: "/returns", icon: "returns", label: isArabic ? "المرتجعات" : "Returns" },
          { path: "/stock-movements", icon: "stock", label: isArabic ? "حركات المخزون" : "Stock Movements" },
          { path: "/expenses", icon: "expenses", label: isArabic ? "المصروفات" : "Expenses" },
          { path: "/accounting", icon: "accounting", label: isArabic ? "الحسابات" : "Accounting" },
        ],
      },
    ],
    [isArabic]
  );

  return (
    <aside
      className={`sidebar ${isOpen ? "open" : ""}`}
      aria-label={isArabic ? "القائمة الجانبية" : "Sidebar Navigation"}
    >
      <div className="sidebar-brand">
        <Logo />
        <div className="sidebar-brand-caption">
          {isArabic ? "نظام إدارة الأعمال" : "BUSINESS MANAGEMENT"}
        </div>
      </div>

      <nav className="sidebar-menu" aria-label={isArabic ? "القائمة الرئيسية" : "Main menu"}>
        {menuGroups.map((group) => (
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
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-label">
          {isArabic ? "تفضيلات النظام" : "PREFERENCES"}
        </div>

        <NavLink
          to="/settings"
          onClick={onClose}
          className={({ isActive }) => `menu-item ${isActive ? "active" : ""}`}
        >
          {({ isActive }) => (
            <>
              <span className="menu-icon" aria-hidden="true">
                {icons.settings}
              </span>
              <span className="menu-item-label">
                {isArabic ? "الإعدادات" : "Settings"}
              </span>
              {isActive && <span className="menu-active-indicator" />}
            </>
          )}
        </NavLink>

        <div className="sidebar-version">
          <span className="version-dot" aria-hidden="true" />
          <div className="sidebar-version-text">
            <strong>NEXORA Enterprise</strong>
            <span>
              {isArabic ? "الإصدار 2.0 · متصل بـ MongoDB" : "Version 2.0 · MongoDB Live"}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}

export default memo(Sidebar);
