export type AnalyticsPresetDays = 1 | 7 | 30 | 90;

export type AnalyticsCalendarPreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'this_month'
  | 'last_30_days';

export type AnalyticsDateRange =
  | { mode: 'preset'; days: AnalyticsPresetDays }
  | { mode: 'calendar'; preset: AnalyticsCalendarPreset }
  | { mode: 'custom'; start: string; end: string }
  | { mode: 'all' };

export type AnalyticsPeriodUnit = 'day' | 'week' | 'month';

export type AnalyticsPeriodDescriptor = {
  count: number;
  unit: AnalyticsPeriodUnit;
};

export const DEFAULT_ANALYTICS_DATE_RANGE: AnalyticsDateRange = {
  mode: 'calendar',
  preset: 'last_30_days',
};

/** Lifetime window for the rep Performance Report — History is also all-time by default. */
export const ALL_TIME_ANALYTICS_RANGE: AnalyticsDateRange = { mode: 'all' };

export const ANALYTICS_CALENDAR_OPTIONS: { preset: AnalyticsCalendarPreset; label: string }[] = [
  { preset: 'today', label: 'Today' },
  { preset: 'yesterday', label: 'Yesterday' },
  { preset: 'this_week', label: 'This week' },
  { preset: 'this_month', label: 'This month' },
  { preset: 'last_30_days', label: 'Last 30 days' },
];

/** @deprecated Use ANALYTICS_CALENDAR_OPTIONS. Kept for older call sites. */
export const ANALYTICS_PRESET_OPTIONS: { days: AnalyticsPresetDays; label: string }[] = [
  { days: 1, label: 'Today' },
  { days: 7, label: 'This week' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: '90D' },
];

/** Rep performance report presets (readable labels). */
export const REP_ANALYTICS_PRESET_OPTIONS: { days: Exclude<AnalyticsPresetDays, 1>; label: string }[] = [
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
];

export const CALENDAR_PRESET_LABEL: Record<AnalyticsCalendarPreset, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  this_week: 'This week',
  this_month: 'This month',
  last_30_days: 'Last 30 days',
};

export function analyticsRangeQueryKey(range: AnalyticsDateRange): string {
  if (range.mode === 'all') return 'all';
  if (range.mode === 'preset') return `preset:${range.days}`;
  if (range.mode === 'calendar') return `calendar:${range.preset}`;
  return `custom:${range.start}:${range.end}`;
}

export function analyticsRangeQueryString(range: AnalyticsDateRange): string {
  if (range.mode === 'all') {
    const params = new URLSearchParams({
      start_date: '2015-01-01',
      end_date: isoDateOnly(new Date()),
    });
    return params.toString();
  }
  if (range.mode === 'preset') {
    return `range_days=${range.days}`;
  }
  if (range.mode === 'calendar') {
    const bounds = calendarPresetIsoBounds(range.preset);
    return new URLSearchParams({ start_date: bounds.start, end_date: bounds.end }).toString();
  }
  const params = new URLSearchParams({
    start_date: range.start,
    end_date: range.end,
  });
  return params.toString();
}

/** Effective span in days — for labels and KPI comparison copy. */
export function effectiveRangeDays(range: AnalyticsDateRange): number {
  if (range.mode === 'all') return 3650;
  if (range.mode === 'preset') return range.days;
  if (range.mode === 'calendar') {
    const { startMs, endMs } = analyticsRangeBounds(range);
    return Math.max(1, Math.round((endMs - startMs) / 86_400_000));
  }
  const start = parseIsoDate(range.start);
  const end = parseIsoDate(range.end);
  if (!start || !end) return 30;
  const ms = Math.abs(end.getTime() - start.getTime());
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

/**
 * Map a day span to the best human unit: days (<7), weeks (7–27), months (28+).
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
  if (range.mode === 'calendar') return CALENDAR_PRESET_LABEL[range.preset];
  if (range.mode === 'preset' && range.days === 1) return 'Today';
  const { count, unit } = analyticsRangePeriodDescriptorFromRange(range);
  return formatAnalyticsPeriod(count, unit);
}

/** Caption for KPI sections: "Today", "Last 3 days", "Last 4 weeks", "Last 7 months". */
export function analyticsRangeMetricsCaption(range: AnalyticsDateRange): string {
  if (range.mode === 'all') return 'All time';
  if (range.mode === 'calendar') return CALENDAR_PRESET_LABEL[range.preset];
  if (range.mode === 'preset' && range.days === 1) return 'Today';
  const { count, unit } = analyticsRangePeriodDescriptorFromRange(range);
  return `Last ${formatAnalyticsPeriod(count, unit)}`;
}

export function analyticsRangeLabel(range: AnalyticsDateRange): string {
  if (range.mode === 'all') return 'All time';
  if (range.mode === 'calendar') return CALENDAR_PRESET_LABEL[range.preset];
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
    if (!start || !end) return analyticsRangeBounds(calendarRange('last_30_days'));
    const startMs = startOfLocalDay(start.getTime());
    const endMs = endOfLocalDay(end.getTime());
    return startMs <= endMs ? { startMs, endMs } : { startMs: endMs, endMs: startMs };
  }
  if (range.mode === 'calendar') {
    const bounds = calendarPresetIsoBounds(range.preset);
    const start = parseIsoDate(bounds.start);
    const end = parseIsoDate(bounds.end);
    if (!start || !end) return analyticsRangeBounds(presetRange(30));
    return { startMs: startOfLocalDay(start.getTime()), endMs: endOfLocalDay(end.getTime()) };
  }
  const endMs = endOfLocalDay(Date.now());
  const startMs = startOfLocalDay(Date.now() - (range.days - 1) * 86_400_000);
  return { startMs, endMs };
}

/** Prior period of equal length, immediately before the current range. */
export function analyticsPriorRangeBounds(range: AnalyticsDateRange): { startMs: number; endMs: number } {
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
  if (range.mode === 'all') return 'all saved practice';
  if (range.mode === 'calendar' && range.preset === 'yesterday') return 'prior day';
  if (effectiveRangeDays(range) === 1) return 'prior day';
  const { count, unit } = analyticsRangePeriodDescriptorFromRange(range);
  return `prior ${formatAnalyticsPeriod(count, unit)}`;
}

/** How team analytics compares the current range to an earlier window. */
export type AnalyticsCompareMode =
  | 'prior_period'
  | 'prior_month'
  | 'prior_quarter'
  | 'none';

export const ANALYTICS_COMPARE_MODES: AnalyticsCompareMode[] = [
  'prior_period',
  'prior_month',
  'prior_quarter',
  'none',
];

/** Human label for the compare dropdown (no leading "Compare:"). */
export function analyticsCompareModeLabel(
  mode: AnalyticsCompareMode,
  range: AnalyticsDateRange,
): string {
  if (mode === 'none') return 'No comparison';
  if (mode === 'prior_month') return 'Previous calendar month';
  if (mode === 'prior_quarter') return 'Previous 90 days';
  const lead = analyticsRangeComparisonLead(range);
  if (lead === 'prior day') return 'Previous day';
  if (lead.startsWith('prior ')) {
    const tail = lead.slice('prior '.length);
    return `Previous ${tail}`;
  }
  return lead.charAt(0).toUpperCase() + lead.slice(1);
}

/** Date range to fetch for comparison metrics; `null` when comparison is off. */
export function analyticsCompareRange(
  range: AnalyticsDateRange,
  mode: AnalyticsCompareMode,
): AnalyticsDateRange | null {
  if (mode === 'none') return null;
  if (mode === 'prior_period') {
    const { startMs, endMs } = analyticsPriorRangeBounds(range);
    return customRange(isoDateOnly(new Date(startMs)), isoDateOnly(new Date(endMs)));
  }
  if (mode === 'prior_month') {
    const { endMs } = analyticsRangeBounds(range);
    const d = new Date(endMs);
    const y = d.getFullYear();
    const m = d.getMonth();
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0);
    return customRange(isoDateOnly(start), isoDateOnly(end));
  }
  if (mode === 'prior_quarter') {
    const { startMs } = analyticsRangeBounds(range);
    const end = new Date(startMs - 86_400_000);
    const start = new Date(end.getTime() - 89 * 86_400_000);
    return customRange(isoDateOnly(start), isoDateOnly(end));
  }
  return null;
}

export function isSameAnalyticsRange(a: AnalyticsDateRange, b: AnalyticsDateRange): boolean {
  return analyticsRangeQueryKey(a) === analyticsRangeQueryKey(b);
}

export function presetRange(days: AnalyticsPresetDays): AnalyticsDateRange {
  return { mode: 'preset', days };
}

export function calendarRange(preset: AnalyticsCalendarPreset): AnalyticsDateRange {
  return { mode: 'calendar', preset };
}

/** Inclusive local ISO dates for a named calendar preset. Weeks start on Monday. */
export function calendarPresetIsoBounds(preset: AnalyticsCalendarPreset): { start: string; end: string } {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  if (preset === 'today') {
    const iso = isoDateOnly(today);
    return { start: iso, end: iso };
  }
  if (preset === 'yesterday') {
    const day = new Date(today);
    day.setDate(day.getDate() - 1);
    const iso = isoDateOnly(day);
    return { start: iso, end: iso };
  }
  if (preset === 'this_week') {
    const day = today.getDay();
    const mondayOffset = day === 0 ? 6 : day - 1;
    const start = new Date(today);
    start.setDate(today.getDate() - mondayOffset);
    return { start: isoDateOnly(start), end: isoDateOnly(today) };
  }
  if (preset === 'this_month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1, 12);
    return { start: isoDateOnly(start), end: isoDateOnly(today) };
  }
  const start = new Date(today);
  start.setDate(today.getDate() - 29);
  return { start: isoDateOnly(start), end: isoDateOnly(today) };
}

export function allRange(): AnalyticsDateRange {
  return { mode: 'all' };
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
