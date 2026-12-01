
import { useLanguage } from "../LanguageContext";

export default function Navbar() {
  const { language, toggleLanguage } = useLanguage();

  const isArabic = language === "ar";

  return (
    <header className="top-navbar">
      <div className="nav-search">
        <span>⌕</span>
        <input
          type="text"
          placeholder={isArabic ? "ابحث عن أي شيء..." : "Search anything..."}
        />
      </div>

      <div className="nav-actions">
        <button
          className="language-toggle"
          onClick={toggleLanguage}
        >
          {isArabic ? "English" : "العربية"}
        </button>

        <button className="notification-btn">
          ♧
          <span className="notification-dot"></span>
        </button>

        <div className="user-profile">
          <div className="user-avatar">K</div>
          
<div className="user-info">
  <h4>
    {language === "ar" ? "م/ خالد وليد" : "Eng. Khaled Waleed"}
  </h4>
  <span>
    {language === "ar" ? "مدير النظام" : "System Administrator"}
  </span>
</div>

          <span>⌄</span>
        </div>
      </div>
    </header>
  );
}
