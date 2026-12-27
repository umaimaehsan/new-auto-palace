import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const ThemeContext = createContext(null);
const KEY = 'nap.theme';
const query = () => window.matchMedia?.('(prefers-color-scheme: dark)');

function read() {
  try { return localStorage.getItem(KEY) || 'system'; } catch { return 'system'; }
}

/** Light / Dark / System. index.html applies the same rule before first paint. */
export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(read);

  useEffect(() => {
    const media = query();
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && !!media?.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.style.backgroundColor = dark ? '#080D18' : '#EEF3FB';
    };
    apply();
    try { localStorage.setItem(KEY, theme); } catch { /* private mode */ }
    if (theme !== 'system' || !media?.addEventListener) return undefined;
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Works without a provider too (isolated component tests). */
export const useTheme = () => useContext(ThemeContext) || { theme: 'system', setTheme: () => {} };
