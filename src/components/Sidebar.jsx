import Logo from "./Logo";
import { useLanguage } from "../LanguageContext";

export default function Sidebar({ activePage, onNavigate, isOpen = false }) {
  const { language } = useLanguage();
  const isArabic = language === "ar";

  const menuItems = [
    { id: "dashboard", icon: "▦", label: isArabic ? "لوحة التحكم" : "Dashboard" },
    { id: "customers", icon: "♙", label: isArabic ? "العملاء" : "Customers" },
    { id: "products", icon: "◈", label: isArabic ? "المنتجات" : "Products" },
    { id: "sales", icon: "↗", label: isArabic ? "المبيعات" : "Sales" },
    { id: "purchases", icon: "🛒", label: isArabic ? "المشتريات" : "Purchases" },
    { id: "returns", icon: "↩", label: isArabic ? "المرتجعات" : "Returns" },
    { id: "stockMovements", icon: "⇄", label: isArabic ? "حركات المخزون" : "Stock Movements" },
    { id: "expenses", icon: "↘", label: isArabic ? "المصروفات" : "Expenses" },
    { id: "accounting", icon: "▤", label: isArabic ? "الحسابات" : "Accounting" },
  ];

  return (
    <aside
      className={`sidebar ${isOpen ? "open" : ""}`}
      aria-label={isArabic ? "القائمة الجانبية" : "Sidebar Navigation"}
    >
      <div className="sidebar-brand">
        <Logo />
      </div>

      <div className="sidebar-label">
        {isArabic ? "القائمة الرئيسية" : "MAIN MENU"}
      </div>

      <nav className="sidebar-menu">
        {menuItems.map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              className={`menu-item ${isActive ? "active" : ""}`}
              onClick={() => onNavigate(item.id)}
            >
              <span className="menu-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-label">
          {isArabic ? "النظام" : "SYSTEM"}
        </div>

        <button
          type="button"
          className={`menu-item ${activePage === "settings" ? "active" : ""}`}
          onClick={() => onNavigate && onNavigate("settings")}
        >
          <span className="menu-icon" aria-hidden="true">
            ⚙
          </span>
          <span>{isArabic ? "الإعدادات" : "Settings"}</span>
        </button>

        <div className="sidebar-version">
          <span className="version-dot" aria-hidden="true"></span>
          <span>
            NEXORA Enterprise v1.0 · {isArabic ? "متصل" : "Online"}
          </span>
        </div>
      </div>
    </aside>
  );
}
