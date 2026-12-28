import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AppIcon from "./AppIcon";
import API from "../api/axios";
import { useAuth } from "../context/authContext";
import { useData } from "../context/dataContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";
import { canAccessRoute, getDefaultRouteForUser, hasUserPermission, ROLE_LABELS } from "../utils/permissions";

const ROUTE_META = {
  "/customer-portal": {
    ar: "بوابة العميل",
    en: "Customer Portal",
    groupAr: "حسابي الشخصي",
    groupEn: "My Account",
    icon: "fa-solid fa-store",
  },
  "/dashboard": {
    ar: "لوحة التحكم",
    en: "Dashboard",
    groupAr: null,
    groupEn: null,
    icon: "fa-solid fa-table-cells-large",
  },
  "/pos-workspace": {
    ar: "نقاط البيع والورديات والتقارير",
    en: "POS, Shifts & Reports",
    groupAr: "المبيعات",
    groupEn: "Sales",
    icon: "fa-solid fa-cash-register",
  },
  "/master-data": {
    ar: "البيانات والمستخدمون والصلاحيات",
    en: "Master Data, Users & Permissions",
    groupAr: "إدارة النظام",
    groupEn: "Administration",
    icon: "fa-solid fa-address-card",
  },
  "/general-ledger": {
    ar: "المحاسبة العامة",
    en: "General Ledger",
    groupAr: "المالية والمحاسبة",
    groupEn: "Finance",
    icon: "fa-solid fa-scale-balanced",
  },
  "/chart-of-accounts": {
    ar: "دليل الحسابات",
    en: "Chart of Accounts",
    groupAr: "المالية والمحاسبة",
    groupEn: "Finance",
    icon: "fa-solid fa-file-invoice-dollar",
  },
  "/treasury": {
    ar: "الصندوق والبنوك والسندات",
    en: "Cash, Banks & Vouchers",
    groupAr: "المالية والمحاسبة",
    groupEn: "Finance",
    icon: "fa-solid fa-vault",
  },
  "/tax-eta": {
    ar: "الضرائب والفاتورة الإلكترونية",
    en: "Taxes & ETA",
    groupAr: "المالية والمحاسبة",
    groupEn: "Finance",
    icon: "fa-solid fa-stamp",
  },
  "/reports": {
    ar: "التقارير المالية",
    en: "Financial Reports",
    groupAr: "المالية والمحاسبة",
    groupEn: "Finance",
    icon: "fa-solid fa-chart-pie",
  },
  "/sales-erp": {
    ar: "المبيعات الضريبية و POS",
    en: "Tax Sales & POS",
    groupAr: "المبيعات",
    groupEn: "Sales",
    icon: "fa-solid fa-file-invoice",
  },
  "/purchasing-erp": {
    ar: "الموردون والاعتمادات",
    en: "Suppliers & LCs",
    groupAr: "المشتريات",
    groupEn: "Purchasing",
    icon: "fa-solid fa-truck-field",
  },
  "/hr-payroll": {
    ar: "الموارد البشرية والرواتب",
    en: "HR & Payroll",
    groupAr: "الموارد البشرية",
    groupEn: "HR",
    icon: "fa-solid fa-people-group",
  },
  "/assets-projects": {
    ar: "الأصول والمشاريع",
    en: "Assets & Projects",
    groupAr: "الأصول والمشاريع",
    groupEn: "Assets",
    icon: "fa-solid fa-building-shield",
  },
  "/crm-erp": {
    ar: "مؤشرات ERP و CRM",
    en: "ERP KPIs & CRM",
    groupAr: "الرئيسية",
    groupEn: "Overview",
    icon: "fa-solid fa-handshake",
  },
  "/customers": {
    ar: "العملاء",
    en: "Customers",
    groupAr: "البيع والعملاء",
    groupEn: "Sales & CRM",
    icon: "fa-solid fa-users",
  },
  "/representatives": {
    ar: "المناديب",
    en: "Representatives",
    groupAr: "البيع والعملاء",
    groupEn: "Sales & CRM",
    icon: "fa-solid fa-address-card",
  },
  "/products": {
    ar: "الأصناف والمنتجات",
    en: "Products",
    groupAr: "المخزن",
    groupEn: "Inventory",
    icon: "fa-solid fa-boxes-stacked",
  },
  "/items-catalog": {
    ar: "بيانات الأصناف (خدمي / مخزيني)",
    en: "Items Master",
    groupAr: "المخزن",
    groupEn: "Inventory",
    icon: "fa-solid fa-boxes-stacked",
  },
  "/sales": {
    ar: "فواتير البيع",
    en: "Sales Invoices",
    groupAr: "المبيعات",
    groupEn: "Sales",
    icon: "fa-solid fa-receipt",
  },
  "/purchases": {
    ar: "فواتير الشراء",
    en: "Purchase Invoices",
    groupAr: "المشتريات",
    groupEn: "Purchases",
    icon: "fa-solid fa-cart-flatbed",
  },
  "/returns": {
    ar: "المرتجعات",
    en: "Sales Returns",
    groupAr: "المبيعات",
    groupEn: "Sales",
    icon: "fa-solid fa-rotate-left",
  },
  "/stock-movements": {
    ar: "حركة المخزن",
    en: "Stock Ledger",
    groupAr: "المخزن",
    groupEn: "Inventory",
    icon: "fa-solid fa-right-left",
  },
  "/stock-adjustments/in": {
    ar: "سندات التسوية بالإضافة",
    en: "Stock Additions",
    groupAr: "المخزن",
    groupEn: "Inventory",
    icon: "fa-solid fa-arrow-up",
  },
  "/stock-adjustments/out": {
    ar: "سندات التسوية بالخصم",
    en: "Stock Deductions",
    groupAr: "المخزن",
    groupEn: "Inventory",
    icon: "fa-solid fa-arrow-down",
  },
  "/expenses": {
    ar: "المصروفات وأذون الصرف",
    en: "Expenses & Vouchers",
    groupAr: "الخزنة والحسابات",
    groupEn: "Finance",
    icon: "fa-solid fa-money-check-dollar",
  },
  "/accounting": {
    ar: "الخزنة والحسابات",
    en: "Accounting",
    groupAr: "الخزنة والحسابات",
    groupEn: "Finance",
    icon: "fa-solid fa-scale-balanced",
  },
  "/settings": {
    ar: "إعدادات الشركة",
    en: "System Settings",
    groupAr: "إدارة النظام",
    groupEn: "System",
    icon: "fa-solid fa-gear",
  },
};

function Navbar({ onToggleSidebar }) {
  const { language, toggleLanguage } = useLanguage();
  const { user, isRealAdmin, previewRole, setPreviewRole, logout } = useAuth();
  const { products = [], sales = [], purchases = [], settings } = useData();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const isArabic = language === "ar";

  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [breadcrumbOpen, setBreadcrumbOpen] = useState(false);

  const navRef = useRef(null);
  const searchInputRef = useRef(null);

  const currentMeta = ROUTE_META[location.pathname] || ROUTE_META["/dashboard"];
  const isCustomer = user?.role === "customer";

  // Derive live notifications directly from DataContext (zero extra API calls / waterfall)
  const notifications = useMemo(() => {
    if (isCustomer) {
      return sales
        .filter((s) => s.status === "Pending")
        .slice(0, 8)
        .map((s) => ({
          id: `my-sale-${s.id}`,
          type: "pending_sale",
          route: "/customer-portal?tab=invoices",
          titleAr: `فاتورة مستحقة: ${s.productName}`,
          titleEn: `Pending invoice: ${s.productName}`,
          metaAr: `${Number(s.amount || 0).toLocaleString()} ج.م · ${s.date || ""}`,
          metaEn: `${Number(s.amount || 0).toLocaleString()} EGP · ${s.date || ""}`,
        }));
    }

    const threshold = Number(settings?.lowStockThreshold ?? 5);
    const items = [];

    if (hasUserPermission(user, "inventory.view")) {
      const lowStock = products
        .filter((p) => p.itemType !== "service" && Number(p.stock || 0) <= threshold)
        .sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0))
        .slice(0, 10);
      for (const p of lowStock) {
        items.push({
          id: `low-${p.id}`,
          type: "low_stock",
          route: "/products",
          titleAr: `مخزون منخفض: ${p.name}`,
          titleEn: `Low stock: ${p.name}`,
          metaAr: `المتبقي ${p.stock} وحدة فقط`,
          metaEn: `Only ${p.stock} units left`,
        });
      }
    }

    if (hasUserPermission(user, "sales.view")) {
      const pendingSales = sales.filter((s) => s.status === "Pending").slice(0, 5);
      for (const s of pendingSales) {
        items.push({
          id: `sale-${s.id}`,
          type: "pending_sale",
          route: "/sales",
          titleAr: `فاتورة بيع معلّقة — ${s.customer}`,
          titleEn: `Pending sale invoice — ${s.customer}`,
          metaAr: `${Number(s.amount || 0).toLocaleString()} ج.م`,
          metaEn: `${Number(s.amount || 0).toLocaleString()} EGP`,
        });
      }
    }

    if (hasUserPermission(user, "purchases.view")) {
      const pendingPurchases = purchases.filter((p) => p.status === "Pending").slice(0, 5);
      for (const p of pendingPurchases) {
        items.push({
          id: `purchase-${p.id}`,
          type: "pending_purchase",
          route: "/purchases",
          titleAr: `فاتورة شراء معلّقة — ${p.supplier}`,
          titleEn: `Pending purchase — ${p.supplier}`,
          metaAr: `${Number(p.amount || 0).toLocaleString()} ج.م`,
          metaEn: `${Number(p.amount || 0).toLocaleString()} EGP`,
        });
      }
    }

    return items;
  }, [isCustomer, products, sales, purchases, settings?.lowStockThreshold, user]);

  useEffect(() => {
    function handleKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    function handleClickOutside(event) {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setBreadcrumbOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return undefined;
    }

    const timer = window.setTimeout(async () => {
      try {
        const { data } = await API.get("/search", { params: { q: trimmed } });
        setSearchResults(Array.isArray(data.results) ? data.results : []);
        setSearchOpen(true);
      } catch {
        setSearchResults([]);
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [query]);

  function handleSelectSearch(item) {
    setQuery("");
    setSearchOpen(false);
    navigate(item.route);
  }

  function handleSelectNotification(item) {
    setNotifOpen(false);
    navigate(item.route);
  }

  function handleLogout() {
    setProfileOpen(false);
    logout();
    showToast(isArabic ? "تم تسجيل الخروج بنجاح" : "Logged out successfully", "info");
    navigate("/login", { replace: true });
  }

  const roleLabel = ROLE_LABELS[user?.role]?.[isArabic ? "ar" : "en"] || user?.role || "";
  const initials = (user?.name || "U").trim().charAt(0).toUpperCase();
  const canManageCompanySettings = hasUserPermission(user, "settings.company.manage");
  const homeRoute = getDefaultRouteForUser(user);
  const profileTargetRoute = isCustomer ? "/customer-portal?tab=profile" : "/settings";

  return (
    <header className="top-navbar" ref={navRef}>
      <div className="navbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onToggleSidebar}
          aria-label={isArabic ? "فتح أو إغلاق القائمة" : "Toggle navigation menu"}
        >
          <AppIcon name="fa-bars" size={18} />
        </button>

        <div className="erp-breadcrumb-block">
          <div className="erp-page-title-row">
            <AppIcon name={currentMeta.icon} size={18} />
            <h2>{isArabic ? currentMeta.ar : currentMeta.en}</h2>
          </div>

          <nav className="erp-breadcrumb-trail" aria-label="Breadcrumb">
            <Link to={homeRoute} onClick={() => setBreadcrumbOpen(false)}>
              {isArabic ? "الرئيسية" : "Home"}
            </Link>
            {currentMeta.groupAr && (() => {
              const g = currentMeta.groupAr;
              const matchGroup = (meta) => {
                if (g.includes("مالية") || g.includes("خزنة") || g.includes("محاسبة")) {
                  return meta.groupAr && (meta.groupAr.includes("مالية") || meta.groupAr.includes("خزنة") || meta.groupAr.includes("محاسبة"));
                }
                if (g.includes("مبيعات") || g.includes("عملاء")) {
                  return meta.groupAr && (meta.groupAr.includes("مبيعات") || meta.groupAr.includes("عملاء"));
                }
                if (g.includes("مشتريات") || g.includes("مخزن")) {
                  return meta.groupAr && (meta.groupAr.includes("مشتريات") || meta.groupAr.includes("مخزن"));
                }
                if (g.includes("موارد") || g.includes("أصول") || g.includes("مشاريع")) {
                  return meta.groupAr && (meta.groupAr.includes("موارد") || meta.groupAr.includes("أصول") || meta.groupAr.includes("مشاريع"));
                }
                return meta.groupAr === g;
              };
              const groupPages = Object.entries(ROUTE_META)
                .filter(([path, meta]) => matchGroup(meta) && canAccessRoute(user, path));

              return (
                <>
                  <span>/</span>
                  <div className="erp-breadcrumb-group-wrap">
                    <button
                      type="button"
                      className={`erp-breadcrumb-group-btn ${breadcrumbOpen ? "open" : ""}`}
                      onClick={() => {
                        setBreadcrumbOpen((prev) => !prev);
                        setNotifOpen(false);
                        setProfileOpen(false);
                      }}
                      aria-expanded={breadcrumbOpen}
                      aria-haspopup="menu"
                    >
                      <span>{isArabic ? currentMeta.groupAr : currentMeta.groupEn}</span>
                      <AppIcon name="fa-chevron-down" size={10} />
                    </button>

                    {breadcrumbOpen && groupPages.length > 0 && (
                      <div className="nav-dropdown breadcrumb-dropdown" role="menu">
                        {groupPages.map(([path, meta]) => {
                          const active = location.pathname === path;
                          return (
                            <button
                              key={path}
                              type="button"
                              role="menuitem"
                              className={`nav-dropdown-item ${active ? "active-route" : ""}`}
                              onClick={() => {
                                setBreadcrumbOpen(false);
                                if (!active) navigate(path);
                              }}
                            >
                              <AppIcon name={meta.icon} size={13} />
                              <span>{isArabic ? meta.ar : meta.en}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
            <span>/</span>
            <span className="erp-breadcrumb-current" aria-current="page">
              {isArabic ? currentMeta.ar : currentMeta.en}
            </span>
          </nav>
        </div>
      </div>

      <div className="nav-actions">
        <div className="nav-search-wrap">
          <div className="nav-search">
            <AppIcon name="fa-magnifying-glass" size={15} />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => {
                const next = e.target.value;
                setQuery(next);
                if (!next.trim()) {
                  setSearchResults([]);
                  setSearchOpen(false);
                }
              }}
              onFocus={() => query.trim() && setSearchOpen(true)}
              aria-label={isArabic ? "بحث عام" : "Global search"}
              placeholder={
                isCustomer
                  ? isArabic
                    ? "ابحث في الأصناف أو فواتيرك..."
                    : "Search catalog items or your invoices..."
                  : isArabic
                    ? "دوّر بسرعة (عملاء، أصناف، فواتير)..."
                    : "Quick search (customers, items, invoices)..."
              }
            />
            {query && (
              <button
                type="button"
                className="nav-search-clear"
                onClick={() => {
                  setQuery("");
                  setSearchResults([]);
                  setSearchOpen(false);
                }}
                aria-label={isArabic ? "مسح البحث" : "Clear search"}
              >
                <AppIcon name="fa-xmark" size={14} />
              </button>
            )}
          </div>

          {searchOpen && query.trim() && (
            <div className="nav-dropdown search-dropdown" role="listbox">
              {searchResults.length > 0 ? (
                searchResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="nav-dropdown-item"
                    onClick={() => handleSelectSearch(item)}
                  >
                    <strong>{item.title}</strong>
                    <small>{item.subtitle}</small>
                  </button>
                ))
              ) : (
                <div className="nav-dropdown-empty">
                  {isArabic ? "مفيش نتايج مطابقة" : "No matching results"}
                </div>
              )}
            </div>
          )}
        </div>

        {isRealAdmin && (
          <select
            className={`nav-role-preview ${previewRole ? "is-preview" : ""}`}
            aria-label={isArabic ? "معاينة النظام بدور آخر (للأدمن فقط)" : "Preview app as role (Admin only)"}
            value={previewRole || "admin"}
            onChange={(e) => {
              const nextRole = e.target.value;
              setPreviewRole(nextRole);
              const nextHome = nextRole === "customer" ? "/customer-portal" : "/dashboard";
              navigate(nextHome);
            }}
            title={isArabic ? "معاينة النظام كأي دور آخر (تظهر لك كأدمن فقط)" : "Admin-only role preview switcher"}
          >
            <option value="admin">{isArabic ? "👑 مدير النظام (فعلي)" : "👑 Admin (Real)"}</option>
            <option value="manager">{isArabic ? "معاينة: مدير" : "Preview: Manager"}</option>
            <option value="accountant">{isArabic ? "معاينة: محاسب" : "Preview: Accountant"}</option>
            <option value="cashier">{isArabic ? "معاينة: كاشير" : "Preview: Cashier"}</option>
            <option value="staff">{isArabic ? "معاينة: موظف" : "Preview: Staff"}</option>
            <option value="company">{isArabic ? "معاينة: شركة" : "Preview: Company"}</option>
            <option value="customer">{isArabic ? "معاينة: عميل" : "Preview: Customer"}</option>
          </select>
        )}

        <button
          type="button"
          className="language-toggle"
          onClick={toggleLanguage}
        >
          <AppIcon name="fa-globe" size={15} />
          <span>{isArabic ? "EN" : "AR"}</span>
        </button>

        <button
          type="button"
          className="erp-icon-btn"
          onClick={() => navigate(profileTargetRoute)}
          title={
            canManageCompanySettings
              ? isArabic ? "الإعدادات" : "Settings"
              : isArabic ? "بياناتي والأمان" : "Profile & Security"
          }
          aria-label={
            canManageCompanySettings
              ? isArabic ? "الإعدادات" : "Settings"
              : isArabic ? "بياناتي والأمان" : "Profile & Security"
          }
        >
          <AppIcon name={canManageCompanySettings ? "fa-gear" : "fa-user-gear"} size={16} />
        </button>

        <div className="nav-dropdown-anchor">
          <button
            type="button"
            className="notification-btn"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label={
              notifications.length > 0
                ? isArabic
                  ? `${notifications.length} إشعارات`
                  : `${notifications.length} notifications`
                : isArabic
                ? "الإشعارات"
                : "Notifications"
            }
          >
            <AppIcon name="fa-bell" size={16} />
            {notifications.length > 0 && (
              <span className="erp-notif-badge">
                {notifications.length > 99 ? "99+" : notifications.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="nav-dropdown notif-dropdown">
              <div className="nav-dropdown-head">
                <strong>{isArabic ? "التنبيهات والإشعارات" : "Notifications"}</strong>
                <span>{notifications.length}</span>
              </div>
              {notifications.length > 0 ? (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="nav-dropdown-item"
                    onClick={() => handleSelectNotification(item)}
                  >
                    <strong>{isArabic ? item.titleAr : item.titleEn}</strong>
                    <small>{isArabic ? item.metaAr : item.metaEn}</small>
                  </button>
                ))
              ) : (
                <div className="nav-dropdown-empty">
                  {isArabic ? "مفيش تنبيهات دلوقتي" : "All caught up"}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="nav-dropdown-anchor">
          <button
            type="button"
            className="user-profile user-profile-btn"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
          >
            <div className="user-avatar">{initials}</div>

            <div className="user-info">
              <h4>{user?.name || (isArabic ? "مستخدم" : "User")}</h4>
              <span>{roleLabel}</span>
            </div>

            <AppIcon name="fa-chevron-down" size={12} style={{ color: "#788785" }} />
          </button>

          {profileOpen && (
            <div className="nav-dropdown profile-dropdown">
              <button
                type="button"
                className="nav-dropdown-item"
                onClick={() => {
                  setProfileOpen(false);
                  navigate(profileTargetRoute);
                }}
              >
                <AppIcon name={canManageCompanySettings ? "fa-gear" : "fa-user-shield"} size={15} />
                <span>
                  {canManageCompanySettings
                    ? isArabic ? "الإعدادات والملف الشخصي" : "Settings & Profile"
                    : isArabic ? "بياناتي والأمان" : "Profile & Security"}
                </span>
              </button>
              <button
                type="button"
                className="nav-dropdown-item danger"
                onClick={handleLogout}
              >
                <AppIcon name="fa-right-from-bracket" size={15} />
                <span>{isArabic ? "تسجيل الخروج" : "Sign Out"}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default memo(Navbar);
