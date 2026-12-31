import type { RosterRep } from '@/components/workspace/AdminOverviewKpis';
import type { TeamMember } from '@/features/settings/api';

export type Skill = { key: string; label: string; score: number | null; samples: number };
export type RosterRow = { member: TeamMember; rep?: RosterRep; skill?: Skill & { score: number } };
export type RosterSort = 'priority' | 'lowest' | 'recent' | 'name';

export const ROSTER_SORTS: { id: RosterSort; label: string }[] = [
  { id: 'priority', label: 'Needs attention first' },
  { id: 'lowest', label: 'Lowest score' },
  { id: 'recent', label: 'Least recently active' },
  { id: 'name', label: 'Name A to Z' },
];

/** First letter of the first and last name. Handles "jane.doe" style names taken from emails. */
export function memberInitials(name: string): string {
  const parts = (name.split('@')[0] ?? '')
    .split(/[\s._]+/)
    .map((p) => p.match(/\p{L}/u)?.[0])
    .filter((c): c is string => Boolean(c));
  if (!parts.length) return name.trim().charAt(0).toUpperCase() || '?';
  return (parts[0]! + (parts.length > 1 ? parts[parts.length - 1]! : '')).toUpperCase();
}

export function timeAgo(iso: string | null | undefined, now = Date.now()): string | null {
  const at = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(at)) return null;
  const mins = Math.max(0, Math.floor((now - at) / 60_000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  const days = Math.floor(mins / 1440);
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const inHatch = (r?: RosterRep) => r?.status === 'in_onboarding' || r?.status === 'checks_pending';

export function matchesFilter(row: RosterRow, filter: string): boolean {
  if (filter === 'all') return true;
  if (filter === 'attention') return Boolean(row.rep?.needs_attention);
  if (filter === 'ready') return row.rep?.status === 'ready';
  if (filter === 'hatch') return inHatch(row.rep);
  return `team:${row.rep?.team}` === filter;
}

export function matchesSearch(member: TeamMember, q: string, extra?: string | null): boolean {
  const needle = q.trim().toLowerCase();
  return !needle || [member.full_name, member.email, extra].some((v) => v?.toLowerCase().includes(needle));
}

export function teamFilters(rows: RosterRow[]): { id: string; label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const { rep } of rows) if (rep?.team) counts.set(rep.team, (counts.get(rep.team) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ id: `team:${name}`, label: name.charAt(0).toUpperCase() + name.slice(1), count }));
}

const lowest = (r?: RosterRep) => Math.min(r?.practice_score ?? 101, r?.call_score ?? 101);
const rank = (r?: RosterRep) => (r?.needs_attention ? (r.urgent ? 0 : 1) : 2);
const seen = (r?: RosterRep) => (r?.last_active_at ? Date.parse(r.last_active_at) : 0);

export function sortRows(rows: RosterRow[], sort: RosterSort): RosterRow[] {
  const by = (a?: RosterRep, b?: RosterRep) => {
    if (sort === 'priority') return rank(a) - rank(b) || lowest(a) - lowest(b);
    if (sort === 'lowest') return lowest(a) - lowest(b);
    if (sort === 'recent') return seen(a) - seen(b);
    return 0;
  };
  return [...rows].sort((a, b) => by(a.rep, b.rep) || a.member.full_name.localeCompare(b.member.full_name));
}

const OBJECTION_SKILL: Record<string, string> = { Payment: 'payment', Price: 'payment', 'Trade-in': 'trade_in' };

/** The drill that best fits this rep; the dialog falls back to today's recommendation. */
export function drillFor({ rep, skill }: RosterRow): { actionId: string; score: number | null } {
  if (skill) return { actionId: `drill:${skill.key}`, score: skill.score };
  return { actionId: `drill:${OBJECTION_SKILL[rep?.missed_objection_type ?? ''] ?? 'general'}`, score: null };
}
