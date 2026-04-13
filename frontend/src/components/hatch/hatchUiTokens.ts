import { cn } from '@/lib/utils';

/** Card / section surfaces aligned with Practice hub & Lead Library elevated panels. */
export function hatchElevatedCard(className?: string) {
  return cn(
    'rounded-2xl border shadow-xl',
    'border-border/70 bg-card/90 backdrop-blur-sm',
    'dark:border-white/10 dark:bg-gradient-to-br dark:from-[#161c2c]/95 dark:via-[hsl(var(--card))] dark:to-[#0f141f]',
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
    'rounded-3xl border shadow-lg',
    'border-border/60 bg-card/70 backdrop-blur-sm',
    'dark:border-white/10 dark:bg-gradient-to-b dark:from-[rgba(22,28,44,0.92)] dark:to-[hsl(var(--card))]',
    className,
  );
}
