'use client';

import { useEffect } from 'react';
import { useTheme } from 'next-themes';
import { patchAppearancePrefs } from '@/lib/appearance/applyAppearance';

/**
 * The signed-in workspace is light mode only for every role, with no dark theme toggle.
 * It does not depend on the role, so the toggle cannot flash in while the role loads or clears on sign-out.
 */
export function useWorkspaceLightThemeOnly(): boolean {
  return true;
}

export function AdminWorkspaceLightTheme() {
  const { setTheme } = useTheme();

  useEffect(() => {
    setTheme('light');
    patchAppearancePrefs({ theme: 'light' });
  }, [setTheme]);

  return null;
}
