'use client';

import { useTheme } from 'next-themes';
import { useEffect, useLayoutEffect } from 'react';
import {
  applyAppearanceDocument,
  readAppearancePrefs,
  resolveEffectiveColorMode,
  SN_APPEARANCE_KEY,
} from '@/lib/appearance/applyAppearance';

/**
 * Hydrates theme from `sn-appearance` (if present) and reapplies accent variables when resolved theme changes.
 */
export function AppearanceRootSync() {
  const { setTheme, resolvedTheme } = useTheme();

  useLayoutEffect(() => {
    try {
      const p = readAppearancePrefs();
      if (p.theme === 'dark' || p.theme === 'light' || p.theme === 'system') {
        setTheme(p.theme);
      }
    } catch {
      /* ignore */
    }
  }, [setTheme]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SN_APPEARANCE_KEY) return;
      const mode = resolvedTheme === 'dark' ? 'dark' : 'light';
      applyAppearanceDocument(mode);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [resolvedTheme]);

  useLayoutEffect(() => {
    if (!resolvedTheme) {
      const p = readAppearancePrefs();
      applyAppearanceDocument(resolveEffectiveColorMode(p.theme));
      return;
    }
    applyAppearanceDocument(resolvedTheme === 'dark' ? 'dark' : 'light');
  }, [resolvedTheme]);

  return null;
}
