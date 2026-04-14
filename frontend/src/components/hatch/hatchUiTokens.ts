import { cn } from '@/lib/utils';

/** Hatch admin sidebar — ties to `--hatch-admin-sidebar` in globals.css */
export const HATCH_ADMIN_SIDEBAR_BG = 'hsl(var(--hatch-admin-sidebar))';

/**
 * Main Hatch admin content column — uses `--app-canvas` tokens (globals.css).
 * tailwind-merge drops conflicting `bg-background` from SnHatchPageCanvas when this is passed.
 */
export const HATCH_ADMIN_CANVAS_CLASS =
  'bg-background font-sans text-foreground';

/**
 * Card surfaces — align with Sessions / `app-surface-card` (see globals.css).
 * Slight lift in light mode; restrained shadow in dark mode.
 */
export function hatchElevatedCard(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-elevated', className);
}

export function hatchCalmCard(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-sm', className);
}

export function hatchSolidPanel(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-sm', className);
}

/** Large setup / wizard panels — restrained shadow (pairs with `.hatch-setup-shell` in globals.css). */
export function hatchSectionSurface(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-sm', className);
}
