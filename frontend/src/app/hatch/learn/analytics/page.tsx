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
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Zap,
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
import { SkillRadar, type SkillRadarData } from '@/components/analytics/SkillRadar';
import { authFetch } from '@/lib/api/authFetch';
import { normalizeSessionsPayload } from '@/features/training/fetchTrainingSessionsList';
import { useAuthStore } from '@/store/authStore';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

// ─── Constants ────────────────────────────────────────────────────────────────

const TIMEFRAMES = [
  { id: '7d' as const, label: 'Last 7 days' },
  { id: '30d' as const, label: 'Last 30 days' },
  { id: '90d' as const, label: 'Last 90 days' },
];
type TimeframeId = (typeof TIMEFRAMES)[number]['id'];
const DAY_MS = 86_400_000;
const SURFACE = ENTERPRISE_SURFACE_PANEL;

// ─── Types ────────────────────────────────────────────────────────────────────

type PersonaCompatibilityItem = { name: string; score: number; label: string; disc?: string };
type FrictionObjectionItem = { text: string; severity: 'hot' | 'warm' | 'cold'; frequency: number };
type GoldenPatternItem = { title: string; body: string; badge: string };

type PracticeVolPoint = { label: string; count: number; startMs: number };
type ScoreTrendPoint = { idx: number; label: string; raw: number; roll: number; tipDate: string };
type WeeklyNarrative = {
  headline: string;
  summary: string;
  one_thing_to_do: string;
  encouragement: string;
};
type WeeklyIntelligence = {
  total_sessions: number;
  score_delta: number;
  overall_score_this_week: number;
  narrative: WeeklyNarrative | null;
  narrative_pending: boolean;
};

// ─── Data helpers ─────────────────────────────────────────────────────────────

function sessionScore(row: Record<string, unknown>): number | null {
  const v = row.overall_score ?? row.score;
  return typeof v === 'number' ? Math.round(v) : null;
}

function sessionTimeMs(row: Record<string, unknown>): number | null {
  const s = String(row.completed_at ?? row.started_at ?? '');
  if (!s) return null;
  const t = new Date(s).getTime();
  return Number.isNaN(t) ? null : t;
}

function startOfLocalDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function timeframeToMs(tf: TimeframeId): number {
  if (tf === '7d') return 7 * DAY_MS;
  if (tf === '30d') return 30 * DAY_MS;
  return 90 * DAY_MS;
}

function sessionsInTimeframe(sessions: Record<string, unknown>[], tf: TimeframeId) {
  const cutoff = Date.now() - timeframeToMs(tf);
  return sessions.filter((r) => {
    const t = sessionTimeMs(r);
    return t != null && t >= cutoff;
  });
}

function periodBounds(tf: TimeframeId) {
  const span = timeframeToMs(tf);
  const now = Date.now();
  return {
    currentStart: now - span,
    currentEnd: now,
    priorStart: now - 2 * span,
    priorEnd: now - span,
  };
}

function sessionsBetween(
  sessions: Record<string, unknown>[],
  startMs: number,
  endMs: number,
): Record<string, unknown>[] {
  return sessions.filter((r) => {
    const t = sessionTimeMs(r);
    return t != null && t >= startMs && t < endMs;
  });
}

function avgScoreForSessions(sessions: Record<string, unknown>[]): number | null {
  const scored = sessions.map(sessionScore).filter((s): s is number => s !== null);
  if (!scored.length) return null;
  return Math.round(scored.reduce((a, b) => a + b, 0) / scored.length);
}

function priorPeriodLabel(tf: TimeframeId): string {
  if (tf === '7d') return 'prior 7 days';
  if (tf === '30d') return 'prior 30 days';
  return 'prior 90 days';
}

function formatMinutesDisplay(minutes: number): string {
  if (minutes <= 0) return '—';
  if (minutes >= 60) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  return `${minutes}m`;
}

type PeriodCoachInsight = {
  headline: string;
  focus: string | null;
  statLine: string | null;
  avgScore: number | null;
  scoreDelta: number | null;
  sessionCount: number;
  hasScoredSessions: boolean;
};

function buildPeriodCoachInsight(
  periodSessions: Record<string, unknown>[],
  priorSessions: Record<string, unknown>[],
  weakestSkill: string | null,
  timeframeLabel: string,
  tf: TimeframeId,
): PeriodCoachInsight {
  const sessionCount = periodSessions.length;
  const avgScore = avgScoreForSessions(periodSessions);
  const priorAvg = avgScoreForSessions(priorSessions);
  const scoreDelta =
    avgScore != null && priorAvg != null ? avgScore - priorAvg : null;
  const hasScoredSessions = avgScore != null;

  if (!hasScoredSessions) {
    return {
      headline:
        sessionCount > 0
          ? 'No scored calls in this period yet'
          : `No practice logged in ${timeframeLabel.toLowerCase()}`,
      focus:
        sessionCount > 0
          ? 'Finish a scored simulation so we can surface your trend and next focus.'
          : 'Run one scored simulation from the practice hub to unlock insights.',
      statLine: sessionCount > 0 ? `${sessionCount} session${sessionCount !== 1 ? 's' : ''} (not scored)` : null,
      avgScore: null,
      scoreDelta: null,
      sessionCount,
      hasScoredSessions: false,
    };
  }

  let headline = 'Holding steady this period';
  if (scoreDelta != null) {
    if (scoreDelta >= 5) headline = 'Scores are climbing';
    else if (scoreDelta <= -5) headline = 'Scores need a reset';
    else if (scoreDelta > 0) headline = 'Slight uptick in scores';
    else if (scoreDelta < 0) headline = 'Scores dipped this period';
  } else if (avgScore >= 75) {
    headline = 'Strong call quality';
  } else if (avgScore < 50) {
    headline = 'Build your fundamentals';
  }

  let focus: string | null = null;
  if (weakestSkill) {
    focus = `Drill ${weakestSkill} in your next practice session.`;
  } else if (scoreDelta != null && scoreDelta < 0) {
    focus = 'Replay your lowest-scoring call and tighten your opening and objection responses.';
  } else if (sessionCount < 3) {
    focus = 'Add one more scored session to sharpen your trend line.';
  } else {
    focus = 'Keep your practice cadence — consistency beats one-off high scores.';
  }

  const statBits = [
    `${sessionCount} session${sessionCount !== 1 ? 's' : ''}`,
    `avg ${avgScore}`,
  ];
  if (scoreDelta != null && scoreDelta !== 0) {
    statBits.push(`${scoreDelta > 0 ? '+' : ''}${scoreDelta} vs ${priorPeriodLabel(tf)}`);
  }

  return {
    headline,
    focus,
    statLine: statBits.join(' · '),
    avgScore,
    scoreDelta,
    sessionCount,
    hasScoredSessions: true,
  };
}

/** Monday 00:00 local for the calendar week containing `ts`. */
function startOfWeekMs(ts: number) {
  const d = new Date(ts);
  const day = (d.getDay() + 6) % 7;
  d.setHours(0, 0, 0, 0);
  return d.getTime() - day * DAY_MS;
}

/**
 * Practice volume: daily buckets for 7d/30d, weekly for 90d.
 */
function buildPracticeVolume(sessions: Record<string, unknown>[], tf: TimeframeId): PracticeVolPoint[] {
  const inRange = sessionsInTimeframe(sessions, tf);
  const now = Date.now();
  const rangeStart = now - timeframeToMs(tf);
  const useWeek = tf === '90d';

  if (useWeek) {
    let w = startOfWeekMs(rangeStart);
    const out: PracticeVolPoint[] = [];
    let guard = 0;
    while (w < now + 1 && guard++ < 24) {
      const end = w + 7 * DAY_MS;
      const count = inRange.filter((r) => {
        const t = sessionTimeMs(r);
        return t != null && t >= w && t < end;
      }).length;
      const d = new Date(w);
      const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      out.push({ label, count, startMs: w });
      w = end;
    }
    return out;
  }

  const nDays = tf === '7d' ? 7 : 30;
  const day0 = startOfLocalDay(now - (nDays - 1) * DAY_MS);
  return Array.from({ length: nDays }, (_, i) => {
    const bs = day0 + i * DAY_MS;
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

/** Chronological scored sessions + 5-session rolling average. */
function buildScoreTrendSeries(sessions: Record<string, unknown>[], tf: TimeframeId): ScoreTrendPoint[] {
  const inRange = sessionsInTimeframe(sessions, tf);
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

function FrictionCloud({ objections }: { objections: FrictionObjectionItem[] }) {
  const pillClass = {
    hot: 'border-red-400/50 bg-red-400/10 text-red-400 shadow-[0_0_8px_rgba(248,113,113,0.2)]',
    warm: 'border-amber-400/35 bg-amber-400/8 text-amber-400',
    cold: 'border-[color:var(--line)] bg-transparent text-[color:var(--t2)]',
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {objections.map((o) => (
          <span key={o.text} className={cn('rounded-full border px-3.5 py-1.5 text-[12px] font-medium', pillClass[o.severity])}>
            {o.text}
          </span>
        ))}
      </div>
      <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-2.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
        Hotter tags mean that phrase showed up more often when your score was lower — use them as cues for what to practice next.
      </div>
    </div>
  );
}

// ─── Golden Patterns ─────────────────────────────────────────────────────────

function GoldenPatterns({ patterns }: { patterns: GoldenPatternItem[] }) {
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
  const sevClass = {
    hot: 'border-red-400/40 bg-red-500/8 text-red-300',
    warm: 'border-amber-400/35 bg-amber-500/8 text-amber-200',
    cold: 'border-[color:var(--line)] bg-[color:var(--s3)]/50 text-[color:var(--t2)]',
  };
  const sevLabel: Record<InsightAiWeakTheme['severity'], string> = {
    hot: 'Hits scores hardest',
    warm: 'Worth extra reps',
    cold: 'Watch over time',
  };
  return (
    <div className="space-y-3">
      {themes.map((t, i) => (
        <div
          key={`${i}-${t.label.slice(0, 48)}`}
          className={cn('rounded-xl border px-4 py-3.5', sevClass[t.severity] ?? sevClass.warm)}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-[13px] font-semibold leading-snug text-[color:var(--t1)]">{t.label}</p>
            <span className="shrink-0 rounded-full border border-[color:var(--line)] bg-black/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
              {sevLabel[t.severity] ?? sevLabel.warm}
            </span>
          </div>
          {t.why ? (
            <p className="mt-2 text-[12px] leading-relaxed text-[color:var(--t2)]">{t.why}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function AiStrengthThemesList({ themes }: { themes: InsightAiStrengthTheme[] }) {
  return (
    <div className="space-y-3">
      {themes.map((t, i) => (
        <div key={`${i}-${t.title.slice(0, 48)}`} className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/40 px-4 py-3.5">
          <p className="text-[13px] font-semibold text-amber-300">✦ {t.title}</p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{t.body}</p>
          <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-400/70">
            ⭐ {t.badge}
          </span>
        </div>
      ))}
    </div>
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
            title: 'Preparing your snapshot…',
            body: 'We’re lining up how you’ve scored across the buyer styles you’ve practiced with lately.',
          };
  return (
    <div className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)]/35 p-5">
      <div className="flex items-start gap-3">
        <Loader2
          className="mt-0.5 size-5 shrink-0 animate-spin text-[color:var(--blue)]"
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
  const [timeframe, setTimeframe] = useState<TimeframeId>('30d');
  const [insightModal, setInsightModal] = useState<InsightModalKey | null>(null);

  const { data: dash, isPending: dashPending } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: allSessions = [] } = useQuery({
    queryKey: ['analytics-training-sessions', user?.id],
    queryFn: async ({ signal }) => {
      const res = await authFetch<unknown>('/api/training/sessions?limit=200', { signal });
      if (res.error || res.data == null) return [];
      return normalizeSessionsPayload(res.data);
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: skillRadarData, isPending: skillRadarPending } = useQuery({
    queryKey: ['skill-radar', user?.id],
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>('/api/analytics/skill-radar');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: personaData } = useQuery({
    queryKey: ['persona-compat', user?.id],
    queryFn: async () => {
      const r = await authFetch<{ personas: PersonaCompatibilityItem[] }>('/api/analytics/persona-compatibility');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: frictionData } = useQuery({
    queryKey: ['friction-objections', user?.id],
    queryFn: async () => {
      const r = await authFetch<{ objections: FrictionObjectionItem[] }>('/api/analytics/friction-objections');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: goldenData } = useQuery({
    queryKey: ['golden-patterns', user?.id],
    queryFn: async () => {
      const r = await authFetch<{ patterns: GoldenPatternItem[] }>('/api/analytics/golden-patterns');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const insightApiKind = insightModal ? insightModalToApiKind(insightModal) : null;
  const {
    data: insightAi,
    isPending: insightAiPending,
    isError: insightAiError,
  } = useQuery({
    queryKey: ['analytics-insight-ai', user?.id, insightApiKind],
    queryFn: async ({ signal }) => {
      if (!insightApiKind) return null;
      const r = await authFetch<InsightAiResponse>('/api/analytics/insight-ai', {
        method: 'POST',
        body: JSON.stringify({ kind: insightApiKind }),
        signal,
        timeoutMs: 120_000,
      });
      if (r.error || !r.data) throw new Error(r.error || 'Could not load AI readout');
      return normalizeInsightAiPayload(r.data);
    },
    enabled: Boolean(user?.id && initialized && insightModal),
    staleTime: 20 * 60_000,
  });

  const { data: weeklyIntel } = useQuery({
    queryKey: ['weekly-intelligence', user?.id],
    queryFn: async () => {
      const r = await authFetch<WeeklyIntelligence>('/api/analytics/weekly-intelligence');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const g = dash?.gamification;

  const periodSessions = useMemo(() => sessionsInTimeframe(allSessions, timeframe), [allSessions, timeframe]);
  const priorPeriodSessions = useMemo(() => {
    const b = periodBounds(timeframe);
    return sessionsBetween(allSessions, b.priorStart, b.priorEnd);
  }, [allSessions, timeframe]);
  const practiceVolume = useMemo(() => buildPracticeVolume(allSessions, timeframe), [allSessions, timeframe]);
  const scoreTrend = useMemo(() => buildScoreTrendSeries(allSessions, timeframe), [allSessions, timeframe]);

  const timeframeLabel = TIMEFRAMES.find((t) => t.id === timeframe)?.label ?? 'This period';
  const priorLabel = priorPeriodLabel(timeframe);

  const periodKpis = useMemo(() => {
    const sessionDelta = periodSessions.length - priorPeriodSessions.length;
    const avgScore = avgScoreForSessions(periodSessions);
    const priorAvg = avgScoreForSessions(priorPeriodSessions);
    const scoreDelta =
      avgScore != null && priorAvg != null ? avgScore - priorAvg : null;
    const minutes = computeTotalMinutes(periodSessions);
    const priorMinutes = computeTotalMinutes(priorPeriodSessions);
    return {
      sessionCount: periodSessions.length,
      sessionDelta,
      avgScore,
      scoreDelta,
      minutes,
      minutesDelta: minutes - priorMinutes,
    };
  }, [periodSessions, priorPeriodSessions]);

  const periodAvgScore = periodKpis.avgScore;
  const periodHours = formatMinutesDisplay(periodKpis.minutes);

  const skillInsights = useMemo(() => {
    const current = skillRadarData?.current;
    if (!current) return null;
    const rows = Object.entries(current)
      .filter(([k, v]) => typeof v === 'number' && !['calls_analyzed', 'computed_at'].includes(k))
      .map(([key, value]) => ({ key, score: Number(value) }))
      .sort((a, b) => b.score - a.score);
    const strengths = rows.slice(0, 3);
    const growth = [...rows].reverse().slice(0, 3).reverse();
    const topTip = skillRadarData?.tips?.[0]?.tip ?? null;
    const fmt = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return {
      strengths: strengths.map((r) => ({ ...r, label: fmt(r.key) })),
      growth: growth.map((r) => ({ ...r, label: fmt(r.key) })),
      topTip,
      weakest: growth[0] ? fmt(growth[0].key) : null,
      weakestScore: growth[0]?.score ?? null,
    };
  }, [skillRadarData]);

  const periodCoach = useMemo(
    () =>
      buildPeriodCoachInsight(
        periodSessions,
        priorPeriodSessions,
        skillInsights?.weakest ?? null,
        timeframeLabel,
        timeframe,
      ),
    [periodSessions, priorPeriodSessions, skillInsights?.weakest, timeframeLabel, timeframe],
  );

  const useWeeklyNarrative =
    timeframe === '7d' && Boolean(weeklyIntel?.narrative) && !weeklyIntel?.narrative_pending;

  const coachHeadline = useWeeklyNarrative
    ? weeklyIntel!.narrative!.headline
    : periodCoach.headline;
  const coachFocus = useWeeklyNarrative
    ? weeklyIntel!.narrative!.one_thing_to_do?.trim() || periodCoach.focus
    : periodCoach.focus;
  const coachStatLine = periodCoach.statLine;
  const coachAvgScore = periodCoach.avgScore;
  const coachScoreDelta = periodCoach.scoreDelta;

  const waiting = Boolean(user?.id && initialized) && dashPending;

  if (waiting) {
    return (
      <ProtectedRoute>
        <AppShell>
          <HatchLearnDashboardShell innerClassName="py-6">
            <RouteMorphLoading label="Loading analytics" variant="embedded" />
          </HatchLearnDashboardShell>
        </AppShell>
      </ProtectedRoute>
    );
  }

  const KPI_TILE = cn(
    'isolate flex min-h-[152px] min-w-0 flex-col overflow-hidden',
    'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
    'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
    'transition-[transform,border-color,box-shadow] duration-200',
    'motion-safe:hover:-translate-y-px',
    'hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
  );

  const sessionD = periodKpis.sessionDelta;
  const sessionChange =
    sessionD === 0
      ? `Same as ${priorLabel}`
      : sessionD > 0
        ? `+${sessionD} vs ${priorLabel}`
        : `${sessionD} vs ${priorLabel}`;
  const sessionDeltaClass =
    sessionD === 0 ? 'text-[color:var(--t2)]' : sessionD > 0 ? 'text-[color:var(--g)]' : 'text-red-400';

  const minD = periodKpis.minutesDelta;
  const minutesChange =
    minD === 0
      ? `Same as ${priorLabel}`
      : minD > 0
        ? `+${minD}m vs ${priorLabel}`
        : `${minD}m vs ${priorLabel}`;
  const minutesDeltaClass =
    minD === 0 ? 'text-[color:var(--t2)]' : minD > 0 ? 'text-[color:var(--g)]' : 'text-red-400';

  const scoreDeltaRounded =
    periodKpis.scoreDelta != null ? Math.round(periodKpis.scoreDelta) : null;
  const scoreChange =
    scoreDeltaRounded == null
      ? 'Not enough scored calls'
      : scoreDeltaRounded === 0
        ? `Flat vs ${priorLabel}`
        : scoreDeltaRounded > 0
          ? `+${scoreDeltaRounded} vs ${priorLabel}`
          : `${scoreDeltaRounded} vs ${priorLabel}`;
  const scoreDeltaClass =
    scoreDeltaRounded == null
      ? 'text-[color:var(--t2)]'
      : scoreDeltaRounded === 0
        ? 'text-[color:var(--t2)]'
        : scoreDeltaRounded > 0
          ? 'text-[color:var(--g)]'
          : 'text-red-400';

  const isNewToAnalytics = (g?.total_sessions ?? 0) === 0;
  const periodHasPractice = periodSessions.length > 0;

  return (
    <ProtectedRoute>
      <AppShell>
        <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
          <div className="sn-dashboard-readable w-full space-y-8">

            {/* ── Header ──────────────────────────────────────────────────── */}
            <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-7 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Training Hub</p>
                <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  Performance Report
                </h1>
                <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">
                  Skill profile, practice cadence, and coaching signals. Charts follow the timeframe you select above.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link href="/home#rep-course-map" className={cn(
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
                </div>
              </div>
              <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-2 sm:w-auto">
                <Select value={timeframe} onValueChange={(v) => setTimeframe(v as TimeframeId)}>
                  <SelectTrigger
                    aria-label="Timeframe"
                    className="h-9 w-full min-w-[168px] justify-between rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[13px] font-medium text-[color:var(--t1)] shadow-none hover:bg-[color:var(--s3)] focus-visible:border-[color:var(--blue)]/40 focus-visible:ring-[color:var(--blue)]/25 sm:w-[180px] dark:border-[color:var(--line2)] dark:bg-[color:var(--s2)] dark:hover:bg-[color:var(--s3)]"
                  >
                    <SelectValue placeholder="Last 30 days" />
                  </SelectTrigger>
                  <SelectContent
                    align="end"
                    className="min-w-[180px] border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]"
                  >
                    {TIMEFRAMES.map((t) => (
                      <SelectItem
                        key={t.id}
                        value={t.id}
                        className="text-[13px] focus:bg-[color:var(--blue)]/14 focus:text-[color:var(--blue)]"
                      >
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </header>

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
                    href="/home#rep-course-map"
                    className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]"
                  >
                    Training course
                  </Link>
                </div>
              </section>
            )}

            {/* ── AI Coach Summary ─────────────────────────────────────────── */}
            <section className={cn(SURFACE, 'border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-5 py-5 sm:px-6')}>
              <div className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--blue)]/12 text-[color:var(--blue)]">
                  <Zap className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
                    AI Coach · {timeframeLabel}
                  </p>
                  {weeklyIntel?.narrative_pending && timeframe === '7d' ? (
                    <>
                      <p className="mt-1 text-[15px] font-semibold text-[color:var(--t1)]">Building your summary…</p>
                      <p className="mt-1 text-[13px] text-[color:var(--t2)]">We are analyzing your latest scored sessions.</p>
                    </>
                  ) : periodCoach.hasScoredSessions || useWeeklyNarrative ? (
                    <>
                      <p className="mt-1 text-[15px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
                        {coachHeadline}
                      </p>
                      {coachFocus ? (
                        <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)]">
                          <span className="font-semibold text-[color:var(--t1)]">Focus:</span> {coachFocus}
                        </p>
                      ) : null}
                      {coachStatLine ? (
                        <p className="mt-2 text-[12px] tabular-nums text-[color:var(--t3)]">{coachStatLine}</p>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <p className="mt-1 text-[15px] font-semibold text-[color:var(--t1)]">{periodCoach.headline}</p>
                      {periodCoach.focus ? (
                        <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)]">
                          {periodCoach.focus}
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
                {coachAvgScore != null ? (
                  <div className="hidden shrink-0 text-right sm:block">
                    <p className="text-[36px] font-bold leading-none tracking-[-0.04em] text-[color:var(--t1)] tabular-nums">
                      {coachAvgScore}
                    </p>
                    <p className="mt-1 text-[11px] text-[color:var(--t2)]">avg · {timeframeLabel.toLowerCase()}</p>
                    {coachScoreDelta != null && coachScoreDelta !== 0 ? (
                      <p
                        className={cn(
                          'mt-1 text-[12px] font-semibold tabular-nums',
                          coachScoreDelta > 0 ? 'text-[color:var(--blue)]' : 'text-red-400',
                        )}
                      >
                        {coachScoreDelta > 0 ? `↑ +${coachScoreDelta}` : `↓ ${coachScoreDelta}`} vs {priorLabel}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </section>

            {/* ── KPI tiles (same shell as Learning Analytics / B2B program view) ─ */}
            <section aria-label="Summary metrics">
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
                {[
                  {
                    name: `Simulations · ${timeframeLabel.toLowerCase()}`,
                    value: String(periodKpis.sessionCount),
                    change: sessionChange,
                    deltaClass: sessionDeltaClass,
                    Icon: Activity,
                    iconShell: 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20',
                    href: '/training',
                    cta: 'Practice hub',
                  },
                  {
                    name: `Avg call score · ${timeframeLabel.toLowerCase()}`,
                    value: periodAvgScore != null ? String(periodAvgScore) : '—',
                    change: scoreChange,
                    deltaClass: scoreDeltaClass,
                    Icon: Award,
                    iconShell: 'bg-violet-500/10 text-violet-200 ring-1 ring-inset ring-violet-500/25',
                    href: '/hatch/learn/history',
                    cta: 'Review runs',
                  },
                  {
                    name: `Training time · ${timeframeLabel.toLowerCase()}`,
                    value: periodHours,
                    change: minutesChange,
                    deltaClass: minutesDeltaClass,
                    Icon: TrendingUp,
                    iconShell: 'bg-white/[0.06] text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]',
                    href: '/training',
                    cta: 'Keep going',
                  },
                  {
                    name: 'Team rank',
                    value: g?.rank != null ? `#${g.rank}` : '—',
                    change: g?.rank != null ? 'Live on leaderboard' : 'Run scored practice',
                    deltaClass: 'text-[color:var(--t2)]',
                    Icon: Trophy,
                    iconShell: 'bg-orange-500/10 text-orange-200 ring-1 ring-inset ring-orange-400/25',
                    href: '/hatch/learn/leaderboard',
                    cta: 'Leaderboard',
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
                      <div className="border-t border-[color:color-mix(in_oklab,white_10%,transparent)]">
                        <Link
                          href={item.href}
                          className="flex items-center justify-end px-5 py-3 text-[13px] font-medium text-[color:var(--blue)] transition-colors duration-200 hover:bg-white/[0.04]"
                        >
                          {item.cta} →
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </dl>
            </section>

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
                    <PracticeVolumeChart data={practiceVolume} timeframeLabel={timeframeLabel} />
                  </div>
                </div>

                <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                  <div className="mb-4 flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-300">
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

            {/* ── Skill web + Skill analysis ────────────────────────────────── */}
            <section aria-label="Skill profile" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Skill web</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">
                  {periodHasPractice
                    ? 'Communication profile from your scored sessions (all-time averages)'
                    : `No scored practice in ${timeframeLabel.toLowerCase()} — complete a session to populate this view`}
                </p>
                <SkillRadar data={periodHasPractice ? skillRadarData ?? undefined : undefined} loading={skillRadarPending} compact />
              </div>
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Skill analysis</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">
                  Ranked strengths and growth areas{periodHasPractice ? '' : ` — no scored sessions in ${timeframeLabel.toLowerCase()}`}
                </p>
                {skillInsights && periodHasPractice ? (
                  <div className="space-y-5">
                    <div>
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--g)]">
                        Top strengths
                      </p>
                      <ul className="space-y-1.5">
                        {skillInsights.strengths.map((s) => (
                          <li
                            key={s.key}
                            className="flex items-center justify-between rounded-lg border border-[color:var(--gb)] bg-[color:var(--gt)] px-3 py-2"
                          >
                            <span className="text-[12px] text-[color:var(--t1)]">{s.label}</span>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-inset ring-[color:var(--gb)]">
                                <div
                                  className="h-full rounded-full bg-[color:var(--g)] shadow-[0_0_12px_-2px_color-mix(in_oklab,var(--g)_55%,transparent)]"
                                  style={{ width: `${s.score}%` }}
                                />
                              </div>
                              <span className="w-6 text-right text-[12px] font-semibold tabular-nums text-[color:var(--g)]">
                                {s.score}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-400/95">
                        Growth areas
                      </p>
                      <ul className="space-y-1.5">
                        {skillInsights.growth.map((s) => (
                          <li
                            key={s.key}
                            className="flex items-center justify-between rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2"
                          >
                            <span className="text-[12px] text-[color:var(--t1)]">{s.label}</span>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-inset ring-amber-500/15">
                                <div
                                  className="h-full rounded-full bg-amber-500/85 shadow-[0_0_10px_-3px_rgba(245,158,11,0.45)]"
                                  style={{ width: `${s.score}%` }}
                                />
                              </div>
                              <span className="w-6 text-right text-[12px] font-semibold tabular-nums text-amber-300/95">
                                {s.score}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {skillInsights.topTip && (
                      <div className="rounded-lg border border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-3 py-2.5">
                        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[color:var(--blue)]">
                          <Target className="size-3.5" />
                          Suggested focus
                        </div>
                        <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">{skillInsights.topTip}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <EmptyInsight message="Complete a few scored sessions to unlock skill analysis." />
                )}
              </div>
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
                  Coaching insights for DISC style fit, growth areas, and strengths — tap a topic to open the full breakdown.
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
                      ? 'bg-[color:var(--s2)] text-[color:var(--blue)] shadow-sm sm:bg-transparent sm:shadow-none'
                      : 'text-[color:var(--t1)] hover:bg-[color:var(--s2)]/80 hover:text-[color:var(--blue)] sm:hover:bg-transparent',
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
                      ? 'bg-[color:var(--s2)] text-[color:var(--blue)] shadow-sm sm:bg-transparent sm:shadow-none'
                      : 'text-[color:var(--t1)] hover:bg-[color:var(--s2)]/80 hover:text-[color:var(--blue)] sm:hover:bg-transparent',
                  )}
                >
                  <Sparkles className="size-[17px] shrink-0 text-amber-300/90" aria-hidden />
                  <span className="whitespace-nowrap">Strengths</span>
                </button>
              </nav>
            </section>

            <Dialog open={insightModal != null} onOpenChange={(open) => { if (!open) setInsightModal(null); }}>
              <DialogContent
                overlayClassName="bg-black/75 backdrop-blur-sm"
                className={cn(
                  'max-h-[min(88vh,720px)] max-w-[min(calc(100%-2rem),640px)] gap-0 overflow-y-auto p-0 sm:max-w-[720px]',
                  'border border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-lg',
                  'ring-0 ring-offset-0 outline-none focus:ring-0',
                )}
              >
                <DialogHeader className="border-b border-[color:var(--line)] px-5 py-4 sm:px-6">
                  <DialogTitle className="text-left text-[17px] font-semibold tracking-tight text-[color:var(--t1)]">
                    {insightModal === 'styleFit' && 'How you show up by buyer style'}
                    {insightModal === 'weakSpots' && 'Your growth areas'}
                    {insightModal === 'strengths' && 'Your strengths'}
                  </DialogTitle>
                  <DialogDescription className="text-left text-[13px] leading-relaxed text-[color:var(--t2)]">
                    {insightModal === 'styleFit' &&
                      'Your average scores when you practice with Dominant, Influential, Steady, or Conscientious buyer personas — so you know where you shine and where to add reps.'}
                    {insightModal === 'weakSpots' &&
                      'These themes highlight where your practice scores tend to slip and which objections show up alongside them — so you can focus your next sessions on what actually moves the needle for you.'}
                    {insightModal === 'strengths' &&
                      'Here’s what your own debriefs say you do well, again and again — strengths you can lean on with confidence on your next live calls.'}
                  </DialogDescription>
                </DialogHeader>
                <div className="px-5 py-5 sm:px-6">
                  <div className="mb-5">
                    {insightAiPending && insightModal ? (
                      <InsightCoachPanelLoading kind={insightModal} />
                    ) : null}
                    {insightAiError && !insightAiPending ? (
                      <p className="rounded-lg border border-red-500/25 bg-red-500/5 px-3 py-2.5 text-[12px] leading-snug text-red-200">
                        We couldn’t finish your personalized coaching just now. Try closing this panel and opening it again in a moment.
                      </p>
                    ) : null}
                    {insightAi && !insightAiPending &&
                      (() => {
                        const nWeak = insightAi.weak_themes?.length ?? 0;
                        const nStrong = insightAi.strength_themes?.length ?? 0;
                        const showSummary =
                          Boolean(insightAi.summary) &&
                          (insightModal === 'styleFit' || !insightAi.used_llm) &&
                          !(insightModal !== 'styleFit' && insightAi.error);
                        const hasReadout =
                          Boolean(insightAi.headline) ||
                          showSummary ||
                          (insightAi.bullets?.length ?? 0) > 0 ||
                          nWeak > 0 ||
                          nStrong > 0 ||
                          (insightModal !== 'styleFit' && Boolean(insightAi.error));
                        if (!hasReadout) return null;
                        const coachEyebrow =
                          insightModal === 'styleFit'
                            ? 'Your style snapshot'
                            : insightModal === 'weakSpots'
                              ? 'Your growth areas'
                              : 'What you’re great at';
                        return (
                        <div className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)]/40 p-4">
                          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[color:var(--t2)]">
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
                            <div className="mt-4 border-t border-[color:var(--line)] pt-4">
                              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[color:var(--t2)]">
                                Themes to focus on
                              </p>
                              <div className="mt-3">
                                <AiWeakThemesList themes={insightAi.weak_themes ?? []} />
                              </div>
                            </div>
                          ) : null}
                          {insightModal === 'strengths' && nStrong > 0 ? (
                            <div className="mt-4 border-t border-[color:var(--line)] pt-4">
                              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[color:var(--t2)]">
                                Your standout patterns
                              </p>
                              <div className="mt-3">
                                <AiStrengthThemesList themes={insightAi.strength_themes ?? []} />
                              </div>
                            </div>
                          ) : null}
                          {insightModal !== 'styleFit' && insightAi.error === 'openai_not_configured' ? (
                            <p className="mt-3 text-[12px] leading-snug text-amber-200/95">
                              Personalized coaching isn’t available in this workspace yet. You can still use the details below from your saved practice.
                            </p>
                          ) : null}
                          {insightModal !== 'styleFit' && insightAi.error === 'llm_failed' ? (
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
                          <PersonaMatrix personas={personaData.personas} />
                          {personaData.personas.length === 1 && (
                            <p className="mt-4 text-[12px] leading-relaxed text-[color:var(--t2)]">
                              Run scored practice against other DISC profiles to compare how you show up with each style.
                            </p>
                          )}
                        </>
                      ) : (
                        <EmptyInsight message="No style-fit data yet. Complete scored practice sessions that use a buyer persona (e.g. catalog scenarios); we group results by Dominant, Influential, Steady, and Conscientious — not by individual names." />
                      )}
                    </>
                  )}
                  {insightModal === 'weakSpots' && !insightAiPending && (
                    <>
                      {frictionData?.objections?.length ? (
                        !(insightAi?.used_llm && (insightAi.weak_themes?.length ?? 0) > 0) ? (
                          <FrictionCloud objections={frictionData.objections} />
                        ) : null
                      ) : (
                        <EmptyInsight message="Once you’ve logged a few more scored practice calls, we’ll be able to point to the objections and moments that most often line up with lower scores for you." />
                      )}
                    </>
                  )}
                  {insightModal === 'strengths' && !insightAiPending && (
                    <>
                      {goldenData?.patterns?.length ? (
                        !(insightAi?.used_llm && (insightAi.strength_themes?.length ?? 0) > 0) ? (
                          <GoldenPatterns patterns={goldenData.patterns} />
                        ) : null
                      ) : (
                        <EmptyInsight message="Keep practicing with scoring turned on — as the same strengths show up in your debriefs, they’ll appear here so you can build on what already works for you." />
                      )}
                    </>
                  )}
                  <p className="mt-6 border-t border-[color:var(--line)] pt-4 text-[11px] leading-relaxed text-[color:var(--t2)]">
                    {insightModal === 'styleFit'
                      ? 'Scores reflect your saved persona-tagged practice. Open this card again later to refresh the snapshot after more sessions.'
                      : 'Everything here is based on your own saved scored sessions. Open this card again after more practice to see how your themes shift.'}
                  </p>
                </div>
              </DialogContent>
            </Dialog>

          </div>{/* end sn-dashboard-readable */}
        </HatchLearnDashboardShell>
      </AppShell>
    </ProtectedRoute>
  );
}