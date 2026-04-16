'use client';

import { createContext, useCallback, useContext, useState } from 'react';

type HatchLearnThemeContextValue = {
  /** Always true — app theme is dark-only. */
  darkMode: boolean;
  setDarkMode: (value: boolean) => void;
  toggleDarkMode: () => void;
  /** When true, layout hides the Hatch Onboarding nav (e.g. full-screen block view). */
  hideNav: boolean;
  setHideNav: (hide: boolean) => void;
};

const HatchLearnThemeContext = createContext<HatchLearnThemeContextValue | null>(null);

/**
 * Learn UI follows the app dark theme (no light-mode toggle).
 */
export function HatchLearnThemeProvider({ children }: { children: React.ReactNode }) {
  const [hideNav, setHideNav] = useState(false);

  const noop = useCallback(() => {}, []);

  return (
    <HatchLearnThemeContext.Provider
      value={{
        darkMode: true,
        setDarkMode: noop,
        toggleDarkMode: noop,
        hideNav,
        setHideNav,
      }}
    >
      {children}
    </HatchLearnThemeContext.Provider>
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
