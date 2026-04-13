'use client';

import { createContext, useCallback, useContext, useState } from 'react';
import { useTheme } from 'next-themes';
import {
  applyAppearanceDocument,
  readAppearancePrefs,
  SN_APPEARANCE_KEY,
} from '@/lib/appearance/applyAppearance';

type HatchLearnThemeContextValue = {
  darkMode: boolean;
  setDarkMode: (value: boolean) => void;
  toggleDarkMode: () => void;
  /** When true, layout hides the Hatch Onboarding nav (e.g. full-screen block view). */
  hideNav: boolean;
  setHideNav: (hide: boolean) => void;
};

const HatchLearnThemeContext = createContext<HatchLearnThemeContextValue | null>(null);

function commitAppTheme(next: 'light' | 'dark', setTheme: (t: string) => void) {
  setTheme(next);
  try {
    const current = readAppearancePrefs();
    const merged = { ...current, theme: next };
    localStorage.setItem(SN_APPEARANCE_KEY, JSON.stringify(merged));
    applyAppearanceDocument(next);
  } catch {
    /* ignore */
  }
}

/**
 * Learn UI must follow the same theme as the rest of the app (`next-themes` / `salesnest-theme`).
 * A previous separate `hatch-learn-dark-mode` key defaulted to dark, so light-mode users still saw
 * dark course chrome (local `dark` class on learn subtrees).
 */
export function HatchLearnThemeProvider({ children }: { children: React.ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [hideNav, setHideNav] = useState(false);

  const darkMode = resolvedTheme === 'dark';

  const setDarkMode = useCallback(
    (value: boolean) => {
      commitAppTheme(value ? 'dark' : 'light', setTheme);
    },
    [setTheme],
  );

  const toggleDarkMode = useCallback(() => {
    const next = darkMode ? 'light' : 'dark';
    commitAppTheme(next, setTheme);
  }, [setTheme, darkMode]);

  return (
    <HatchLearnThemeContext.Provider value={{ darkMode, setDarkMode, toggleDarkMode, hideNav, setHideNav }}>
      {children}
    </HatchLearnThemeContext.Provider>
  );
}

export function useHatchLearnTheme(): HatchLearnThemeContextValue {
  const ctx = useContext(HatchLearnThemeContext);
  if (!ctx) {
    return {
      darkMode: false,
      setDarkMode: () => {},
      toggleDarkMode: () => {},
      hideNav: false,
      setHideNav: () => {},
    };
  }
  return ctx;
}
