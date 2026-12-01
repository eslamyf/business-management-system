
import Logo from "./Logo";
import { useLanguage } from "../LanguageContext";

export default function Sidebar({ activePage, onNavigate }) {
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
    <aside className="sidebar">
      <div className="sidebar-brand">
        <Logo />
      </div>

      <div className="sidebar-label">
        {isArabic ? "القائمة الرئيسية" : "MAIN MENU"}
      </div>

      <nav className="sidebar-menu">
        {menuItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`menu-item ${activePage === item.id ? "active" : ""}`}
            onClick={() => onNavigate(item.id)}
          >
            <span className="menu-icon">{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-label">
          {isArabic ? "النظام" : "SYSTEM"}
        </div>

        <button type="button" className="menu-item">
          <span className="menu-icon">⚙</span>
          {isArabic ? "الإعدادات" : "Settings"}
        </button>

        <div className="sidebar-version">
          <span className="version-dot"></span>
          NEXORA Enterprise v1.0
        </div>
      </div>
    </aside>
  );
}
