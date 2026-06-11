export type AnalyticsPresetDays = 1 | 7 | 30;

export type AnalyticsDateRange =
  | { mode: 'preset'; days: AnalyticsPresetDays }
  | { mode: 'custom'; start: string; end: string };

export const DEFAULT_ANALYTICS_DATE_RANGE: AnalyticsDateRange = { mode: 'preset', days: 30 };

export const ANALYTICS_PRESET_OPTIONS: { days: AnalyticsPresetDays; label: string }[] = [
  { days: 1, label: '1D' },
  { days: 7, label: '7D' },
  { days: 30, label: '30D' },
];

export function analyticsRangeQueryKey(range: AnalyticsDateRange): string {
  if (range.mode === 'preset') return `preset:${range.days}`;
  return `custom:${range.start}:${range.end}`;
}

export function analyticsRangeQueryString(range: AnalyticsDateRange): string {
  if (range.mode === 'preset') {
    return `range_days=${range.days}`;
  }
  const params = new URLSearchParams({
    start_date: range.start,
    end_date: range.end,
  });
  return params.toString();
}

/** Effective span in days — for labels and KPI comparison copy. */
export function effectiveRangeDays(range: AnalyticsDateRange): number {
  if (range.mode === 'preset') return range.days;
  const start = parseIsoDate(range.start);
  const end = parseIsoDate(range.end);
  if (!start || !end) return 30;
  const ms = Math.abs(end.getTime() - start.getTime());
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

export function analyticsRangeLabel(range: AnalyticsDateRange): string {
  if (range.mode === 'preset') {
    if (range.days === 1) return 'Today';
    if (range.days === 7) return 'Last 7 days';
    return 'Last 30 days';
  }
  return `${formatDisplayDate(range.start)} – ${formatDisplayDate(range.end)}`;
}

export function analyticsRangeComparisonLead(range: AnalyticsDateRange): string {
  const days = effectiveRangeDays(range);
  if (days <= 1) return 'prior day';
  if (days <= 7) return 'prior week';
  if (days <= 31) return 'prior month';
  return 'prior period';
}

export function isSameAnalyticsRange(a: AnalyticsDateRange, b: AnalyticsDateRange): boolean {
  return analyticsRangeQueryKey(a) === analyticsRangeQueryKey(b);
}

export function presetRange(days: AnalyticsPresetDays): AnalyticsDateRange {
  return { mode: 'preset', days };
}

export function customRange(start: string, end: string): AnalyticsDateRange {
  return { mode: 'custom', start, end };
}

/** Default custom range: last 30 days ending today. */
export function defaultCustomRange(): AnalyticsDateRange {
  const end = isoDateOnly(new Date());
  const start = isoDateOnly(daysAgo(29));
  return customRange(start, end);
}

export function isoDateOnly(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T12:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDisplayDate(iso: string): string {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Map legacy numeric rangeDays to preset (for gradual migration). */
export function analyticsRangeFromLegacyDays(days: number): AnalyticsDateRange {
  if (days <= 1) return presetRange(1);
  if (days <= 7) return presetRange(7);
  return presetRange(30);
}

/** Legacy KPI string key used by chart components. */
export function analyticsRangeLegacyKey(range: AnalyticsDateRange): '7d' | '30d' | '90d' {
  const days = effectiveRangeDays(range);
  if (days <= 7) return '7d';
  if (days <= 30) return '30d';
  return '90d';
}
