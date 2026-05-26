'use client';

import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import {
  onboardingBlockThemeVarsDark,
  onboardingBlockThemeVarsLight,
} from '@/app/onboarding/onboardingBlockTheme';

/**
 * Inline CSS variables for onboarding surfaces + a class for `color-scheme` on native controls.
 * Defaults to dark until mounted to avoid hydration mismatch.
 */
export function useOnboardingShellTheme(): {
  style: CSSProperties;
  colorSchemeClass: 'sn-onboarding-scheme-dark' | 'sn-onboarding-scheme-light';
} {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isLight = mounted && resolvedTheme === 'light';

  return {
    style: isLight ? onboardingBlockThemeVarsLight : onboardingBlockThemeVarsDark,
    colorSchemeClass: isLight ? 'sn-onboarding-scheme-light' : 'sn-onboarding-scheme-dark',
  };
}
