'use client';

import { ThemeToggleButton } from '@/components/theme/ThemeToggleButton';
import { useWorkspaceLightThemeOnly } from '@/components/theme/AdminWorkspaceLightTheme';

/**
 * Single-icon light/dark toggle for onboarding headers.
 * Thin wrapper around the shared {@link ThemeToggleButton}.
 */
export function OnboardingThemeToggle({ className }: { className?: string }) {
  const lightOnly = useWorkspaceLightThemeOnly();
  if (lightOnly) return null;
  return <ThemeToggleButton className={className} />;
}
