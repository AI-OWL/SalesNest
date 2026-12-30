import { customRange, effectiveRangeDays, isoDateOnly } from '@/lib/analytics/analyticsDateRange';

export const RANGE_PRESETS = [
  { id: 'today', label: 'Today', phrase: 'today' },
  { id: 'yesterday', label: 'Yesterday', phrase: 'yesterday' },
  { id: 'week', label: 'Last 7 days', phrase: 'in the last 7 days' },
  { id: 'month', label: 'This month', phrase: 'this month' },
  { id: 'lastMonth', label: 'Last month', phrase: 'last month' },
  { id: 'sixMonths', label: 'Last 6 months', phrase: 'in the last 6 months' },
] as const;

export type RangePreset = (typeof RANGE_PRESETS)[number]['id'];
export type OverviewRange = { preset: RangePreset | 'custom'; start: string; end: string };

export const MAX_RANGE_DAYS = 366; // matches the API limit

export function presetRange(preset: RangePreset, now = new Date()): OverviewRange {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const day = (month: number, date: number) => isoDateOnly(new Date(y, month, date, 12));
  const today = day(m, d);
  const bounds: Record<RangePreset, [string, string]> = {
    today: [today, today],
    yesterday: [day(m, d - 1), day(m, d - 1)],
    week: [day(m, d - 6), today],
    month: [day(m, 1), today],
    lastMonth: [day(m - 1, 1), day(m, 0)],
    sixMonths: [day(m - 6, d + 1), today],
  };
  const [start, end] = bounds[preset];
  return { preset, start, end };
}

export const rangeDays = (start: string, end: string) => effectiveRangeDays(customRange(start, end));

export function customRangeError(start: string, end: string): string | null {
  if (!start || !end) return 'Choose a start and end date.';
  if (end < start) return 'The end date must be on or after the start date.';
  if (start < '2000-01-01') return 'Choose a later start date.';
  if (rangeDays(start, end) > MAX_RANGE_DAYS) return 'Choose a range of one year or less.';
  return null;
}

export function rangeLabel({ preset, start, end }: OverviewRange): string {
  const known = RANGE_PRESETS.find((p) => p.id === preset);
  if (known) return known.label;
  const sameYear = start.slice(0, 4) === end.slice(0, 4) && start.startsWith(String(new Date().getFullYear()));
  const fmt = (iso: string) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      ...(sameYear ? {} : { year: 'numeric' }),
    });
  return start === end ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
}

/** Lowercase phrase that fits after "scores …". */
export function rangePhrase(range: OverviewRange): string {
  return (
    RANGE_PRESETS.find((p) => p.id === range.preset)?.phrase ??
    (range.start === range.end ? `on ${rangeLabel(range)}` : `from ${rangeLabel(range).replace(' – ', ' to ')}`)
  );
}

/** Query string for the Overview endpoints; days follow the viewer's calendar. */
export function rangeQuery({ start, end }: Pick<OverviewRange, 'start' | 'end'>): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  return new URLSearchParams({ start_date: start, end_date: end, tz }).toString();
}

/** A rolling 30 days, so scores don't vanish on the first of the month. */
export function last30Days(now = new Date()): OverviewRange {
  return { preset: 'custom', start: isoDateOnly(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)), end: isoDateOnly(now) };
}
