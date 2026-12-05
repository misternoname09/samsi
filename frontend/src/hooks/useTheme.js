import { useCallback, useState } from 'react';

const STORAGE_KEY = 'samsi-theme';

/** Thème clair / sombre, mémorisé dans le navigateur. */
export function useTheme() {
  const [theme, setTheme] = useState(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  );

  const toggle = useCallback(() => {
    setTheme((current) => {
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* ignoré */
      }
      return next;
    });
  }, []);

  return { theme, toggle };
}
