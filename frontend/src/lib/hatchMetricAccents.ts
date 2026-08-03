import { cn } from '@/lib/utils';

/**
 * Home-dashboard, style metric accents (see `app/home/page.tsx` coaching brief tiles).
 * Used for Hatch admin stats, course hub snapshot tiles, and similar surfaces.
 *
 * **Dark mode:** `label` / `value` use high-contrast neutrals so copy stays readable on tinted
 * `bg-card` surfaces; color cue is the **icon** (and progress bar), not low-contrast hue text.
 */
const METRIC_LABEL_DARK = 'dark:text-zinc-200';
const METRIC_VALUE_DARK = 'dark:text-zinc-50';

export const HATCH_METRIC_ACCENTS = {
  emerald: {
    shell:
      'border-emerald-500/35 bg-gradient-to-br from-emerald-500/12 to-transparent dark:border-emerald-500/25 dark:bg-gradient-to-br dark:from-emerald-500/26 dark:via-emerald-950/35 dark:to-[hsl(222_30%_14%)]',
    label: cn('text-emerald-950', METRIC_LABEL_DARK),
    value: cn('text-emerald-950', METRIC_VALUE_DARK),
    icon: 'text-emerald-600 dark:text-emerald-400',
    hairline:
      'bg-gradient-to-r from-transparent via-emerald-500/40 to-transparent dark:via-emerald-400/45',
    progress: 'bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-700',
  },
  sky: {
    shell:
      'border-sky-500/35 bg-gradient-to-br from-sky-500/12 to-transparent dark:border-sky-500/25 dark:bg-gradient-to-br dark:from-sky-500/26 dark:via-sky-950/35 dark:to-[hsl(222_30%_14%)]',
    label: cn('text-sky-950', METRIC_LABEL_DARK),
    value: cn('text-sky-950', METRIC_VALUE_DARK),
    icon: 'text-sky-600 dark:text-sky-400',
    hairline: 'bg-gradient-to-r from-transparent via-sky-500/40 to-transparent dark:via-sky-400/45',
    progress: 'bg-gradient-to-r from-sky-600 via-sky-500 to-sky-700',
  },
  amber: {
    shell:
      'border-amber-500/35 bg-gradient-to-br from-amber-500/12 to-transparent dark:border-amber-500/25 dark:bg-gradient-to-br dark:from-amber-500/26 dark:via-amber-950/35 dark:to-[hsl(222_30%_14%)]',
    label: cn('text-amber-950', METRIC_LABEL_DARK),
    value: cn('text-amber-950', METRIC_VALUE_DARK),
    icon: 'text-amber-600 dark:text-amber-400',
    hairline: 'bg-gradient-to-r from-transparent via-amber-500/40 to-transparent dark:via-amber-400/45',
    progress: 'bg-gradient-to-r from-amber-600 via-amber-500 to-amber-700',
  },
  violet: {
    shell:
      'border-violet-500/35 bg-gradient-to-br from-violet-500/12 to-transparent dark:border-violet-500/25 dark:bg-gradient-to-br dark:from-violet-500/26 dark:via-violet-950/35 dark:to-[hsl(222_30%_14%)]',
    label: cn('text-violet-950', METRIC_LABEL_DARK),
    value: cn('text-violet-950', METRIC_VALUE_DARK),
    icon: 'text-violet-600 dark:text-violet-400',
    hairline: 'bg-gradient-to-r from-transparent via-violet-500/40 to-transparent dark:via-violet-400/45',
    progress: 'bg-gradient-to-r from-violet-600 via-violet-500 to-fuchsia-700',
  },
  fuchsia: {
    shell:
      'border-fuchsia-500/35 bg-gradient-to-br from-fuchsia-500/12 to-transparent dark:border-fuchsia-500/25 dark:bg-gradient-to-br dark:from-fuchsia-500/26 dark:via-fuchsia-950/35 dark:to-[hsl(222_30%_14%)]',
    label: cn('text-fuchsia-950', METRIC_LABEL_DARK),
    value: cn('text-fuchsia-950', METRIC_VALUE_DARK),
    icon: 'text-fuchsia-600 dark:text-fuchsia-400',
    hairline: 'bg-gradient-to-r from-transparent via-fuchsia-500/40 to-transparent dark:via-fuchsia-400/45',
    progress: 'bg-gradient-to-r from-fuchsia-600 via-fuchsia-500 to-fuchsia-800',
  },
  cyan: {
    shell:
      'border-cyan-500/35 bg-gradient-to-br from-cyan-500/12 to-transparent dark:border-cyan-500/25 dark:bg-gradient-to-br dark:from-cyan-500/26 dark:via-cyan-950/35 dark:to-[hsl(222_30%_14%)]',
    label: cn('text-cyan-950', METRIC_LABEL_DARK),
    value: cn('text-cyan-950', METRIC_VALUE_DARK),
    icon: 'text-cyan-600 dark:text-cyan-400',
    hairline: 'bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent dark:via-cyan-400/45',
    progress: 'bg-gradient-to-r from-cyan-600 via-teal-500 to-teal-700',
  },
} as const;

export type HatchMetricAccent = keyof typeof HATCH_METRIC_ACCENTS;

export function hatchMetricAccentClasses(accent: HatchMetricAccent) {
  return HATCH_METRIC_ACCENTS[accent];
}
