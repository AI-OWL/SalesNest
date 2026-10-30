import {
  analyticsPriorRangeBounds,
  analyticsRangeBounds,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';

export const DAY_MS = 86_400_000;

export type PracticeVolPoint = { label: string; count: number; startMs: number };
export type ScoreTrendPoint = { idx: number; label: string; raw: number; roll: number; tipDate: string };

export function sessionScore(row: Record<string, unknown>): number | null {
  const v = row.overall_score ?? row.score;
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return null;
}

function firstTimestamp(row: Record<string, unknown>): string {
  for (const key of ['completed_at', 'started_at', 'created_at'] as const) {
    const v = row[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

export function sessionTimeMs(row: Record<string, unknown>): number | null {
  const s = firstTimestamp(row);
  if (!s) return null;
  const t = new Date(s).getTime();
  return Number.isNaN(t) ? null : t;
}

export function isCompletedSimulation(row: Record<string, unknown>): boolean {
  const status = String(row.status ?? '').toLowerCase();
  if (status === 'abandoned') return false;
  const duration = typeof row.duration_seconds === 'number' ? row.duration_seconds : 0;
  const score = sessionScore(row);
  if (duration <= 0 && score == null) return false;
  if (status === 'completed') return true;
  return score != null;
}

function startOfLocalDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function sessionsInRange(
  sessions: Record<string, unknown>[],
  startMs: number,
  endMs: number,
) {
  return sessions.filter((r) => {
    const t = sessionTimeMs(r);
    // Undated rows still happened — don't drop them from KPIs the way History lists them.
    if (t == null) return true;
    return t >= startMs && t <= endMs;
  });
}

export function buildPracticeVolume(
  sessions: Record<string, unknown>[],
  range: AnalyticsDateRange,
): PracticeVolPoint[] {
  const bounds = analyticsRangeBounds(range);
  let { startMs, endMs } = bounds;
  if (range.mode === 'all') {
    const times = sessions
      .map(sessionTimeMs)
      .filter((t): t is number => t != null);
    if (times.length) startMs = startOfLocalDay(Math.min(...times));
  }
  const days = Math.max(1, Math.round((endMs - startMs) / DAY_MS) + 1);
  const inRange = sessionsInRange(sessions, startMs, endMs);
  const useMonth = days > 120;
  const useWeek = !useMonth && days > 31;

  if (useMonth) {
    const out: PracticeVolPoint[] = [];
    const cursor = new Date(startMs);
    cursor.setDate(1);
    cursor.setHours(0, 0, 0, 0);
    while (cursor.getTime() <= endMs) {
      const w = cursor.getTime();
      const next = new Date(cursor);
      next.setMonth(next.getMonth() + 1);
      const end = Math.min(next.getTime(), endMs + 1);
      const count = inRange.filter((r) => {
        const t = sessionTimeMs(r);
        return t != null && t >= w && t < end;
      }).length;
      out.push({
        label: cursor.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
        count,
        startMs: w,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return out;
  }

  if (useWeek) {
    const out: PracticeVolPoint[] = [];
    let w = startOfLocalDay(startMs);
    while (w <= endMs) {
      const end = Math.min(w + 7 * DAY_MS, endMs + 1);
      const count = inRange.filter((r) => {
        const t = sessionTimeMs(r);
        return t != null && t >= w && t < end;
      }).length;
      const d = new Date(w);
      const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      out.push({ label, count, startMs: w });
      w += 7 * DAY_MS;
    }
    return out;
  }

  return Array.from({ length: days }, (_, i) => {
    const bs = startOfLocalDay(startMs + i * DAY_MS);
    const end = bs + DAY_MS;
    const count = inRange.filter((r) => {
      const t = sessionTimeMs(r);
      return t != null && t >= bs && t < end;
    }).length;
    const d = new Date(bs);
    return {
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      count,
      startMs: bs,
    };
  });
}

/** Chronological scored sessions + 5-session rolling average within range. */
export function buildScoreTrendSeries(
  sessions: Record<string, unknown>[],
  range: AnalyticsDateRange,
): ScoreTrendPoint[] {
  const { startMs, endMs } = analyticsRangeBounds(range);
  const inRange = sessionsInRange(sessions, startMs, endMs);
  const scored = inRange
    .map((r) => ({ t: sessionTimeMs(r), score: sessionScore(r) }))
    .filter((r): r is { t: number; score: number } => r.t != null && r.score != null)
    .sort((a, b) => a.t - b.t);
  const window = 5;
  return scored.map((row, i) => {
    const from = Math.max(0, i - window + 1);
    const slice = scored.slice(from, i + 1).map((s) => s.score);
    const roll = Math.round(slice.reduce((a, b) => a + b, 0) / slice.length);
    const d = new Date(row.t);
    return {
      idx: i + 1,
      label: `#${i + 1}`,
      raw: row.score,
      roll,
      tipDate: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    };
  });
}

export function buildPeriodScoreDelta(sessions: Record<string, unknown>[], range: AnalyticsDateRange) {
  const { startMs, endMs } = analyticsRangeBounds(range);
  const prior = analyticsPriorRangeBounds(range);
  const avgBetween = (from: number, to: number) => {
    const scored = sessionsInRange(sessions, from, to)
      .map(sessionScore)
      .filter((s): s is number => s !== null);
    if (!scored.length) return null;
    return Math.round(scored.reduce((a, b) => a + b, 0) / scored.length);
  };
  const thisAvg = avgBetween(startMs, endMs);
  const lastAvg = avgBetween(prior.startMs, prior.endMs);
  return {
    thisAvg,
    lastAvg,
    delta: thisAvg != null && lastAvg != null ? thisAvg - lastAvg : 0,
  };
}

export function computeTotalMinutes(sessions: Record<string, unknown>[]): number {
  return sessions.reduce((sum, r) => {
    const dur = typeof r.duration_seconds === 'number' ? Math.round(r.duration_seconds / 60) : 11;
    return sum + dur;
  }, 0);
}
