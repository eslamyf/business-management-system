import { useCallback, useEffect, useMemo, useState } from "react";
import { LanguageContext, useLanguage } from "./context/languageContext";

// eslint-disable-next-line react-refresh/only-export-components
export { useLanguage };

const LANGUAGE_STORAGE_KEY = "nexora-language";

function loadLanguage() {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return saved === "en" || saved === "ar" ? saved : "ar";
  } catch {
    return "ar";
  }
}

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(loadLanguage);

  useEffect(() => {
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Ignore storage write errors in restricted browsing modes
    }
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);

  const toggleLanguage = useCallback(() => {
    setLanguage((current) => (current === "ar" ? "en" : "ar"));
  }, []);

  const value = useMemo(
    () => ({ language, setLanguage, toggleLanguage }),
    [language, toggleLanguage]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}
