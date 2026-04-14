import { cn } from '@/lib/utils';

/** Card surfaces aligned with Sessions — solid card, minimal glass. */
export function hatchElevatedCard(className?: string) {
  return cn(
    'rounded-2xl border shadow-lg',
    'border-border bg-card',
    'dark:border-white/10 dark:bg-[linear-gradient(165deg,rgba(22,28,44,0.98)_0%,hsl(var(--card))_55%,#121826_100%)]',
    className,
  );
}

/**
 * Flat panels for data-heavy Hatch pages (owner dashboard, etc.).
 * Leaderboard / training session UIs use solid `bg-card` + light border — not glass + gradient on every block.
 */
export function hatchCalmCard(className?: string) {
  return cn(
    'rounded-2xl border bg-card shadow-sm',
    'border-border/80',
    'dark:border-white/[0.08]',
    className,
  );
}

export function hatchSectionSurface(className?: string) {
  return cn(
    'rounded-3xl border shadow-md',
    'border-border bg-card',
    'dark:border-white/10 dark:bg-[linear-gradient(180deg,rgba(22,28,44,0.98)_0%,hsl(var(--card))_100%)]',
    className,
  );
}
