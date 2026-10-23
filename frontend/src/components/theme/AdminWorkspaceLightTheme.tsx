'use client';

import { useEffect } from 'react';
import { useTheme } from 'next-themes';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { isStaffRole } from '@/lib/auth/roles';
import { patchAppearancePrefs } from '@/lib/appearance/applyAppearance';

/** Owner / dealership admin workspace uses light mode only (no dark theme toggle). */
export function useManagerWorkspaceLightThemeOnly(): boolean {
  const role = useAuthRole();
  return isStaffRole(role);
}

export function AdminWorkspaceLightTheme() {
  const lockLight = useManagerWorkspaceLightThemeOnly();
  const { setTheme } = useTheme();

  useEffect(() => {
    if (!lockLight) return;
    setTheme('light');
    patchAppearancePrefs({ theme: 'light' });
  }, [lockLight, setTheme]);

  return null;
}
