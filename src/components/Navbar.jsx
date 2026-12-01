import { useLanguage } from "../LanguageContext";

export default function Navbar({ onToggleSidebar }) {
  const { language, toggleLanguage } = useLanguage();
  const isArabic = language === "ar";

  return (
    <header className="top-navbar">
      <div className="navbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onToggleSidebar}
          aria-label={isArabic ? "فتح أو إغلاق القائمة" : "Toggle navigation menu"}
        >
          ☰
        </button>

        <div className="nav-search">
          <span>⌕</span>
          <input
            type="text"
            placeholder={isArabic ? "ابحث عن أي شيء..." : "Search anything..."}
          />
        </div>
      </div>

      <div className="nav-actions">
        <button
          type="button"
          className="language-toggle"
          onClick={toggleLanguage}
        >
          {isArabic ? "English" : "العربية"}
        </button>

        <button
          type="button"
          className="notification-btn"
          aria-label={isArabic ? "الإشعارات" : "Notifications"}
        >
          ♧
          <span className="notification-dot"></span>
        </button>

        <div className="user-profile">
          <div className="user-avatar">K</div>

          <div className="user-info">
            <h4>
              {isArabic ? "م/ خالد وليد" : "Eng. Khaled Waleed"}
            </h4>
            <span>
              {isArabic ? "مدير النظام" : "System Administrator"}
            </span>
          </div>

          <span>⌄</span>
        </div>
      </div>
    </header>
  );
}
