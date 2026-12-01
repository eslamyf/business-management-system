
import Logo from "./Logo";
import { useLanguage } from "../LanguageContext";

const icons = {
  dashboard: (
    <svg viewBox="0 0 24 24" fill="none">
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <rect x="13" y="3" width="8" height="5" rx="2" />
      <rect x="13" y="10" width="8" height="11" rx="2" />
      <rect x="3" y="13" width="8" height="8" rx="2" />
    </svg>
  ),
  customers: (
    <svg viewBox="0 0 24 24" fill="none">
      <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="10" cy="7" r="4" />
      <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  products: (
    <svg viewBox="0 0 24 24" fill="none">
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 12 9 5 9-5M3 16l9 5 9-5M12 13v8" />
    </svg>
  ),
  sales: (
    <svg viewBox="0 0 24 24" fill="none">
      <path d="M3 17 9 11l4 4 8-9" />
      <path d="M15 6h6v6" />
    </svg>
  ),
  purchases: (
    <svg viewBox="0 0 24 24" fill="none">
      <path d="M3 3h2l2.4 12.2a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 8H6" />
      <circle cx="10" cy="21" r="1" />
      <circle cx="18" cy="21" r="1" />
    </svg>
  ),
  returns: (
    <svg viewBox="0 0 24 24" fill="none">
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-2" />
    </svg>
  ),
  stock: (
    <svg viewBox="0 0 24 24" fill="none">
      <path d="M4 7h16M4 17h16M8 4 4 7l4 3M16 14l4 3-4 3" />
    </svg>
  ),
  expenses: (
    <svg viewBox="0 0 24 24" fill="none">
      <path d="M12 3v18M17 7H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H7" />
    </svg>
  ),
  accounting: (
    <svg viewBox="0 0 24 24" fill="none">
      <path d="M7 3h10l4 4v14H3V3h4Z" />
      <path d="M7 3v5h10V3M7 13h10M7 17h7" />
    </svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="3" />
      <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.4-2.4 1.4-1.1a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.4 2.4-1.4 1.1a8 8 0 0 1 0 2Z" />
    </svg>
  ),
};

export default function Sidebar({
  activePage,
  onNavigate,
  isOpen = false,
}) {
  const { language } = useLanguage();
  const isArabic = language === "ar";

  const menuGroups = [
    {
      title: isArabic ? "الرئيسية" : "OVERVIEW",
      items: [
        { id: "dashboard", icon: "dashboard", label: isArabic ? "لوحة التحكم" : "Dashboard" },
      ],
    },
    {
      title: isArabic ? "إدارة الأعمال" : "BUSINESS MANAGEMENT",
      items: [
        { id: "customers", icon: "customers", label: isArabic ? "العملاء" : "Customers" },
        { id: "products", icon: "products", label: isArabic ? "المنتجات" : "Products" },
        { id: "sales", icon: "sales", label: isArabic ? "المبيعات" : "Sales" },
        { id: "purchases", icon: "purchases", label: isArabic ? "المشتريات" : "Purchases" },
      ],
    },
    {
      title: isArabic ? "المخزون والمالية" : "INVENTORY & FINANCE",
      items: [
        { id: "returns", icon: "returns", label: isArabic ? "المرتجعات" : "Returns" },
        { id: "stockMovements", icon: "stock", label: isArabic ? "حركات المخزون" : "Stock Movements" },
        { id: "expenses", icon: "expenses", label: isArabic ? "المصروفات" : "Expenses" },
        { id: "accounting", icon: "accounting", label: isArabic ? "الحسابات" : "Accounting" },
      ],
    },
  ];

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
              {group.items.map((item) => {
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
                      {icons[item.icon]}
                    </span>
                    <span className="menu-item-label">{item.label}</span>
                    {isActive && <span className="menu-active-indicator" />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-label">
          {isArabic ? "تفضيلات النظام" : "PREFERENCES"}
        </div>

        <button
          type="button"
          aria-current={activePage === "settings" ? "page" : undefined}
          className={`menu-item ${activePage === "settings" ? "active" : ""}`}
          onClick={() => onNavigate && onNavigate("settings")}
        >
          <span className="menu-icon" aria-hidden="true">
            {icons.settings}
          </span>
          <span className="menu-item-label">
            {isArabic ? "الإعدادات" : "Settings"}
          </span>
        </button>

        <div className="sidebar-version">
          <span className="version-dot" aria-hidden="true" />
          <div className="sidebar-version-text">
            <strong>NEXORA Enterprise</strong>
            <span>
              {isArabic ? "الإصدار 1.0 · متصل" : "Version 1.0 · Online"}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
