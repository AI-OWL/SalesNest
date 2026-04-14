import { cn } from '@/lib/utils';

/** Hatch admin sidebar — ties to `--hatch-admin-sidebar` in globals.css */
export const HATCH_ADMIN_SIDEBAR_BG = 'hsl(var(--hatch-admin-sidebar))';

/**
 * Main Hatch admin content column — uses `--app-canvas` tokens (globals.css).
 * tailwind-merge drops conflicting `bg-background` from SnHatchPageCanvas when this is passed.
 */
export const HATCH_ADMIN_CANVAS_CLASS =
  'bg-[hsl(var(--app-canvas))] text-slate-900 dark:bg-[hsl(var(--app-canvas-dark))] dark:text-slate-100';

/**
 * Card surfaces — align with Sessions / `app-surface-card` (see globals.css).
 * Slight lift in light mode; restrained shadow in dark mode.
 */
export function hatchElevatedCard(className?: string) {
  return cn('app-surface-card rounded-2xl shadow-sm', className);
}

export function hatchCalmCard(className?: string) {
  return cn('app-surface-card rounded-2xl', className);
}

export function hatchSolidPanel(className?: string) {
  return cn('app-surface-card rounded-2xl', className);
}

/** Large setup / wizard panels — restrained shadow (pairs with `.hatch-setup-shell` in globals.css). */
export function hatchSectionSurface(className?: string) {
  return cn('app-surface-card rounded-2xl shadow-sm', className);
}
