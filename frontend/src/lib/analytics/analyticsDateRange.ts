export type AnalyticsPresetDays = 1 | 7 | 30 | 90;

export type AnalyticsDateRange =
  | { mode: 'preset'; days: AnalyticsPresetDays }
  | { mode: 'all' }
  | { mode: 'custom'; start: string; end: string };

export type AnalyticsPeriodUnit = 'day' | 'week' | 'month';

export type AnalyticsPeriodDescriptor = {
  count: number;
  unit: AnalyticsPeriodUnit;
};

export const DEFAULT_ANALYTICS_DATE_RANGE: AnalyticsDateRange = { mode: 'preset', days: 30 };

/** Learn Performance Report: match History (all practice sessions), not a silent 30-day slice. */
export const DEFAULT_REP_LEARN_ANALYTICS_DATE_RANGE: AnalyticsDateRange = { mode: 'all' };

export const ANALYTICS_PRESET_OPTIONS: { days: AnalyticsPresetDays; label: string }[] = [
  { days: 1, label: '1D' },
  { days: 7, label: '7D' },
  { days: 30, label: '30D' },
  { days: 90, label: '90D' },
];

/** Rep performance report presets (readable labels). */
export const REP_ANALYTICS_PRESET_OPTIONS: (
  | { kind: 'all'; label: string }
  | { kind: 'preset'; days: Exclude<AnalyticsPresetDays, 1>; label: string }
)[] = [
  { kind: 'all', label: 'All time' },
  { kind: 'preset', days: 7, label: 'Last 7 days' },
  { kind: 'preset', days: 30, label: 'Last 30 days' },
  { kind: 'preset', days: 90, label: 'Last 90 days' },
];

export function analyticsRangeQueryKey(range: AnalyticsDateRange): string {
  if (range.mode === 'all') return 'all';
  if (range.mode === 'preset') return `preset:${range.days}`;
  return `custom:${range.start}:${range.end}`;
}

export function analyticsRangeQueryString(range: AnalyticsDateRange): string {
  if (range.mode === 'all') {
    return 'all_time=true';
  }
  if (range.mode === 'preset') {
    return `range_days=${range.days}`;
  }
  const params = new URLSearchParams({
    start_date: range.start,
    end_date: range.end,
  });
  return params.toString();
}

/** Effective span in days , for labels and KPI comparison copy. */
export function effectiveRangeDays(range: AnalyticsDateRange): number {
  if (range.mode === 'all') return 3650;
  if (range.mode === 'preset') return range.days;
  const start = parseIsoDate(range.start);
  const end = parseIsoDate(range.end);
  if (!start || !end) return 30;
  const ms = Math.abs(end.getTime() - start.getTime());
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}


/**
 * Map a day span to the best human unit: days (<7), weeks (7 to 27), months (28+).
 * Examples: 3 → 3 days, 14 → 2 weeks, 90 → 3 months.
 */
export function analyticsRangePeriodDescriptor(days: number): AnalyticsPeriodDescriptor {
  const d = Math.max(1, Math.round(days));
  if (d < 7) return { count: d, unit: 'day' };
  if (d < 28) return { count: Math.max(1, Math.round(d / 7)), unit: 'week' };
  return { count: Math.max(1, Math.round(d / 30)), unit: 'month' };
}

export function analyticsRangePeriodDescriptorFromRange(
  range: AnalyticsDateRange,
): AnalyticsPeriodDescriptor {
  return analyticsRangePeriodDescriptor(effectiveRangeDays(range));
}

/** "3 days", "1 week", "4 weeks", "7 months" */
export function formatAnalyticsPeriod(count: number, unit: AnalyticsPeriodUnit): string {
  const noun = count === 1 ? unit : `${unit}s`;
  return `${count} ${noun}`;
}

/** Short period label for compact UI: "3 days", "4 weeks", "1 month". */
export function analyticsRangePeriodLabel(range: AnalyticsDateRange): string {
  if (range.mode === 'all') return 'All time';
  if (range.mode === 'preset' && range.days === 1) return 'Today';
  const { count, unit } = analyticsRangePeriodDescriptorFromRange(range);
  return formatAnalyticsPeriod(count, unit);
}

/** Caption for KPI sections: "Today", "Last 3 days", "Last 4 weeks", "Last 7 months". */
export function analyticsRangeMetricsCaption(range: AnalyticsDateRange): string {
  if (range.mode === 'all') return 'All time';
  if (range.mode === 'preset' && range.days === 1) return 'Today';
  const { count, unit } = analyticsRangePeriodDescriptorFromRange(range);
  return `Last ${formatAnalyticsPeriod(count, unit)}`;
}

export function analyticsRangeLabel(range: AnalyticsDateRange): string {
  if (range.mode === 'all') return 'All time';
  if (range.mode === 'preset' && range.days === 1) return 'Today';
  if (range.mode === 'custom') {
    return `${formatDisplayDate(range.start)} to ${formatDisplayDate(range.end)}`;
  }
  const { count, unit } = analyticsRangePeriodDescriptorFromRange(range);
  return `Last ${formatAnalyticsPeriod(count, unit)}`;
}

/** Inclusive local-day bounds for client-side session filtering. */
export function analyticsRangeBounds(range: AnalyticsDateRange): { startMs: number; endMs: number } {
  if (range.mode === 'all') {
    return { startMs: 0, endMs: endOfLocalDay(Date.now()) };
  }
  if (range.mode === 'custom') {
    const start = parseIsoDate(range.start);
    const end = parseIsoDate(range.end);
    if (!start || !end) return analyticsRangeBounds(presetRange(30));
    const startMs = startOfLocalDay(start.getTime());
    const endMs = endOfLocalDay(end.getTime());
    return startMs <= endMs ? { startMs, endMs } : { startMs: endMs, endMs: startMs };
  }
  const endMs = endOfLocalDay(Date.now());
  const startMs = startOfLocalDay(Date.now() - (range.days - 1) * 86_400_000);
  return { startMs, endMs };
}

/** Prior period of equal length, immediately before the current range. */
export function analyticsPriorRangeBounds(range: AnalyticsDateRange): { startMs: number; endMs: number } {
  if (range.mode === 'all') {
    // No meaningful prior window for all-time; keep empty so deltas stay neutral.
    return { startMs: 0, endMs: -1 };
  }
  const { startMs, endMs } = analyticsRangeBounds(range);
  const spanMs = endMs - startMs + 1;
  return { startMs: startMs - spanMs, endMs: startMs - 1 };
}

function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function endOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function analyticsRangeComparisonLead(range: AnalyticsDateRange): string {
  if (range.mode === 'all') return 'prior period (n/a)';
  if (effectiveRangeDays(range) === 1) return 'prior day';
  const { count, unit } = analyticsRangePeriodDescriptorFromRange(range);
  return `prior ${formatAnalyticsPeriod(count, unit)}`;
}

export function isSameAnalyticsRange(a: AnalyticsDateRange, b: AnalyticsDateRange): boolean {
  return analyticsRangeQueryKey(a) === analyticsRangeQueryKey(b);
}

export function allTimeRange(): AnalyticsDateRange {
  return { mode: 'all' };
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
  if (days <= 30) return presetRange(30);
  return presetRange(90);
}

/** Legacy KPI string key used by chart components. */
export function analyticsRangeLegacyKey(range: AnalyticsDateRange): '7d' | '30d' | '90d' {
  const days = effectiveRangeDays(range);
  if (days <= 7) return '7d';
  if (days <= 30) return '30d';
  return '90d';
}
