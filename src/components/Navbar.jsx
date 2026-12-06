import { memo, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api/axios";
import { useAuth } from "../context/authContext";
import { useLanguage } from "../context/languageContext";
import { useToast } from "../context/toastContext";

const ROLE_LABELS = {
  admin: { ar: "مدير النظام", en: "System Administrator" },
  manager: { ar: "مدير", en: "Manager" },
  staff: { ar: "موظف", en: "Staff Member" },
};

function Navbar({ onToggleSidebar }) {
  const { language, toggleLanguage } = useLanguage();
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isArabic = language === "ar";

  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);

  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const navRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    let active = true;
    async function loadNotifications() {
      try {
        const { data } = await API.get("/notifications");
        if (active) {
          setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
        }
      } catch {
        // Ignore silent background notification errors
      }
    }
    loadNotifications();
    return () => {
      active = false;
    };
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

  return (
    <header className="top-navbar" ref={navRef}>
      <div className="navbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onToggleSidebar}
          aria-label={isArabic ? "فتح أو إغلاق القائمة" : "Toggle navigation menu"}
        >
          <i className="fa-solid fa-bars" aria-hidden="true" />
        </button>

        <div className="nav-search-wrap">
          <div className="nav-search">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <input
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
              placeholder={isArabic ? "ابحث في العملاء، المنتجات، الفواتير..." : "Search customers, products, invoices..."}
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
                <i className="fa-solid fa-xmark" aria-hidden="true" />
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
                  {isArabic ? "لا توجد نتائج مطابقة" : "No matching results"}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="nav-actions">
        <button
          type="button"
          className="language-toggle"
          onClick={toggleLanguage}
        >
          <i className="fa-solid fa-globe" aria-hidden="true" />
          <span>{isArabic ? "English" : "العربية"}</span>
        </button>

        <div className="nav-dropdown-anchor">
          <button
            type="button"
            className="notification-btn"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label={isArabic ? "الإشعارات" : "Notifications"}
          >
            <i className="fa-regular fa-bell" aria-hidden="true" />
            {notifications.length > 0 && <span className="notification-dot" />}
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
                  {isArabic ? "لا توجد تنبيهات حالياً" : "All caught up!"}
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

            <i
              className="fa-solid fa-chevron-down"
              aria-hidden="true"
              style={{ fontSize: "11px", color: "#64748b" }}
            />
          </button>

          {profileOpen && (
            <div className="nav-dropdown profile-dropdown">
              <button
                type="button"
                className="nav-dropdown-item"
                onClick={() => {
                  setProfileOpen(false);
                  navigate("/settings");
                }}
              >
                <i className="fa-solid fa-gear" aria-hidden="true" />
                <span>{isArabic ? "الإعدادات والملف الشخصي" : "Settings & Profile"}</span>
              </button>
              <button
                type="button"
                className="nav-dropdown-item danger"
                onClick={handleLogout}
              >
                <i className="fa-solid fa-right-from-bracket" aria-hidden="true" />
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
