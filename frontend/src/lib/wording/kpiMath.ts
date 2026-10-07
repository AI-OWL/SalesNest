import type { WordingAudience } from '@/lib/wording/audience';

/** Below this, a location is not scored as failing. */
export const MIN_LOCATION_SESSIONS = 5;

/** Dollar or win-rate claims need at least this many deals. */
export const MIN_DOLLAR_DEALS = 42;

export const MIN_DOLLAR_WINDOW_DAYS = 90;

/** Manager readiness target used in comparison lines. */
export const READINESS_TARGET_PCT = 40;

export const INACTIVE_RISK_DAYS = 9;

const GENERIC_ADVICE =
  /\b(look at reps|anyone under|follow up with anyone|reps under halfway|most reps|the next group|invite anyone|keep the streak|no change from|open reps under|run one objection|simplify module entry|rebalance workloads|rebalance the reps)\b/i;

export type KpiPerson = {
  id: string;
  name: string;
  pct: number | null;
  daysInactive: number | null;
  pipelineDollars: number | null;
  stuckModule: string | null;
};

export type HeatmapCell = {
  user_id: string;
  rep_name: string;
  module_title: string;
  status: string;
  score: number | null;
};

export type EnrollmentProgressRow = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  progress_percent: number;
  last_active_at?: string | null;
  avg_score?: number;
};

export function firstName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'Rep';
  return trimmed.split(/\s+/)[0] || trimmed;
}

export function daysSince(iso: string | null | undefined, now = Date.now()): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now - t) / 86_400_000));
}

export function isGenericAdvice(text: string | null | undefined): boolean {
  const value = (text ?? '').trim();
  if (!value) return true;
  return GENERIC_ADVICE.test(value);
}

/** Keep a recommendation only when it names someone or somewhere specific. */
export function specificRecommendation(text: string | null | undefined, names: string[] = []): string | null {
  const value = (text ?? '').trim();
  if (!value || isGenericAdvice(value)) return null;
  const named = names.some((name) => {
    const token = firstName(name);
    return token.length > 1 && value.includes(token);
  });
  if (named) return value;
  if (/\b[A-Z][a-z]+ \([^)]+\)/.test(value)) return value;
  return null;
}

export function getComparisonText(input: {
  current: number;
  previous?: number | null;
  delta?: number | null;
  target?: number | null;
  unit?: '%' | '';
  audience?: WordingAudience;
}): string {
  const unit = input.unit ?? '%';
  const current = Math.round(input.current);
  const delta =
    input.delta != null
      ? input.delta
      : input.previous != null
        ? input.current - input.previous
        : null;
  const bits: string[] = [];
  if (delta != null && Number.isFinite(delta) && delta !== 0) {
    const abs = Math.abs(Math.round(delta * 10) / 10);
    const body = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
    const previous =
      input.previous != null ? Math.round(input.previous) : Math.round(current - delta);
    bits.push(
      delta > 0
        ? `up from ${previous}${unit}`
        : `down from ${previous}${unit}`,
    );
    if (body && input.audience === 'rep') {
      bits[0] = delta > 0 ? `up ${body}${unit}` : `down ${body}${unit}`;
    }
  }
  if (input.target != null) bits.push(`target ${Math.round(input.target)}${unit}`);
  if (bits.length === 0) return '';
  return bits.join(', ');
}

export function formatMoney(dollars: number): string {
  const abs = Math.abs(dollars);
  if (abs >= 1000) {
    const k = abs / 1000;
    const body = k >= 10 ? String(Math.round(k)) : (Math.round(k * 10) / 10).toString();
    return `${dollars < 0 ? '-' : ''}$${body}K`;
  }
  return `${dollars < 0 ? '-' : ''}$${Math.round(abs).toLocaleString()}`;
}

/**
 * Dollar claims only when the sample is large enough to defend.
 * Returns null instead of a placeholder figure.
 */
export function getDollarImpact(input: {
  dollars: number | null | undefined;
  dealCount: number | null | undefined;
  windowDays?: number;
}): string | null {
  const dollars = input.dollars;
  const deals = input.dealCount;
  if (dollars == null || !Number.isFinite(dollars) || dollars === 0) return null;
  if (deals == null || deals < MIN_DOLLAR_DEALS) return null;
  const windowDays = input.windowDays ?? MIN_DOLLAR_WINDOW_DAYS;
  return `${formatMoney(dollars)} of open pipeline — based on ${deals} deals over the last ${windowDays} days`;
}

export function getRiskFallback(people: KpiPerson[]): string | null {
  const inactive = people.filter((p) => (p.daysInactive ?? 0) >= INACTIVE_RISK_DAYS);
  if (inactive.length > 0) {
    const names = inactive
      .slice(0, 3)
      .map((p) => firstName(p.name))
      .join(', ');
    return `${inactive.length} rep${inactive.length === 1 ? '' : 's'} with no activity in ${INACTIVE_RISK_DAYS}+ days (${names})`;
  }
  const behind = people.filter((p) => p.pct != null && p.pct < READINESS_TARGET_PCT);
  if (behind.length === 0) return null;
  const listed = behind
    .slice(0, 3)
    .map((p) => `${firstName(p.name)} (${Math.round(p.pct ?? 0)}%)`)
    .join(', ');
  return `${listed} — under the ${READINESS_TARGET_PCT}% target`;
}

export function getStallBottleneck(people: KpiPerson[]): string | null {
  const stalled = people.filter((p) => p.pct == null || p.pct < READINESS_TARGET_PCT || p.stuckModule);
  const withModule = stalled.filter((p) => p.stuckModule);
  if (withModule.length === 0) return null;
  const counts = new Map<string, number>();
  for (const person of withModule) {
    const key = person.stuckModule as string;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let top = '';
  let topCount = 0;
  for (const [moduleName, count] of counts) {
    if (count > topCount) {
      top = moduleName;
      topCount = count;
    }
  }
  if (!top || topCount === 0) return null;
  const pct = Math.round((topCount / withModule.length) * 100);
  return `${pct}% of stalled reps are stuck on ${top}`;
}

export function peerPercentile(score: number, peerScores: number[]): number | null {
  const peers = peerScores.filter((n) => Number.isFinite(n));
  if (peers.length < 2) return null;
  const below = peers.filter((n) => n < score).length;
  return Math.round((below / peers.length) * 100);
}

export function repScoreLine(score: number, peerScores: number[], scenario = 'this scenario'): string | null {
  const pct = peerPercentile(score, peerScores);
  if (pct == null) return null;
  return `${Math.round(score)}/100 — stronger than ${pct}% of reps on ${scenario}`;
}

export function peopleFromWorkspace(input: {
  reps?: EnrollmentProgressRow[] | null;
  heatmap?: HeatmapCell[] | null;
  now?: number;
}): KpiPerson[] {
  const now = input.now ?? Date.now();
  const stuckByUser = new Map<string, string>();
  for (const cell of input.heatmap ?? []) {
    const status = String(cell.status || '').toLowerCase();
    const open = status !== 'completed' && status !== 'passed' && status !== 'graduated';
    if (open && cell.module_title && !stuckByUser.has(cell.user_id)) {
      stuckByUser.set(cell.user_id, cell.module_title);
    }
  }

  const fromReps = new Map<string, KpiPerson>();
  for (const row of input.reps ?? []) {
    const name = (row.full_name || '').trim() || (row.email || '').split('@')[0] || 'Rep';
    fromReps.set(row.user_id, {
      id: row.user_id,
      name,
      pct: Number.isFinite(row.progress_percent) ? Math.round(row.progress_percent) : null,
      daysInactive: daysSince(row.last_active_at, now),
      pipelineDollars: null,
      stuckModule: stuckByUser.get(row.user_id) ?? null,
    });
  }

  if (fromReps.size > 0) return [...fromReps.values()];

  const grouped = new Map<string, { name: string; scores: number[]; stuck: string | null }>();
  for (const cell of input.heatmap ?? []) {
    const current = grouped.get(cell.user_id) ?? {
      name: cell.rep_name || 'Rep',
      scores: [],
      stuck: null as string | null,
    };
    if (typeof cell.score === 'number' && Number.isFinite(cell.score)) current.scores.push(cell.score);
    const status = String(cell.status || '').toLowerCase();
    if (!current.stuck && status !== 'completed' && status !== 'passed' && cell.module_title) {
      current.stuck = cell.module_title;
    }
    grouped.set(cell.user_id, current);
  }
  return [...grouped.entries()].map(([id, row]) => ({
    id,
    name: row.name,
    pct: row.scores.length
      ? Math.round(row.scores.reduce((a, b) => a + b, 0) / row.scores.length)
      : null,
    daysInactive: null,
    pipelineDollars: null,
    stuckModule: row.stuck,
  }));
}

export type LocationScoreInput = {
  id: string;
  name: string;
  score: number;
  trend7d: number;
  insufficient: boolean;
};

/** Risk rank 1 is the weakest scored location. Thin-data locations are unranked. */
export function locationRiskRanks(locations: LocationScoreInput[]): Map<string, { rank: number; of: number }> {
  const scored = locations
    .filter((loc) => !loc.insufficient)
    .slice()
    .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));
  const ranks = new Map<string, { rank: number; of: number }>();
  scored.forEach((loc, index) => {
    ranks.set(loc.id, { rank: index + 1, of: scored.length });
  });
  return ranks;
}

export function formatLocationScore(
  location: LocationScoreInput,
  ranks: Map<string, { rank: number; of: number }>,
): string {
  if (location.insufficient) {
    return `${location.name} — still gathering data, not yet scored`;
  }
  const trend =
    location.trend7d > 0
      ? `up ${location.trend7d} in 7 days`
      : location.trend7d < 0
        ? `down ${Math.abs(location.trend7d)} in 7 days`
        : 'flat over 7 days';
  const rank = ranks.get(location.id);
  const rankBit = rank ? `, risk rank ${rank.rank} of ${rank.of}` : '';
  const flag = location.score < 50 ? ', flagged this week' : '';
  return `${location.name}: ${Math.round(location.score)}/100 — ${trend}${rankBit}${flag}`;
}

export type RoleKpiPanelModel = {
  title: string;
  headline: string;
  comparison: string;
  people: { id: string; name: string; detail: string; href: string }[];
  actions: { label: string; href: string }[];
  bottleneck: string | null;
  impact: string | null;
};

function personHref(id: string): string {
  return `/hatch/team-progress?rep=${encodeURIComponent(id)}`;
}

/**
 * Drill-down for a readiness number. Returns null when fewer than four of the
 * five required sections can be filled from real data.
 */
export function buildReadinessPanel(input: {
  audience: WordingAudience;
  title: string;
  current: number;
  previous?: number | null;
  delta?: number | null;
  target?: number | null;
  people: KpiPerson[];
  pipelineDollars?: number | null;
  dealCount?: number | null;
  unit?: '%' | '';
}): RoleKpiPanelModel | null {
  const people = input.people.filter((p) => p.name.trim());
  if (people.length === 0) return null;

  const unit = input.unit ?? '%';
  const comparison = getComparisonText({
    current: input.current,
    previous: input.previous,
    delta: input.delta,
    target: unit === '%' ? (input.target ?? (input.audience === 'rep' ? null : READINESS_TARGET_PCT)) : input.target,
    unit,
    audience: input.audience,
  });
  const headline = unit === '%' ? `${Math.round(input.current)}%` : Math.round(input.current).toLocaleString();
  const shown = [...people].sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101)).slice(0, 6);
  const rows = shown.map((person) => ({
    id: person.id,
    name: firstName(person.name),
    detail:
      person.pct != null
        ? `${Math.round(person.pct)}%${person.daysInactive != null ? ` · ${person.daysInactive}d since last activity` : ''}`
        : person.daysInactive != null
          ? `${person.daysInactive}d since last activity`
          : 'Open this rep',
    href: personHref(person.id),
  }));
  const actions = rows.slice(0, 3).map((row) => ({
    label: `Open ${row.name}`,
    href: row.href,
  }));
  const bottleneck = getStallBottleneck(people);
  const dollars = getDollarImpact({
    dollars: input.pipelineDollars,
    dealCount: input.dealCount,
  });
  const impact = dollars ?? getRiskFallback(people);

  const filled = [Boolean(comparison || headline), rows.length > 0, actions.length > 0, Boolean(bottleneck), Boolean(impact)];
  const missing = filled.filter((ok) => !ok).length;
  if (missing > 1) return null;

  return {
    title: input.title,
    headline: comparison ? `${headline} (${comparison})` : headline,
    comparison,
    people: rows,
    actions,
    bottleneck,
    impact,
  };
}
