'use client';

import { useTheme } from 'next-themes';
import { useEffect, useLayoutEffect } from 'react';
import {
  applyAppearanceDocument,
  readAppearancePrefs,
  SN_APPEARANCE_KEY,
  resolveEffectiveColorMode,
} from '@/lib/appearance/applyAppearance';

/**
 * Applies accent/font/density when resolved light/dark changes.
 * Optionally reads `theme` pref from `sn-appearance` once before next-themes finishes hydrating.
 */
export function AppearanceRootSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SN_APPEARANCE_KEY && e.key !== 'salesnest-theme') return;
      const p = readAppearancePrefs();
      const modeFromPrefs = resolveEffectiveColorMode(p.theme);
      const modeFromDOM = resolvedTheme === 'dark' ? 'dark' : 'light';
      applyAppearanceDocument(resolvedTheme ? modeFromDOM : modeFromPrefs);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [resolvedTheme]);

  useLayoutEffect(() => {
    const p = readAppearancePrefs();

    /* Cross-tab pref updates shouldn't force next-themes; only drive accent overlays. */
    if (!resolvedTheme) {
      applyAppearanceDocument(resolveEffectiveColorMode(p.theme));
      return;
    }

    applyAppearanceDocument(resolvedTheme === 'dark' ? 'dark' : 'light');
  }, [resolvedTheme]);

  return null;
}
