/** Shared accent helpers for analytics cards. Uses existing tokens. */

export type AnalyticsAccent = 'blue' | 'sky' | 'violet' | 'emerald' | 'amber' | 'rose';

export const SEGMENT_COLORS = ['var(--blue)', 'var(--pu)', 'var(--g)', 'var(--a)', 'var(--r)'] as const;

const REP_SEGMENT_COLORS = ['var(--pu)', 'var(--g)', 'var(--a)', 'var(--blue)', 'color-mix(in oklab, var(--pu) 55%, var(--g))'] as const;

export function segmentColor(index: number): string {
  return SEGMENT_COLORS[index % SEGMENT_COLORS.length];
}

/** Segment colors for the rep report. Skips red. */
export function repSegmentColor(index: number): string {
  return REP_SEGMENT_COLORS[index % REP_SEGMENT_COLORS.length];
}

export function scoreBandColor(label: string): string {
  const nums = label.match(/\d+/g)?.map((part) => Number(part)) ?? [];
  const mark = nums.length ? Math.max(...nums) : null;
  if (mark == null) return 'var(--blue)';
  if (mark < 50) return 'var(--r)';
  if (mark < 70) return 'var(--a)';
  if (mark < 85) return 'var(--pu)';
  return 'var(--g)';
}

/** Rep chart marks. Blue is the default. Orange is a low score. */
export function scoreMarkColor(score: number): string {
  if (score < 65) return 'var(--a)';
  return 'var(--blue)';
}

export function accentFromIconShell(shell?: string | null): AnalyticsAccent {
  const value = shell ?? '';
  if (value.includes('emerald')) return 'emerald';
  if (value.includes('violet')) return 'violet';
  if (value.includes('amber') || value.includes('orange') || value.includes('yellow')) return 'amber';
  if (value.includes('red')) return 'rose';
  if (value.includes('sky')) return 'sky';
  return 'blue';
}

const NEUTRAL_SURFACE = 'border border-[color:var(--line)] bg-[color:var(--s1)]';

const STROKE: Record<AnalyticsAccent, string> = {
  blue: 'var(--blue)',
  sky: 'var(--blue)',
  violet: 'var(--pu)',
  emerald: 'var(--g)',
  amber: 'var(--a)',
  rose: 'var(--r)',
};

export function analyticsAccentTile(_accent: AnalyticsAccent): string {
  return NEUTRAL_SURFACE;
}

export function analyticsAccentPanel(_accent: AnalyticsAccent): string {
  return NEUTRAL_SURFACE;
}

export function analyticsAccentStroke(accent: AnalyticsAccent): string {
  return STROKE[accent];
}
