'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

const STORAGE_KEY = 'sn-hatch-admin-sidebar-collapsed';

/** Expanded width matches prior fixed Hatch rail. */
export const HATCH_SIDEBAR_W_EXPANDED = 232;
/** Icon rail — aligns visually with collapsed SalesNest strip. */
export const HATCH_SIDEBAR_W_COLLAPSED = 72;

type HatchAdminLayoutValue = {
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  toggleCollapsed: () => void;
  /** Pixel width for layout spacer (matches fixed aside). */
  sidebarWidthPx: number;
};

const HatchAdminLayoutContext = createContext<HatchAdminLayoutValue | null>(null);

export function HatchAdminLayoutProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsedState] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === 'true') {
        setCollapsedState(true);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const setCollapsed = useCallback((v: boolean) => {
    setCollapsedState(v);
    try {
      localStorage.setItem(STORAGE_KEY, v ? 'true' : 'false');
    } catch {
      /* ignore */
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsedState((c) => {
      const next = !c;
      try {
        localStorage.setItem(STORAGE_KEY, next ? 'true' : 'false');
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const sidebarWidthPx = collapsed ? HATCH_SIDEBAR_W_COLLAPSED : HATCH_SIDEBAR_W_EXPANDED;

  const value = useMemo(
    () => ({
      collapsed,
      setCollapsed,
      toggleCollapsed,
      sidebarWidthPx,
    }),
    [collapsed, setCollapsed, sidebarWidthPx, toggleCollapsed],
  );

  return (
    <HatchAdminLayoutContext.Provider value={value}>{children}</HatchAdminLayoutContext.Provider>
  );
}

export function useHatchAdminLayout() {
  const ctx = useContext(HatchAdminLayoutContext);
  if (!ctx) {
    throw new Error('useHatchAdminLayout must be used within HatchAdminLayoutProvider');
  }
  return ctx;
}
