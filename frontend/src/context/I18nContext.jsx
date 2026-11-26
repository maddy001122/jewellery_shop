import { createContext, useContext, useMemo, useState } from 'react';
import en from '../i18n/en.json';
import ta from '../i18n/ta.json';

const dictionaries = { en, ta };
const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [language, setLanguage] = useState(() => localStorage.getItem('jwl_lang') || 'en');

  const setLang = (lang) => {
    localStorage.setItem('jwl_lang', lang);
    setLanguage(lang);
  };

  const t = useMemo(() => {
    const dict = dictionaries[language] || dictionaries.en;
    return (key) => dict[key] ?? dictionaries.en[key] ?? key;
  }, [language]);

  return <I18nContext.Provider value={{ language, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
