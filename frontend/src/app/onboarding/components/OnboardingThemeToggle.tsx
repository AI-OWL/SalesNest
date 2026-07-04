'use client';

import { ThemeToggleButton } from '@/components/theme/ThemeToggleButton';

/**
 * Single-icon light/dark toggle for onboarding headers.
 * Thin wrapper around the shared {@link ThemeToggleButton}.
 */
export function OnboardingThemeToggle({ className }: { className?: string }) {
  return <ThemeToggleButton className={className} />;
}
