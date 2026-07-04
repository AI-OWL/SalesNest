'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useTheme } from 'next-themes';
import { patchAppearancePrefs } from '@/lib/appearance/applyAppearance';

type HatchLearnThemeContextValue = {
  /** Mirrors global app theme (`dark` class on the document root). */
  darkMode: boolean;
  setDarkMode: (value: boolean) => void;
  toggleDarkMode: () => void;
  /** When true, layout hides the Hatch Onboarding nav (e.g. full-screen block view). */
  hideNav: boolean;
  setHideNav: (hide: boolean) => void;
};

const HatchLearnThemeContext = createContext<HatchLearnThemeContextValue | null>(null);

export function HatchLearnThemeProvider({ children }: { children: React.ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [hideNav, setHideNav] = useState(false);

  const darkMode = resolvedTheme !== 'light';

  const setDarkMode = useCallback(
    (value: boolean) => {
      const choice = value ? 'dark' : 'light';
      setTheme(choice);
      patchAppearancePrefs({ theme: choice });
    },
    [setTheme],
  );

  const toggleDarkMode = useCallback(() => {
    const next = darkMode ? 'light' : 'dark';
    setTheme(next);
    patchAppearancePrefs({ theme: next });
  }, [darkMode, setTheme]);

  const value = useMemo(
    () => ({
      darkMode,
      setDarkMode,
      toggleDarkMode,
      hideNav,
      setHideNav,
    }),
    [darkMode, hideNav, setDarkMode, toggleDarkMode],
  );

  return (
    <HatchLearnThemeContext.Provider value={value}>{children}</HatchLearnThemeContext.Provider>
  );
}

export function useHatchLearnTheme(): HatchLearnThemeContextValue {
  const ctx = useContext(HatchLearnThemeContext);
  if (!ctx) {
    return {
      darkMode: true,
      setDarkMode: () => {},
      toggleDarkMode: () => {},
      hideNav: false,
      setHideNav: () => {},
    };
  }
  return ctx;
}
