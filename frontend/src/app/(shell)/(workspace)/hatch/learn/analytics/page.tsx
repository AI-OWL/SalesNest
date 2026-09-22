'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  Loader2,
  Play,
  TrendingUp,
  Trophy,
  Users,
  ArrowRight,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
  ReferenceLine,
} from 'recharts';
import type { SkillRadarData } from '@/components/analytics/SkillRadar';
import { RepDeepAnalytics } from '@/features/analytics/rep/RepDeepAnalytics';
import { RepPerformanceDateRangeControl } from '@/features/analytics/rep/RepPerformanceDateRangeControl';
import { RepSkillSuperpowersPanel } from '@/features/analytics/rep/RepSkillSuperpowersPanel';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';
import { repAnalyticsQueryKey, repAnalyticsUrl } from '@/features/analytics/rep/repAnalyticsFetch';
import {
  ALL_TIME_ANALYTICS_RANGE,
  analyticsPriorRangeBounds,
  analyticsRangeBounds,
  analyticsRangeComparisonLead,
  analyticsRangeLabel,
  analyticsRangeMetricsCaption,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { authFetch } from '@/lib/api/authFetch';
import type { GamificationSummary } from '@/features/gamification/api';
import { normalizeSessionsPayload } from '@/features/training/fetchTrainingSessionsList';
import { useAuthStore } from '@/store/authStore';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RepPageHeader } from '@/components/layout/RepPageHeader';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { HATCH_ERROR_ALERT_BANNER_CLASS, REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';

// ─── Constants ────────────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
const SURFACE = ENTERPRISE_SURFACE_PANEL;

// ─── Types ────────────────────────────────────────────────────────────────────

type PersonaCompatibilityItem = { name: string; score: number; label: string; disc?: string };
type FrictionObjectionItem = { text: string; severity: 'hot' | 'warm' | 'cold'; frequency: number };
type GoldenPatternItem = { title: string; body: string; badge: string };

type PracticeVolPoint = { label: string; count: number; startMs: number };
type ScoreTrendPoint = { idx: number; label: string; raw: number; roll: number; tipDate: string };

// ─── Data helpers ─────────────────────────────────────────────────────────────

function sessionScore(row: Record<string, unknown>): number | null {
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

function sessionTimeMs(row: Record<string, unknown>): number | null {
  const s = firstTimestamp(row);
  if (!s) return null;
  const t = new Date(s).getTime();
  return Number.isNaN(t) ? null : t;
}

function isCompletedSimulation(row: Record<string, unknown>): boolean {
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

function sessionsInRange(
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

function buildPracticeVolume(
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
function buildScoreTrendSeries(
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



function buildPeriodScoreDelta(sessions: Record<string, unknown>[], range: AnalyticsDateRange) {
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



function computeTotalMinutes(sessions: Record<string, unknown>[]): number {
  return sessions.reduce((sum, r) => {
    const dur = typeof r.duration_seconds === 'number' ? Math.round(r.duration_seconds / 60) : 11;
    return sum + dur;
  }, 0);
}

// ─── Practice volume, score trend ─────────────────────────────────────────────

function PracticeVolTooltip({ active, payload }: { active?: boolean; payload?: { payload?: PracticeVolPoint }[] }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-lg">
      <p className="mb-1 text-[11px] font-semibold text-[color:var(--t2)]">{new Date(row.startMs).toLocaleDateString()}</p>
      <p className="text-[13px] font-bold text-[color:var(--t1)]">{row.count} session{row.count !== 1 ? 's' : ''}</p>
    </div>
  );
}

function practiceVolumeYTicks(maxCount: number): number[] {
  if (maxCount <= 0) return [0, 1];
  if (maxCount <= 6) return Array.from({ length: maxCount + 1 }, (_, i) => i);
  const target = 5;
  const step = Math.max(1, Math.ceil(maxCount / target));
  const ticks = new Set<number>([0, maxCount]);
  for (let v = step; v < maxCount; v += step) ticks.add(v);
  return [...ticks].sort((a, b) => a - b);
}

function PracticeVolumeChart({ data, timeframeLabel }: { data: PracticeVolPoint[]; timeframeLabel: string }) {
  const sum = data.reduce((a, d) => a + d.count, 0);
  if (!data.length || sum === 0) {
    return (
      <p className="px-4 py-10 text-center text-[13px] leading-relaxed text-[color:var(--t2)]">
        Welcome — once you complete scored practice in {timeframeLabel.toLowerCase()}, you will see how often you are training here. Try a run from the practice hub anytime.
      </p>
    );
  }
  const maxCount = Math.max(...data.map((d) => d.count), 0);
  const yMax = Math.max(1, maxCount);
  const yTicks = practiceVolumeYTicks(yMax);
  const tickInterval = data.length > 18 ? Math.ceil(data.length / 9) : data.length > 11 ? 1 : 0;
  const xAxisHeight = data.length > 14 ? 52 : 28;
  const denseX = data.length > 14;
  /** Tight margins so the plot + axes use the card; extra bottom when x labels are angled. */
  const chartMargin = { top: 6, right: 4, left: 0, bottom: denseX ? 6 : 2 };
  return (
    <div className="h-[clamp(260px,38vh,340px)] w-full sm:h-[clamp(280px,36vh,380px)]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={chartMargin}
          barCategoryGap="4%"
          barGap={2}
        >
          <CartesianGrid strokeDasharray="3 4" stroke="var(--line2)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: 'var(--t2)' }}
            axisLine={{ stroke: 'var(--line2)', strokeOpacity: 0.85 }}
            tickLine={false}
            interval={tickInterval}
            angle={denseX ? -32 : 0}
            textAnchor={denseX ? 'end' : 'middle'}
            height={xAxisHeight}
            padding={{ left: 0, right: 0 }}
          />
          <YAxis
            allowDecimals={false}
            width={26}
            tick={{ fontSize: 10, fill: 'var(--t2)' }}
            axisLine={{ stroke: 'var(--line2)', strokeOpacity: 0.85 }}
            tickLine={false}
            domain={[0, yMax]}
            ticks={yTicks}
            tickFormatter={(v) => String(v)}
          />
          <Tooltip content={<PracticeVolTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
          <Bar dataKey="count" name="Sessions" fill="var(--blue)" fillOpacity={0.4} radius={[4, 4, 0, 0]} maxBarSize={56} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ScoreTrendTooltip({ active, payload }: { active?: boolean; payload?: { payload?: ScoreTrendPoint }[] }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-lg">
      <p className="mb-1 text-[11px] text-[color:var(--t2)]">{row.tipDate}</p>
      <p className="text-[12px] text-[color:var(--t2)]">Single call: <span className="font-bold text-[color:var(--t1)]">{row.raw}</span></p>
      <p className="text-[12px] text-[color:var(--t2)]">{row.idx >= 5 ? '5-call avg' : `Avg (${row.idx} call${row.idx !== 1 ? 's' : ''})`}: <span className="font-bold text-[color:var(--blue)]">{row.roll}</span></p>
    </div>
  );
}

function ScoreTrendChart({ series }: { series: ScoreTrendPoint[] }) {
  if (series.length < 2) {
    return (
      <p className="px-4 py-10 text-center text-[13px] leading-relaxed text-[color:var(--t2)]">
        After two scored simulations in this period, we plot how your scores move with your streak so you can see momentum at a glance.
      </p>
    );
  }
  const tickEvery = Math.max(0, Math.floor(series.length / 12));
  const firstRoll = series[0]?.roll ?? 0;
  const lastRoll = series[series.length - 1]?.roll ?? 0;
  const rollDelta = lastRoll - firstRoll;
  return (
    <div className="w-full">
      <ResponsiveContainer width="100%" height={220}>
        <ComposedChart data={series} margin={{ top: 6, right: 6, left: 2, bottom: 2 }}>
          <CartesianGrid strokeDasharray="3 4" stroke="var(--line2)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: 'var(--t2)' }}
            axisLine={false}
            tickLine={false}
            interval={tickEvery}
            padding={{ left: 0, right: 0 }}
          />
          <YAxis
            domain={[0, 100]}
            width={32}
            tick={{ fontSize: 10, fill: 'var(--t2)' }}
            axisLine={false}
            tickLine={false}
            ticks={[0, 50, 75, 100]}
          />
          <Tooltip content={<ScoreTrendTooltip />} />
          <ReferenceLine y={75} stroke="rgba(255,255,255,0.12)" strokeWidth={1} />
          <Bar dataKey="raw" name="Score" fill="color-mix(in oklab, var(--t2) 45%, transparent)" radius={[4, 4, 0, 0]} barSize={series.length > 20 ? 6 : 12} />
          <Line type="monotone" dataKey="roll" name="Rolling avg" stroke="var(--blue)" strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: 'var(--blue)', strokeWidth: 2, stroke: 'var(--s1)' }} />
        </ComposedChart>
      </ResponsiveContainer>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2.5 text-[12px] text-[color:var(--t2)]">
        <span>
          <span className="text-[color:var(--t2)]">Bars</span> = each call · <span className="text-[color:var(--blue)] font-semibold">Line</span> = rolling average (last 5)
        </span>
        {series.length >= 5 && (
          <span className="tabular-nums">
            Trend: <span className={cn('font-semibold', rollDelta > 0 ? 'text-[color:var(--blue)]' : rollDelta < 0 ? 'text-red-400' : 'text-[color:var(--t2)]')}>
              {rollDelta > 0 ? `+${rollDelta}` : rollDelta} pts on smoothed curve
            </span>
          </span>
        )}
      </div>
    </div>
  );
}

// ─── Persona Compatibility ────────────────────────────────────────────────────

function PersonaMatrix({ personas }: { personas: PersonaCompatibilityItem[] }) {
  const pillClass = (score: number) =>
    score >= 75 ? 'text-emerald-400 border-emerald-400/25 bg-emerald-400/8'
      : score >= 65 ? 'text-[color:var(--blue)] border-[color:var(--line)] bg-[color:var(--s3)]/55'
      : score >= 55 ? 'text-amber-400 border-amber-400/25 bg-amber-400/8'
      : 'text-red-400 border-red-400/25 bg-red-400/8';
  const barColor = (score: number) =>
    score >= 75 ? '#4ade80' : score >= 65 ? 'var(--blue)' : score >= 55 ? '#fbbf24' : '#f87171';
  return (
    <div className="space-y-3">
      {personas.map((p) => (
        <div key={p.disc ?? p.name} className="flex items-center gap-3">
          <span className="min-w-0 shrink-0 text-[12px] leading-snug text-[color:var(--t2)] sm:w-[172px]">{p.name}</span>
          <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-[color:var(--s3)]">
            <div className="absolute left-0 top-0 h-full rounded-full transition-all" style={{ width: `${p.score}%`, background: barColor(p.score), opacity: 0.85 }} />
          </div>
          <span className="w-8 shrink-0 text-right text-[12px] font-bold text-[color:var(--t1)]">{p.score}</span>
          <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold', pillClass(p.score))}>
            {p.label}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Friction Cloud ───────────────────────────────────────────────────────────

function FrictionCloud({ objections, variant = 'default' }: { objections: FrictionObjectionItem[]; variant?: 'default' | 'neutral' }) {
  const pillClass =
    variant === 'neutral'
      ? {
          hot: 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]',
          warm: 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]',
          cold: 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)]',
        }
      : {
          hot: 'border-red-400/50 bg-red-400/10 text-red-400 shadow-[0_0_8px_rgba(248,113,113,0.2)]',
          warm: 'border-amber-400/35 bg-amber-400/8 text-amber-400',
          cold: 'border-[color:var(--line)] bg-transparent text-[color:var(--t2)]',
        };
  return (
    <div className="space-y-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
        Common objections
      </p>
      <div className="flex flex-wrap gap-2">
        {objections.map((o) => (
          <span
            key={o.text}
            className={cn(
              'rounded-md border px-3 py-1.5 text-[12px] font-medium',
              pillClass[o.severity],
            )}
          >
            {o.text}
          </span>
        ))}
      </div>
      <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
        Phrases that appeared more often when scores were lower — useful cues for your next practice focus.
      </p>
    </div>
  );
}

// ─── Golden Patterns ─────────────────────────────────────────────────────────

function GoldenPatterns({
  patterns,
  variant = 'default',
}: {
  patterns: GoldenPatternItem[];
  variant?: 'default' | 'neutral';
}) {
  if (variant === 'neutral') {
    return (
      <div className="space-y-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
          Recurring patterns
        </p>
        <ul className="space-y-2">
          {patterns.map((p) => (
            <li
              key={p.title}
              className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-4 py-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-[13px] font-semibold leading-snug text-[color:var(--t1)]">{p.title}</p>
                {p.badge ? (
                  <span className="shrink-0 rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--t2)]">
                    {p.badge}
                  </span>
                ) : null}
              </div>
              {p.body ? (
                <p className="mt-2 text-[12px] leading-relaxed text-[color:var(--t2)]">{p.body}</p>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {patterns.map((p) => (
        <div key={p.title} className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/40 px-4 py-3.5">
          <p className="text-[13px] font-semibold text-amber-300">✦ {p.title}</p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{p.body}</p>
          <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-400/70">
            ⭐ {p.badge}
          </span>
        </div>
      ))}
    </div>
  );
}

type InsightAiWeakTheme = { label: string; severity: 'hot' | 'warm' | 'cold'; why: string };
type InsightAiStrengthTheme = { title: string; body: string; badge: string };

function AiWeakThemesList({ themes }: { themes: InsightAiWeakTheme[] }) {
  const sevLabel: Record<InsightAiWeakTheme['severity'], string> = {
    hot: 'Priority',
    warm: 'Focus',
    cold: 'Monitor',
  };
  const sevBadgeClass: Record<InsightAiWeakTheme['severity'], string> = {
    hot: 'text-amber-300/90',
    warm: 'text-[color:var(--t2)]',
    cold: 'text-[color:var(--t3)]',
  };
  return (
    <ul className="space-y-2">
      {themes.map((t, i) => (
        <li
          key={`${i}-${t.label.slice(0, 48)}`}
          className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-4 py-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-[13px] font-semibold leading-snug text-[color:var(--t1)]">{t.label}</p>
            <span
              className={cn(
                'shrink-0 rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-medium',
                sevBadgeClass[t.severity] ?? sevBadgeClass.warm,
              )}
            >
              {sevLabel[t.severity] ?? sevLabel.warm}
            </span>
          </div>
          {t.why ? (
            <p className="mt-2 text-[12px] leading-relaxed text-[color:var(--t2)]">{t.why}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function AiStrengthThemesList({ themes }: { themes: InsightAiStrengthTheme[] }) {
  return (
    <ul className="space-y-2">
      {themes.map((t, i) => (
        <li
          key={`${i}-${t.title.slice(0, 48)}`}
          className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-4 py-3.5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-[13px] font-semibold leading-snug text-[color:var(--t1)]">{t.title}</p>
            {t.badge ? (
              <span className="shrink-0 rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-medium text-emerald-300/90">
                {t.badge}
              </span>
            ) : null}
          </div>
          {t.body ? (
            <p className="mt-2 text-[12px] leading-relaxed text-[color:var(--t2)]">{t.body}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function normalizeSeverity(v: unknown): 'hot' | 'warm' | 'cold' {
  const s = String(v ?? '').toLowerCase();
  if (s === 'hot' || s === 'warm' || s === 'cold') return s;
  return 'warm';
}

function normalizeInsightAiPayload(raw: InsightAiResponse): InsightAiResponse {
  const weak = raw.weak_themes;
  const strong = raw.strength_themes;
  const bullets = raw.bullets;
  return {
    ...raw,
    weak_themes: Array.isArray(weak)
      ? weak
          .map((w) => ({
            label: String((w as { label?: unknown }).label ?? '').trim(),
            severity: normalizeSeverity((w as { severity?: unknown }).severity),
            why: String((w as { why?: unknown }).why ?? '').trim(),
          }))
          .filter((w) => w.label)
      : [],
    strength_themes: Array.isArray(strong)
      ? strong
          .map((s) => ({
            title: String((s as { title?: unknown }).title ?? '').trim(),
            body: String((s as { body?: unknown }).body ?? '').trim(),
            badge: String((s as { badge?: unknown }).badge ?? '').trim() || 'Strength',
          }))
          .filter((s) => s.title)
      : [],
    bullets: Array.isArray(bullets) ? bullets.map((b) => String(b).trim()).filter(Boolean) : [],
  };
}

type InsightModalKey = 'styleFit' | 'weakSpots' | 'strengths';

// ─── Insight modal loading (don’t show stale aggregates until coach response) ─

function InsightCoachPanelLoading({ kind }: { kind: InsightModalKey }) {
  const copy =
    kind === 'weakSpots'
      ? {
          title: 'Reviewing your practice…',
          body: 'We’re connecting the dots between your scores and the objections that keep showing up, so you get a clear picture of what to work on.',
        }
      : kind === 'strengths'
        ? {
            title: 'Gathering your wins…',
            body: 'We’re reading your saved debriefs for the strengths you repeat — the things you already bring to the table on calls.',
          }
        : {
            title: 'Quick read…',
            body: 'Pulling your strongest and weakest buyer styles.',
          };
  const polishedModal = kind === 'weakSpots' || kind === 'strengths';
  const loadingBoxClass = polishedModal
    ? 'rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-5'
    : 'rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)]/35 p-5';

  return (
    <div className={loadingBoxClass}>
      <div className="flex items-start gap-3">
        <Loader2
          className={cn(
            'mt-0.5 size-5 shrink-0 animate-spin',
            polishedModal ? 'text-[color:var(--t2)]' : 'text-[color:var(--blue)]',
          )}
          aria-hidden
        />
        <div className="min-w-0">
          <p className="text-[14px] font-semibold leading-snug text-[color:var(--t1)]">{copy.title}</p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{copy.body}</p>
          <p className="mt-2 text-[11px] text-[color:var(--t2)]/85">Usually just a few seconds.</p>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <Skeleton className="h-3 w-[72%] rounded bg-[color:var(--t2)]/10" />
        <Skeleton className="h-3 w-full rounded bg-[color:var(--t2)]/10" />
        <Skeleton className="h-3 w-[88%] rounded bg-[color:var(--t2)]/10" />
      </div>
    </div>
  );
}

function StyleFitCoachSnippet({ insight }: { insight: InsightAiResponse }) {
  const actions = (insight.bullets ?? []).slice(0, 2);
  if (!insight.headline && !insight.summary && actions.length === 0) return null;

  return (
    <div className="rounded-xl border border-[color:var(--blue)]/20 bg-[color:var(--blue)]/5 px-4 py-3.5">
      {insight.headline ? (
        <p className="text-[15px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
          {insight.headline}
        </p>
      ) : null}
      {insight.summary ? (
        <p className="mt-1.5 text-[13px] leading-snug text-[color:var(--t2)]">{insight.summary}</p>
      ) : null}
      {actions.length > 0 ? (
        <div className="mt-3 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
            How to improve
          </p>
          <ul className="space-y-1.5">
            {actions.map((action, i) => (
              <li key={`${i}-${action.slice(0, 24)}`} className="flex items-start gap-2 text-[13px] leading-snug text-[color:var(--t1)]">
                <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyInsight({ message }: { message: string }) {
  return <p className="py-8 text-center text-[12px] text-[color:var(--t2)]">{message}</p>;
}

type InsightAiResponse = {
  headline: string;
  summary: string;
  bullets: string[];
  weak_themes?: InsightAiWeakTheme[];
  strength_themes?: InsightAiStrengthTheme[];
  used_llm: boolean;
  error: string | null;
  cached?: boolean;
};

function insightModalToApiKind(m: InsightModalKey): 'style_fit' | 'weak_spots' | 'strengths' {
  if (m === 'styleFit') return 'style_fit';
  if (m === 'weakSpots') return 'weak_spots';
  return 'strengths';
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HatchLearnAnalyticsPage() {
  const { user, initialized } = useAuthStore();
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(ALL_TIME_ANALYTICS_RANGE);
  const [insightModal, setInsightModal] = useState<InsightModalKey | null>(null);

  const { data: g } = useQuery({
    queryKey: ['gamification-me', user?.id],
    queryFn: async ({ signal }) => {
      const r = await authFetch<GamificationSummary>('/api/gamification/me', { signal });
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
    retry: 1,
  });

  const { data: allSessions = [], isError: sessionsFailed } = useQuery({
    queryKey: ['analytics-training-sessions', user?.id],
    queryFn: async ({ signal }) => {
      const res = await authFetch<unknown>('/api/training/sessions?limit=200', {
        timeoutMs: 60_000,
      });
      if (signal.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      if (res.error || res.data == null) {
        const msg = String(res.error || '');
        if (/abort|cancel/i.test(msg)) {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          throw err;
        }
        throw new Error(res.error || 'Failed to load sessions');
      }
      return normalizeSessionsPayload(res.data);
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
    retry: 2,
  });

  const { data: skillRadarData, isLoading: skillRadarPending } = useQuery({
    queryKey: repAnalyticsQueryKey('skill-radar', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>(repAnalyticsUrl('/api/analytics/skill-radar', dateRange));
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: personaData } = useQuery({
    queryKey: repAnalyticsQueryKey('persona-compat', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ personas: PersonaCompatibilityItem[] }>(
        repAnalyticsUrl('/api/analytics/persona-compatibility', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: frictionData } = useQuery({
    queryKey: repAnalyticsQueryKey('friction-objections', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ objections: FrictionObjectionItem[] }>(
        repAnalyticsUrl('/api/analytics/friction-objections', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: goldenData } = useQuery({
    queryKey: repAnalyticsQueryKey('golden-patterns', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ patterns: GoldenPatternItem[] }>(
        repAnalyticsUrl('/api/analytics/golden-patterns', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const insightApiKind = insightModal ? insightModalToApiKind(insightModal) : null;
  const {
    data: insightAi,
    isLoading: insightAiPending,
    isError: insightAiError,
  } = useQuery({
    queryKey: ['analytics-insight-ai', user?.id, insightApiKind],
    queryFn: async ({ signal }) => {
      if (!insightApiKind) return null;
      const r = await authFetch<InsightAiResponse>('/api/analytics/insight-ai', {
        method: 'POST',
        body: JSON.stringify({ kind: insightApiKind }),
        timeoutMs: 90_000,
      });
      if (signal.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      if (r.error || !r.data) {
        const msg = String(r.error || '');
        if (/abort|cancel/i.test(msg)) {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          throw err;
        }
        throw new Error(r.error || 'Could not load AI readout');
      }
      return normalizeInsightAiPayload(r.data);
    },
    enabled: Boolean(user?.id && initialized && insightModal),
    staleTime: 20 * 60_000,
    retry: 1,
  });

  const { data: trainingTimeData } = useQuery({
    queryKey: repAnalyticsQueryKey('training-time', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ total_minutes: number }>(
        repAnalyticsUrl('/api/analytics/total-training-time', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const rangeBounds = useMemo(() => analyticsRangeBounds(dateRange), [dateRange]);
  const priorBounds = useMemo(() => analyticsPriorRangeBounds(dateRange), [dateRange]);
  const comparisonLead = analyticsRangeComparisonLead(dateRange);

  const periodSessions = useMemo(
    () => sessionsInRange(allSessions, rangeBounds.startMs, rangeBounds.endMs),
    [allSessions, rangeBounds],
  );
  const completedPeriodSessions = useMemo(
    () => periodSessions.filter(isCompletedSimulation),
    [periodSessions],
  );
  const priorPeriodSessions = useMemo(
    () => sessionsInRange(allSessions, priorBounds.startMs, priorBounds.endMs),
    [allSessions, priorBounds],
  );
  const completedPriorPeriodSessions = useMemo(
    () => priorPeriodSessions.filter(isCompletedSimulation),
    [priorPeriodSessions],
  );
  const practiceVolume = useMemo(
    () => buildPracticeVolume(allSessions, dateRange),
    [allSessions, dateRange],
  );
  const scoreTrend = useMemo(
    () => buildScoreTrendSeries(allSessions, dateRange),
    [allSessions, dateRange],
  );
  const periodScoreDelta = useMemo(
    () => buildPeriodScoreDelta(allSessions, dateRange),
    [allSessions, dateRange],
  );

  const periodAvgScore = useMemo(() => {
    const scored = periodSessions.map(sessionScore).filter((s): s is number => s !== null);
    if (!scored.length) return null;
    return Math.round(scored.reduce((a, b) => a + b, 0) / scored.length);
  }, [periodSessions]);

  const periodMinutes = trainingTimeData?.total_minutes ?? computeTotalMinutes(periodSessions);
  const priorMinutes = computeTotalMinutes(priorPeriodSessions);
  const totalHours = periodMinutes > 0
    ? periodMinutes >= 60 ? `${Math.floor(periodMinutes / 60)}h ${periodMinutes % 60}m` : `${periodMinutes}m`
    : '0';

  const rangeLabel = analyticsRangeLabel(dateRange);

  const hasSkillData = (skillRadarData?.current?.calls_analyzed ?? 0) > 0;

  const KPI_TILE = cn(
    'isolate flex min-h-[132px] min-w-0 flex-col overflow-hidden',
    'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
    'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
    'transition-[transform,border-color,box-shadow] duration-200',
    'motion-safe:hover:-translate-y-px',
    'hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
  );

  const isAllTime = dateRange.mode === 'all';
  const scoreDeltaRounded = Math.round(periodScoreDelta.delta);
  const sessionD = completedPeriodSessions.length - completedPriorPeriodSessions.length;
  const sessionChange = isAllTime
    ? 'All saved practice'
    : sessionD === 0
      ? 'Same pace'
      : sessionD > 0
        ? `+${sessionD} vs ${comparisonLead}`
        : `${sessionD} vs ${comparisonLead}`;
  const sessionDeltaClass =
    isAllTime || sessionD === 0 ? 'text-[color:var(--t2)]' : sessionD > 0 ? 'text-[color:var(--g)]' : 'text-red-400';

  const minD = periodMinutes - priorMinutes;
  const minutesChange = isAllTime
    ? 'Lifetime practice time'
    : minD === 0
      ? 'Same as prior period'
      : minD > 0
        ? `+${minD}m vs ${comparisonLead}`
        : `${minD}m vs ${comparisonLead}`;
  const minutesDeltaClass =
    isAllTime || minD === 0 ? 'text-[color:var(--t2)]' : minD > 0 ? 'text-[color:var(--g)]' : 'text-red-400';

  const scoreChange = isAllTime
    ? 'Lifetime average'
    : scoreDeltaRounded === 0
      ? 'Flat vs prior period'
      : scoreDeltaRounded > 0
        ? `+${scoreDeltaRounded} vs ${comparisonLead}`
        : `${scoreDeltaRounded} vs ${comparisonLead}`;
  const scoreDeltaClass =
    isAllTime || scoreDeltaRounded === 0
      ? 'text-[color:var(--t2)]'
      : scoreDeltaRounded > 0
        ? 'text-[color:var(--g)]'
        : 'text-red-400';

  const isNewToAnalytics = !allSessions.some(isCompletedSimulation);

  return (
    <HatchLearnDashboardShell>
          <div className="sn-dashboard-readable w-full space-y-8">

            <RepPageHeader
              roleLabel="Analytics"
              pageTitle="Performance Report"
              subtitle="Your full rep dossier: superpowers, voice, modules, streaks, and live coaching from real session data."
              belowSubtitle={
                <>
                  <Link href={REP_HOME_PROGRAMS_PATH} className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)]',
                    'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                  )}>
                    <GraduationCap className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                    Course
                    <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
                  </Link>
                  <Link href="/hatch/learn/leaderboard" className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]">
                    Leaderboard
                  </Link>
                  <Link href="/hatch/learn/history" className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]">
                    History
                  </Link>
                </>
              }
              actions={<RepPerformanceDateRangeControl value={dateRange} onChange={setDateRange} />}
            />

            {sessionsFailed ? (
              <div className={HATCH_ERROR_ALERT_BANNER_CLASS} role="alert">
                Could not load practice sessions, so simulation counts may be incomplete. Refresh and try again.
              </div>
            ) : null}

            {/* ── KPI tiles (same shell as Learning Analytics / B2B program view) ─ */}
            <section aria-label="Summary metrics">
              <p className="mb-3 text-[12px] text-[color:var(--t2)]">
                {dateRange.mode === 'all'
                  ? 'Showing all saved practice'
                  : `Showing ${analyticsRangeMetricsCaption(dateRange).toLowerCase()} · compared to ${comparisonLead}`}
              </p>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
                {[
                  {
                    name: 'Simulations completed',
                    value: String(completedPeriodSessions.length),
                    change: sessionChange,
                    deltaClass: sessionDeltaClass,
                    Icon: Activity,
                    iconShell: REP_KPI_ICON_SHELL.sky,
                  },
                  {
                    name: 'Avg call score',
                    value: periodAvgScore != null ? String(periodAvgScore) : (g?.average_score != null ? String(Math.round(g.average_score)) : '0'),
                    change: scoreChange,
                    deltaClass: scoreDeltaClass,
                    Icon: Award,
                    iconShell: REP_KPI_ICON_SHELL.violet,
                  },
                  {
                    name: 'Total training time',
                    value: totalHours,
                    change: minutesChange,
                    deltaClass: minutesDeltaClass,
                    Icon: TrendingUp,
                    iconShell: REP_KPI_ICON_SHELL.neutral,
                  },
                  {
                    name: 'Team rank',
                    value: g?.rank != null ? `#${g.rank}` : '0',
                    change: g?.rank != null ? 'Live on leaderboard' : 'Run scored practice',
                    deltaClass: 'text-[color:var(--t2)]',
                    Icon: Trophy,
                    iconShell: REP_KPI_ICON_SHELL.orange,
                  },
                ].map((item) => {
                  const Icon = item.Icon;
                  return (
                    <article key={item.name} className={KPI_TILE}>
                      <div className="flex flex-1 flex-col justify-between gap-3 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <dt className="min-w-0 flex-1 text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">
                            {item.name}
                          </dt>
                          <div
                            className={cn(
                              'flex size-9 shrink-0 items-center justify-center rounded-xl',
                              item.iconShell,
                            )}
                            aria-hidden
                          >
                            <Icon className="size-[18px]" strokeWidth={2} />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-[1.05] tracking-[-0.045em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
                            {item.value}
                          </dd>
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold tabular-nums ring-1 ring-inset ring-[color:var(--line2)]',
                              item.deltaClass,
                            )}
                          >
                            {item.change}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </dl>
            </section>

            {isNewToAnalytics && (
              <section
                aria-label="Getting started"
                className="rounded-[12px] border border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-5 py-5 sm:px-6"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">Getting started</p>
                <h2 className="mt-1 text-[16px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
                  Your performance report fills in as you practice
                </h2>
                <p className="mt-2 max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
                  You do not have scored simulations yet, so charts and averages stay quiet. That is normal on day one — run a short practice or finish a module quiz, then come back to see trends and coaching tailored to you.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href="/training"
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)]',
                      'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                    )}
                  >
                    <Play className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                    Practice hub
                    <ChevronRight className="size-3.5 text-[color:var(--t2)]" aria-hidden />
                  </Link>
                  <Link
                    href={REP_HOME_PROGRAMS_PATH}
                    className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]"
                  >
                    Training course
                  </Link>
                </div>
              </section>
            )}

            {/* ── Skill snapshot ─────────────────────────────────────────────── */}
            <section
              aria-label="Skill profile"
              className="rounded-[12px] border-0 bg-[color:var(--s3)] px-5 pb-7 pt-6 shadow-none ring-0 sm:px-7"
            >
              <div className="mb-5">
                <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Your skill snapshot</h2>
                <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)]">
                  Eight skills that shape how your calls go. Tap a bar on the left to see coaching on the right.
                </p>
              </div>
              {skillRadarPending ? (
                <RepSkillSuperpowersPanel data={null} loading />
              ) : hasSkillData && skillRadarData?.current ? (
                <RepSkillSuperpowersPanel data={skillRadarData} loading={false} />
              ) : (
                <EmptyInsight message="Complete a scored practice call and your skill snapshot will appear here." />
              )}
            </section>

            {/* ── Coaching insights (compact bar → opens detail modals) ───────── */}
            <section
              aria-label="Coaching insights"
              className={cn(
                SURFACE,
                'flex flex-col gap-3 rounded-xl px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-2.5',
              )}
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
                <Activity
                  className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)] sm:mt-0"
                  aria-hidden
                />
                <p className="text-[12px] leading-snug text-[color:var(--t2)]">
                  Deep dives on buyer style, weak spots, and wins. Tap a topic. Real data, real fixes.
                </p>
              </div>
              <nav
                className="flex shrink-0 flex-wrap items-stretch gap-1 rounded-lg bg-[color:var(--s3)]/50 p-1 sm:flex-nowrap sm:gap-0 sm:rounded-md sm:bg-transparent sm:p-0"
                aria-label="Coaching insight sections"
              >
                <button
                  type="button"
                  onClick={() => setInsightModal('styleFit')}
                  className={cn(
                    'inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors sm:min-h-0 sm:flex-none sm:justify-start sm:border-0 sm:py-2 sm:pl-3 sm:pr-4',
                    insightModal === 'styleFit'
                      ? 'bg-[color:var(--s2)] text-[color:var(--blue)] shadow-sm sm:bg-transparent sm:shadow-none'
                      : 'text-[color:var(--t1)] hover:bg-[color:var(--s2)]/80 hover:text-[color:var(--blue)] sm:hover:bg-transparent',
                  )}
                >
                  <Users className="size-[17px] shrink-0 opacity-90" aria-hidden />
                  <span className="whitespace-nowrap">Style fit (DISC)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInsightModal('weakSpots')}
                  className={cn(
                    'inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors sm:min-h-0 sm:flex-none sm:justify-start sm:border-l sm:border-[color:var(--line)] sm:py-2 sm:pl-4 sm:pr-4',
                    insightModal === 'weakSpots'
                      ? 'bg-[color:var(--s2)] text-[color:var(--t1)] shadow-sm sm:bg-transparent sm:shadow-none'
                      : 'text-[color:var(--t1)] hover:bg-[color:var(--s2)]/80 sm:hover:bg-transparent',
                  )}
                >
                  <AlertTriangle className="size-[17px] shrink-0 text-red-400/90" aria-hidden />
                  <span className="whitespace-nowrap">Weak spots</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInsightModal('strengths')}
                  className={cn(
                    'inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors sm:min-h-0 sm:flex-none sm:justify-start sm:border-l sm:border-[color:var(--line)] sm:py-2 sm:pl-4 sm:pr-4',
                    insightModal === 'strengths'
                      ? 'bg-[color:var(--s2)] text-[color:var(--t1)] shadow-sm sm:bg-transparent sm:shadow-none'
                      : 'text-[color:var(--t1)] hover:bg-[color:var(--s2)]/80 sm:hover:bg-transparent',
                  )}
                >
                  <span className="whitespace-nowrap">Strengths</span>
                </button>
              </nav>
            </section>

            <Dialog open={insightModal != null} onOpenChange={(open) => { if (!open) setInsightModal(null); }}>
              <DialogContent
                overlayClassName="bg-black/60 backdrop-blur-md"
                className={cn(
                  'max-h-[min(88vh,720px)] max-w-[min(calc(100%-2rem),640px)] gap-0 overflow-y-auto p-0 sm:max-w-[720px]',
                  'border bg-[color:var(--s1)] text-[color:var(--t1)] shadow-xl',
                  insightModal === 'weakSpots' || insightModal === 'strengths'
                    ? 'rounded-2xl border-[color:var(--line2)]'
                    : 'rounded-xl border-[color:var(--line)] shadow-lg',
                  'ring-0 ring-offset-0 outline-none focus:ring-0',
                )}
              >
                <DialogHeader
                  className={cn(
                    'border-b px-5 sm:px-6',
                    insightModal === 'weakSpots' || insightModal === 'strengths'
                      ? 'border-[color:var(--line2)] py-5'
                      : 'border-[color:var(--line)] py-4',
                  )}
                >
                  {insightModal === 'weakSpots' ? (
                    <div className="flex items-start gap-3.5 pr-8">
                      <div
                        className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]"
                        aria-hidden
                      >
                        <AlertTriangle className="size-5 text-amber-500/90" strokeWidth={2} />
                      </div>
                      <div className="min-w-0 space-y-1.5">
                        <DialogTitle className="text-left text-[18px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                          Growth areas
                        </DialogTitle>
                        <DialogDescription className="text-left text-[13px] leading-relaxed text-[color:var(--t2)]">
                          Where your practice scores tend to slip, and which objections often show up alongside them —
                          so you know what to work on next.
                        </DialogDescription>
                      </div>
                    </div>
                  ) : insightModal === 'strengths' ? (
                    <div className="min-w-0 space-y-1.5 pr-8">
                      <DialogTitle className="text-left text-[18px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                        Your strengths
                      </DialogTitle>
                      <DialogDescription className="text-left text-[13px] leading-relaxed text-[color:var(--t2)]">
                        What your debriefs say you do well, again and again — patterns you can lean on with confidence on
                        your next calls.
                      </DialogDescription>
                    </div>
                  ) : (
                    <>
                      <DialogTitle className="text-left text-[17px] font-semibold tracking-tight text-[color:var(--t1)]">
                        How you show up by buyer style
                      </DialogTitle>
                      <DialogDescription className="text-left text-[13px] leading-snug text-[color:var(--t2)]">
                        Your DISC averages — plus a quick tip on where to add reps.
                      </DialogDescription>
                    </>
                  )}
                </DialogHeader>
                <div className="px-5 py-5 sm:px-6">
                  <div className="mb-5">
                    {insightAiPending && insightModal ? (
                      <InsightCoachPanelLoading kind={insightModal} />
                    ) : null}
                    {insightAiError && !insightAiPending ? (
                      <p className={cn(HATCH_ERROR_ALERT_BANNER_CLASS, 'text-[12px]')}>
                        We couldn’t finish your personalized coaching just now. Try closing this panel and opening it again in a moment.
                      </p>
                    ) : null}
                    {insightAi && !insightAiPending &&
                      (() => {
                        if (insightModal === 'styleFit') {
                          const hasStyleReadout =
                            Boolean(insightAi.headline) ||
                            Boolean(insightAi.summary) ||
                            (insightAi.bullets?.length ?? 0) > 0;
                          if (!hasStyleReadout) return null;
                          return (
                            <div className="mb-4">
                              <StyleFitCoachSnippet insight={insightAi} />
                            </div>
                          );
                        }

                        const nWeak = insightAi.weak_themes?.length ?? 0;
                        const nStrong = insightAi.strength_themes?.length ?? 0;
                        const showSummary = Boolean(insightAi.summary);
                        const hasReadout =
                          Boolean(insightAi.headline) ||
                          showSummary ||
                          (insightAi.bullets?.length ?? 0) > 0 ||
                          nWeak > 0 ||
                          nStrong > 0 ||
                          Boolean(insightAi.error);
                        if (!hasReadout) return null;
                        const coachEyebrow =
                          insightModal === 'weakSpots'
                            ? 'Your growth areas'
                            : 'What you’re great at';
                        return (
                        <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
                            {coachEyebrow}
                          </p>
                          {insightAi.headline ? (
                            <h3 className="mt-2 text-[15px] font-semibold leading-snug text-[color:var(--t1)]">
                              {insightAi.headline}
                            </h3>
                          ) : null}
                          {showSummary ? (
                            <p className="mt-2 text-[13px] leading-relaxed text-[color:var(--t2)]">{insightAi.summary}</p>
                          ) : null}
                          {insightAi.bullets && insightAi.bullets.length > 0 ? (
                            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[12px] leading-snug text-[color:var(--t2)]">
                              {insightAi.bullets.map((b, i) => (
                                <li key={`${i}-${b.slice(0, 40)}`}>{b}</li>
                              ))}
                            </ul>
                          ) : null}
                          {insightModal === 'weakSpots' && nWeak > 0 ? (
                            <div className="mt-4 border-t border-[color:var(--line2)] pt-4">
                              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                                Themes to focus on
                              </p>
                              <div className="mt-3">
                                <AiWeakThemesList themes={insightAi.weak_themes ?? []} />
                              </div>
                            </div>
                          ) : null}
                          {insightModal === 'strengths' && nStrong > 0 ? (
                            <div className="mt-4 border-t border-[color:var(--line2)] pt-4">
                              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                                Standout patterns
                              </p>
                              <div className="mt-3">
                                <AiStrengthThemesList themes={insightAi.strength_themes ?? []} />
                              </div>
                            </div>
                          ) : null}
                          {insightAi.error === 'openai_not_configured' ? (
                            <p className="mt-3 text-[12px] leading-snug text-amber-200/95">
                              Personalized coaching isn’t available in this workspace yet. You can still use the details below from your saved practice.
                            </p>
                          ) : null}
                          {insightAi.error === 'llm_failed' ? (
                            <p className="mt-2 text-[12px] leading-relaxed text-[color:var(--t2)]">
                              We couldn’t tailor this view just now. The practice details below are still yours to use — try opening this again in a little bit.
                            </p>
                          ) : null}
                        </div>
                        );
                      })()}
                  </div>

                  {insightModal === 'styleFit' && (
                    <>
                      {personaData?.personas?.length ? (
                        <>
                          <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                            Your scores by style
                          </p>
                          <PersonaMatrix personas={personaData.personas} />
                          {personaData.personas.length === 1 && (
                            <p className="mt-3 text-[12px] leading-snug text-[color:var(--t2)]">
                              Practice with more DISC profiles to compare styles.
                            </p>
                          )}
                        </>
                      ) : (
                        <EmptyInsight message="Complete scored practice with buyer personas (D, I, S, or C) to see your style breakdown." />
                      )}
                    </>
                  )}
                  {insightModal === 'weakSpots' && (
                    <div className="space-y-5">
                      {frictionData?.objections?.length ? (
                        !(insightAi?.used_llm && (insightAi.weak_themes?.length ?? 0) > 0) ? (
                          <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4">
                            <FrictionCloud objections={frictionData.objections} variant="neutral" />
                          </div>
                        ) : null
                      ) : (
                        <EmptyInsight message="Once you’ve logged a few more scored practice calls, we’ll be able to point to the objections and moments that most often line up with lower scores for you." />
                      )}
                    </div>
                  )}
                  {insightModal === 'strengths' && (
                    <div className="space-y-5">
                      {goldenData?.patterns?.length ? (
                        !(insightAi?.used_llm && (insightAi.strength_themes?.length ?? 0) > 0) ? (
                          <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4">
                            <GoldenPatterns patterns={goldenData.patterns} variant="neutral" />
                          </div>
                        ) : null
                      ) : (
                        <EmptyInsight message="Keep practicing with scoring turned on — as the same strengths show up in your debriefs, they’ll appear here so you can build on what already works for you." />
                      )}
                    </div>
                  )}
                  <p
                    className={cn(
                      'mt-6 border-t pt-4 text-[11px] leading-relaxed text-[color:var(--t2)]',
                      insightModal === 'weakSpots' || insightModal === 'strengths'
                        ? 'border-[color:var(--line2)]'
                        : 'border-[color:var(--line)]',
                    )}
                  >
                    {insightModal === 'styleFit'
                      ? 'Updates after more persona-tagged practice.'
                      : insightModal === 'weakSpots'
                        ? 'Based on your saved scored sessions. Open again after more practice to refresh these themes.'
                        : insightModal === 'strengths'
                          ? 'Based on your saved scored sessions. Open again after more practice to refresh these strengths.'
                          : 'Everything here is based on your own saved scored sessions. Open this card again after more practice to see how your themes shift.'}
                  </p>
                </div>
              </DialogContent>
            </Dialog>

            <RepDeepAnalytics userId={user?.id} enabled={Boolean(user?.id && initialized)} dateRange={dateRange} />

            {/* ── Practice cadence + score signal (single story) ──────────── */}
            <section aria-label="Practice cadence and score trend">
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <div className={cn(SURFACE, 'flex flex-col overflow-hidden px-5 pb-4 pt-6 sm:px-6')}>
                  <div className="mb-4 flex shrink-0 items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)]/12 text-[color:var(--blue)]">
                      <CalendarDays className="size-[18px]" aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Practice rhythm</h2>
                      <p className="mt-1 text-[12px] text-[color:var(--t2)]">How often you ran simulations — consistency matters as much as peak scores.</p>
                    </div>
                  </div>
                  <div className="relative min-h-0 flex-1 -mx-5 sm:-mx-6">
                    <PracticeVolumeChart data={practiceVolume} timeframeLabel={rangeLabel} />
                  </div>
                </div>

                <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                  <div className="mb-4 flex items-start gap-3">
                    <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', REP_KPI_ICON_SHELL.sky)}>
                      <BarChart3 className="size-[18px]" aria-hidden />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Score signal</h2>
                      <p className="mt-1 text-[12px] text-[color:var(--t2)]">Each bar is one call; the line smooths the last five so you see real improvement, not noise.</p>
                    </div>
                  </div>
                  <ScoreTrendChart series={scoreTrend} />
                </div>
              </div>
            </section>

          </div>{/* end sn-dashboard-readable */}
        </HatchLearnDashboardShell>
  );
}