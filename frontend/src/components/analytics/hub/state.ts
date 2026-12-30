import type { AnalyticsFilters, DateRange, GroupBy, Source, Tab } from './types';

export const TABS: { id: Tab; label: string }[] = [
  { id: 'revenue-activation', label: 'Revenue activation' },
  { id: 'teams', label: 'Teams & rooftops' },
  { id: 'reps', label: 'Rep performance' },
  { id: 'real-calls', label: 'Real calls' },
  { id: 'courses', label: 'Courses & Hatch' },
];

export const DEFAULT_FILTERS: AnalyticsFilters = {
  date_range: '30d',
  start_date: null,
  end_date: null,
  rooftop_id: null,
  role: null,
  source: 'all',
};

export type ViewState = {
  tab: Tab;
  filters: AnalyticsFilters;
  rep: string | null;
  groupBy: GroupBy | null;
};

// Links from the previous analytics page still land on the closest tab.
const LEGACY: Record<string, Tab> = {
  team: 'teams',
  courses: 'courses',
  'training-calls': 'reps',
  'voice-delivery': 'reps',
  voice: 'reps',
  crm: 'revenue-activation',
  onboarding: 'courses',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const uuid = (v: string | null) => (v && UUID.test(v) ? v : null);

export function rangeError(start: string | null, end: string | null): string | null {
  if (!start || !end || !DAY.test(start) || !DAY.test(end)) return 'Pick a start and end date';
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
  if (!Number.isFinite(days)) return 'Pick a start and end date';
  if (days < 0) return 'The end date must be on or after the start date';
  if (days >= 366) return 'Pick a range of up to 366 days';
  if (start < '2000-01-01' || end > '2100-12-31') return 'Those dates are out of range';
  return null;
}

export function parseView(p: { get(name: string): string | null }): ViewState {
  const rep = uuid(p.get('rep'));
  const section = p.get('section');
  let tab = TABS.find((t) => t.id === p.get('tab'))?.id;
  if (!tab) {
    if (rep) tab = 'reps';
    else if (section === 'team' && p.get('teamTab') === 'sales') tab = 'revenue-activation';
    else tab = (section && LEGACY[section]) || 'revenue-activation';
  }
  const start = p.get('start_date');
  const end = p.get('end_date');
  const legacyDays = p.get('range_days');
  const raw = p.get('date_range') ?? (start && end ? 'custom' : legacyDays ? `${legacyDays}d` : '30d');
  const custom = raw === 'custom' && !rangeError(start, end);
  const range: DateRange = custom ? 'custom' : raw === '7d' || raw === '90d' ? raw : '30d';
  const src = p.get('source');
  const source: Source = src === 'practice' || src === 'real_calls' ? src : 'all';
  const group = p.get('group_by');
  return {
    tab,
    rep: tab === 'reps' ? rep : null,
    groupBy: group === 'rooftop' || group === 'role' ? group : null,
    filters: {
      date_range: range,
      start_date: custom ? start : null,
      end_date: custom ? end : null,
      rooftop_id: uuid(p.get('rooftop_id')),
      role: p.get('role')?.trim().slice(0, 80) || null,
      source,
    },
  };
}

export function filterParams(f: AnalyticsFilters): URLSearchParams {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
  return q;
}

export function viewQuery(v: ViewState): string {
  const q = new URLSearchParams({ tab: v.tab });
  filterParams(v.filters).forEach((val, k) => q.set(k, val));
  if (v.groupBy) q.set('group_by', v.groupBy);
  if (v.rep) q.set('rep', v.rep);
  return q.toString();
}

/** "LAST, FIRST" and "first.last@x.com" become "First Last". Mixed case names are kept. */
export function formatName(raw: string): string {
  let name = raw.trim();
  if (name.includes('@') && !name.includes(' ')) name = name.split('@')[0].replace(/[._+\d]+/g, ' ').trim() || name;
  const comma = name.split(',').map((s) => s.trim());
  if (comma.length === 2 && comma[0] && comma[1]) name = `${comma[1]} ${comma[0]}`;
  const flat = name === name.toLowerCase() || name === name.toUpperCase();
  return name
    .split(/\s+/)
    .map((w) => (flat ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');
}
