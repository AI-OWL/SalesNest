'use client';

import { createContext, useCallback, useContext, useLayoutEffect, useState } from 'react';

const STORAGE_KEY = 'hatch-learn-dark-mode';

type HatchLearnThemeContextValue = {
  darkMode: boolean;
  setDarkMode: (value: boolean) => void;
  toggleDarkMode: () => void;
  /** When true, layout hides the Hatch Onboarding nav (e.g. full-screen block view). */
  hideNav: boolean;
  setHideNav: (hide: boolean) => void;
};

const HatchLearnThemeContext = createContext<HatchLearnThemeContextValue | null>(null);

function readStored(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function HatchLearnThemeProvider({ children }: { children: React.ReactNode }) {
  const [darkMode, setDarkModeState] = useState(true);
  const [hideNav, setHideNav] = useState(false);

  useLayoutEffect(() => {
    setDarkModeState(readStored());
  }, []);

  const setDarkMode = useCallback((value: boolean) => {
    setDarkModeState(value);
    try {
      localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // ignore
    }
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkModeState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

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
