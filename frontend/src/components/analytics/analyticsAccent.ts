/** Shared accent washes so analytics cards separate in light mode. Uses existing tokens. */

export type AnalyticsAccent = 'blue' | 'sky' | 'violet' | 'emerald' | 'amber' | 'rose';

export const SEGMENT_COLORS = ['var(--blue)', 'var(--pu)', 'var(--g)', 'var(--a)', 'var(--r)'] as const;

export function segmentColor(index: number): string {
  return SEGMENT_COLORS[index % SEGMENT_COLORS.length];
}

export function scoreBandColor(label: string): string {
  const nums = label.match(/\d+/g)?.map((part) => Number(part)) ?? [];
  const mark = nums.length ? Math.max(...nums) : null;
  if (mark == null) return 'var(--blue)';
  if (mark < 50) return 'var(--r)';
  if (mark < 70) return 'var(--a)';
  if (mark < 85) return 'var(--blue)';
  return 'var(--g)';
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

const TILE: Record<AnalyticsAccent, string> = {
  blue: 'border-[color:color-mix(in_oklab,var(--blue)_42%,var(--line2))] bg-[linear-gradient(165deg,color-mix(in_oklab,var(--blue)_16%,var(--s1)),var(--s1)_58%)] shadow-[inset_4px_0_0_var(--blue),0_1px_2px_rgba(16,24,40,0.06)] dark:shadow-[inset_4px_0_0_var(--blue),0_2px_12px_rgba(0,0,0,0.28)]',
  sky: 'border-[color:color-mix(in_oklab,var(--blue)_42%,var(--line2))] bg-[linear-gradient(165deg,color-mix(in_oklab,var(--blue)_18%,var(--s1)),var(--s1)_58%)] shadow-[inset_4px_0_0_var(--blue),0_1px_2px_rgba(16,24,40,0.06)] dark:shadow-[inset_4px_0_0_var(--blue),0_2px_12px_rgba(0,0,0,0.28)]',
  violet:
    'border-[color:color-mix(in_oklab,var(--pu)_42%,var(--line2))] bg-[linear-gradient(165deg,color-mix(in_oklab,var(--pu)_16%,var(--s1)),var(--s1)_58%)] shadow-[inset_4px_0_0_var(--pu),0_1px_2px_rgba(16,24,40,0.06)] dark:shadow-[inset_4px_0_0_var(--pu),0_2px_12px_rgba(0,0,0,0.28)]',
  emerald:
    'border-[color:color-mix(in_oklab,var(--g)_42%,var(--line2))] bg-[linear-gradient(165deg,color-mix(in_oklab,var(--g)_14%,var(--s1)),var(--s1)_58%)] shadow-[inset_4px_0_0_var(--g),0_1px_2px_rgba(16,24,40,0.06)] dark:shadow-[inset_4px_0_0_var(--g),0_2px_12px_rgba(0,0,0,0.28)]',
  amber:
    'border-[color:color-mix(in_oklab,var(--a)_46%,var(--line2))] bg-[linear-gradient(165deg,color-mix(in_oklab,var(--a)_16%,var(--s1)),var(--s1)_58%)] shadow-[inset_4px_0_0_var(--a),0_1px_2px_rgba(16,24,40,0.06)] dark:shadow-[inset_4px_0_0_var(--a),0_2px_12px_rgba(0,0,0,0.28)]',
  rose: 'border-[color:color-mix(in_oklab,var(--r)_42%,var(--line2))] bg-[linear-gradient(165deg,color-mix(in_oklab,var(--r)_12%,var(--s1)),var(--s1)_58%)] shadow-[inset_4px_0_0_var(--r),0_1px_2px_rgba(16,24,40,0.06)] dark:shadow-[inset_4px_0_0_var(--r),0_2px_12px_rgba(0,0,0,0.28)]',
};

const PANEL: Record<AnalyticsAccent, string> = {
  blue: 'border-[color:color-mix(in_oklab,var(--blue)_34%,var(--line2))] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--blue)_9%,var(--s1)),var(--s1)_46%)] shadow-[inset_4px_0_0_var(--blue)]',
  sky: 'border-[color:color-mix(in_oklab,var(--blue)_34%,var(--line2))] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--blue)_10%,var(--s1)),var(--s1)_46%)] shadow-[inset_4px_0_0_var(--blue)]',
  violet:
    'border-[color:color-mix(in_oklab,var(--pu)_34%,var(--line2))] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--pu)_9%,var(--s1)),var(--s1)_46%)] shadow-[inset_4px_0_0_var(--pu)]',
  emerald:
    'border-[color:color-mix(in_oklab,var(--g)_34%,var(--line2))] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--g)_9%,var(--s1)),var(--s1)_46%)] shadow-[inset_4px_0_0_var(--g)]',
  amber:
    'border-[color:color-mix(in_oklab,var(--a)_38%,var(--line2))] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--a)_10%,var(--s1)),var(--s1)_46%)] shadow-[inset_4px_0_0_var(--a)]',
  rose: 'border-[color:color-mix(in_oklab,var(--r)_34%,var(--line2))] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--r)_8%,var(--s1)),var(--s1)_46%)] shadow-[inset_4px_0_0_var(--r)]',
};

const STROKE: Record<AnalyticsAccent, string> = {
  blue: 'var(--blue)',
  sky: 'var(--blue)',
  violet: 'var(--pu)',
  emerald: 'var(--g)',
  amber: 'var(--a)',
  rose: 'var(--r)',
};

export function analyticsAccentTile(accent: AnalyticsAccent): string {
  return TILE[accent];
}

export function analyticsAccentPanel(accent: AnalyticsAccent): string {
  return PANEL[accent];
}

export function analyticsAccentStroke(accent: AnalyticsAccent): string {
  return STROKE[accent];
}
