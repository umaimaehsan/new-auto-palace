import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import en from '../i18n/en';
import ur from '../i18n/ur';
import { setTrLanguage } from '../i18n/tr';

const DICTS = { en, ur };
const LanguageContext = createContext(null);

/**
 * EN / اردو toggle with full RTL switch (SRS 3.3 / 7.8). Keys missing from the Urdu file fall back
 * to English, so translation coverage can grow module by module without breaking any screen.
 */
export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('nap.lang') || 'en');

  setTrLanguage(lang); // set during render so children translate on the same pass

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    localStorage.setItem('nap.lang', lang);
  }, [lang]);

  const t = useCallback((key) => DICTS[lang]?.[key] ?? DICTS.en[key] ?? key, [lang]);
  const value = useMemo(() => ({ lang, setLang, t, isRtl: lang === 'ur' }), [lang, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside <LanguageProvider>');
  return ctx;
}
