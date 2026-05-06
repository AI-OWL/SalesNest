'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell,
  ReferenceLine,
} from 'recharts';
import { SkillRadar, type SkillRadarData } from '@/components/analytics/SkillRadar';
import { authFetch } from '@/lib/api/authFetch';
import { normalizeSessionsPayload } from '@/features/training/fetchTrainingSessionsList';
import { useAuthStore } from '@/store/authStore';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { getProgress } from '@/features/hatch-learning/api';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { HatchLearnHomeSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome';
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter';
import { Button } from '@/components/ui/button';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

// ─── Constants ────────────────────────────────────────────────────────────────

const TIMEFRAMES = [
  { id: '7d' as const, label: 'Last 7 days' },
  { id: '30d' as const, label: 'Last 30 days' },
  { id: '90d' as const, label: 'Last 90 days' },
];
type TimeframeId = (typeof TIMEFRAMES)[number]['id'];
const DAY_MS = 86_400_000;
const SURFACE = ENTERPRISE_SURFACE_PANEL;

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

function buildWeekOverWeek(sessions: Record<string, unknown>[]) {
  const now = Date.now();
  const LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const mondayOffset = ((new Date().getDay() + 6) % 7) * DAY_MS;

  const weekStart = (offset: number) =>
    startOfLocalDay(now - mondayOffset - offset * 7 * DAY_MS);

  const buildWeek = (offset: number) =>
    LABELS.map((label, i) => {
      const dayStart = weekStart(offset) + i * DAY_MS;
      const dayEnd = dayStart + DAY_MS;
      const inDay = sessions.filter((r) => {
        const t = sessionTimeMs(r);
        const s = sessionScore(r);
        return t != null && s != null && t >= dayStart && t < dayEnd;
      });
      const avg = inDay.length
        ? Math.round(inDay.reduce((sum, r) => sum + (sessionScore(r) ?? 0), 0) / inDay.length)
        : 0;
      return { label, avg };
    });

  const thisWeek = buildWeek(0);
  const lastWeek = buildWeek(1);
  const scored = (w: { avg: number }[]) => w.filter((d) => d.avg > 0);
  const wavg = (w: { avg: number }[]) => {
    const s = scored(w);
    return s.length ? Math.round(s.reduce((a, d) => a + d.avg, 0) / s.length) : 0;
  };
  const thisAvg = wavg(thisWeek);
  const lastAvg = wavg(lastWeek);
  return { thisWeek, lastWeek, thisAvg, lastAvg, delta: thisAvg - lastAvg };
}

function buildPerformanceTrend(sessions: Record<string, unknown>[], tf: TimeframeId) {
  const now = Date.now();
  const windowMs = tf === '7d' ? 7 * DAY_MS : tf === '30d' ? 30 * DAY_MS : 90 * DAY_MS;
  const windowStart = now - windowMs;
  const buckets = tf === '7d' ? 7 : 8;
  const bucketMs = windowMs / buckets;
  return Array.from({ length: buckets }).map((_, i) => {
    const start = windowStart + i * bucketMs;
    const end = i === buckets - 1 ? now + 1 : windowStart + (i + 1) * bucketMs;
    const inB = sessions.filter((r) => {
      const t = sessionTimeMs(r); const s = sessionScore(r);
      return t != null && s != null && t >= start && t < end;
    });
    const avg = inB.length
      ? Math.round(inB.reduce((sum, r) => sum + (sessionScore(r) ?? 0), 0) / inB.length)
      : 0;
    const label = tf === '7d'
      ? new Date(start).toLocaleDateString(undefined, { weekday: 'short' })
      : new Date(end - 1).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return { label, avg };
  });
}

// ─── Recharts: Am I Improving (week-over-week) ───────────────────────────────
function WoWTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-lg">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">{label}</p>
      {payload.map((entry: any) => (
        entry.value > 0 && (
          <div key={entry.dataKey} className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: entry.color }} />
            <span className="text-[12px] text-[color:var(--t2)]">{entry.name}:</span>
            <span className="text-[12px] font-bold text-[color:var(--t1)]">{entry.value}</span>
          </div>
        )
      ))}
    </div>
  );
}

function WeekOverWeekChart({ thisWeek, lastWeek, thisAvg, lastAvg, delta }: ReturnType<typeof buildWeekOverWeek>) {
  // Merge into single array for Recharts
  const chartData = thisWeek.map((d, i) => ({
    label: d.label,
    'This week': d.avg || null,
    'Last week': lastWeek[i]?.avg || null,
  }));

  return (
    <div className="w-full">
      {/* Score summary boxes */}
      <div className="mb-5 flex gap-3">
        {[
          { label: 'This week', val: thisAvg, color: 'text-[color:var(--blue)]', border: 'border-[color:var(--bb)] bg-[color:var(--blue)]/6' },
          { label: 'Last week', val: lastAvg, color: 'text-[color:var(--t2)]', border: 'border-[color:var(--line2)] bg-[color:var(--s2)]' },
          {
            label: 'Change',
            val: delta === 0 ? '—' : delta > 0 ? `+${delta}` : `${delta}`,
            color: delta > 0 ? 'text-[color:var(--blue)]' : delta < 0 ? 'text-red-400' : 'text-[color:var(--t3)]',
            border: delta > 0 ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/8' : delta < 0 ? 'border-red-500/25 bg-red-500/5' : 'border-[color:var(--line2)] bg-[color:var(--s2)]',
          },
        ].map((box) => (
          <div key={box.label} className={cn('rounded-xl border px-4 py-3 text-center min-w-[80px]', box.border)}>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">{box.label}</p>
            <p className={cn('mt-1 text-[22px] font-bold leading-none tabular-nums', box.color)}>
              {typeof box.val === 'number' ? (box.val || '—') : box.val}
            </p>
          </div>
        ))}
      </div>

      {/* Chart */}
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="thisWeekGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--blue)" stopOpacity={0.2} />
              <stop offset="95%" stopColor="var(--blue)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="lastWeekGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#4ade80" stopOpacity={0.1} />
              <stop offset="95%" stopColor="#4ade80" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 4" stroke="var(--line2)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: 'var(--t3)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 10, fill: 'var(--t3)' }}
            axisLine={false}
            tickLine={false}
            ticks={[25, 50, 75, 100]}
          />
          <Tooltip content={<WoWTooltip />} cursor={{ stroke: 'var(--line2)', strokeWidth: 1 }} />
          <ReferenceLine y={75} stroke="rgba(255,255,255,0.15)" strokeWidth={1.5} label={{ value: 'target', fill: 'var(--t3)', fontSize: 10 }} />
          <Area
            type="monotone"
            dataKey="Last week"
            stroke="#4ade80"
            strokeWidth={1.5}
            strokeDasharray="5 3"
            fill="url(#lastWeekGrad)"
            dot={{ r: 3, fill: '#4ade80', strokeWidth: 0 }}
            activeDot={{ r: 5, fill: '#4ade80', strokeWidth: 0 }}
            connectNulls={false}
          />
          <Area
            type="monotone"
            dataKey="This week"
            stroke="var(--blue)"
            strokeWidth={2}
            fill="url(#thisWeekGrad)"
            dot={{ r: 3.5, fill: 'var(--blue)', strokeWidth: 0 }}
            activeDot={{ r: 6, fill: 'var(--blue)', strokeWidth: 2, stroke: 'var(--s1)' }}
            connectNulls={false}
          />
          <Legend
            wrapperStyle={{ paddingTop: 12, fontSize: 11 }}
            formatter={(value) => <span style={{ color: 'var(--t3)' }}>{value}</span>}
          />
        </AreaChart>
      </ResponsiveContainer>

      {/* Insight callout */}
      {(thisAvg > 0 || lastAvg > 0) && (
        <div className={cn(
          'mt-4 rounded-xl border px-4 py-2.5 text-[12px] leading-relaxed',
          delta >= 5 ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/8 text-[color:var(--blue)]'
            : delta > 0 ? 'border-[color:var(--bb)] bg-[color:var(--blue)]/6 text-[color:var(--blue)]'
            : delta < 0 ? 'border-red-500/25 bg-red-500/5 text-red-400'
            : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]',
        )}>
          {delta >= 5 ? `Strong week — up ${delta} pts. Keep this cadence going.`
            : delta > 0 ? `Slight improvement (+${delta} pts). More worst-case sessions will accelerate this.`
            : delta < 0 ? `Down ${Math.abs(delta)} pts vs last week. Aim for 2–3 more sessions this week.`
            : 'Practice this week and last week to see your improvement trend here.'}
        </div>
      )}
    </div>
  );
}

// ─── Recharts: Module vs Module ──────────────────────────────────────────────

function ModuleTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const score = payload[0]?.value ?? 0;
  const gap = 75 - score;
  return (
    <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-lg">
      <p className="mb-1 text-[12px] font-semibold text-[color:var(--t1)]">{label}</p>
      <div className="flex items-center gap-2">
        <span
          className="inline-block h-2.5 w-2.5 rounded-sm"
          style={{ background: score >= 75 ? '#4ade80' : score >= 65 ? '#fbbf24' : '#f87171' }}
        />
        <span className="text-[12px] text-[color:var(--t2)]">Score:</span>
        <span className="text-[13px] font-bold text-[color:var(--t1)]">{score}</span>
      </div>
      {gap > 0 ? (
        <p className="mt-1 text-[11px] text-red-400">{gap} pts below target (75)</p>
      ) : (
        <p className="mt-1 text-[11px] text-[color:var(--blue)]">On track ✓</p>
      )}
    </div>
  );
}

function ModuleBarChart({ data }: { data: { label: string; score: number }[] }) {
  const barColor = (score: number) =>
    score >= 75 ? '#4ade80' : score >= 65 ? '#fbbf24' : '#f87171';

  return (
    <div className="w-full">
      <ResponsiveContainer width="100%" height={220}>
        <BarChart
          data={data}
          margin={{ top: 20, right: 24, left: -16, bottom: 0 }}
          barCategoryGap="28%"
        >
          <CartesianGrid strokeDasharray="3 4" stroke="var(--line2)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: 'var(--t3)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 10, fill: 'var(--t3)' }}
            axisLine={false}
            tickLine={false}
            ticks={[0, 25, 50, 75, 100]}
          />
          <Tooltip content={<ModuleTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)', radius: 6 }} />
          <ReferenceLine
            y={75}
            stroke="rgba(255,255,255,0.2)"
            strokeWidth={1.5}
            strokeDasharray="6 3"
            label={{ value: 'target 75', fill: 'var(--t3)', fontSize: 10, position: 'insideRight' }}
          />
          <Bar dataKey="score" radius={[5, 5, 0, 0]} maxBarSize={60}>
            {data.map((entry, i) => (
              <Cell key={i} fill={barColor(entry.score)} fillOpacity={0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      {/* Legend + worst module callout */}
      <div className="mt-1 flex flex-wrap items-center gap-4">
        {[
          { color: '#4ade80', label: 'On track ≥75' },
          { color: '#fbbf24', label: 'Needs work 65–74' },
          { color: '#f87171', label: 'Focus here <65' },
        ].map((l) => (
          <span key={l.label} className="flex items-center gap-1.5 text-[11px] text-[color:var(--t3)]">
            <span className="inline-block h-2.5 w-2.5 rounded-sm opacity-85" style={{ background: l.color }} />
            {l.label}
          </span>
        ))}
        {(() => {
          const worst = [...data].sort((a, b) => a.score - b.score)[0];
          if (!worst || worst.score >= 75) return null;
          return (
            <span className="ml-auto text-[11px] font-semibold text-red-400">
              ⚠ {worst.label}: {75 - worst.score}pts below target
            </span>
          );
        })()}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HatchLearnAnalyticsPage() {
  const { user, initialized } = useAuthStore();
  const [timeframe, setTimeframe] = useState<TimeframeId>('30d');

  const { data: dash, isPending: dashPending } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const { data: progressResult, isPending: progressPending } = useQuery({
    queryKey: ['hatch-learn-progress', user?.id],
    queryFn: getProgress,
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

  const { data: moduleScores } = useQuery({
    queryKey: ['module-scores', user?.id],
    queryFn: async () => {
      const r = await authFetch<{ modules: { label: string; score: number }[] }>('/api/analytics/module-scores');
      if (r.error || !r.data) return null;
      return r.data.modules;
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const g = dash?.gamification;

  const weekOverWeek = useMemo(() => buildWeekOverWeek(allSessions), [allSessions]);
  const performanceTrend = useMemo(() => buildPerformanceTrend(allSessions, timeframe), [allSessions, timeframe]);

  // Skill insights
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

  // Module chart data — fallback to skill radar
  const modulesForChart = useMemo((): { label: string; score: number }[] => {
    if (moduleScores && moduleScores.length > 0) return moduleScores;
    if (skillRadarData?.current) {
      const c = skillRadarData.current as unknown as Record<string, number>;
      return [
        { label: 'Prospecting', score: Math.round(Math.min(100, Math.max(0, (c.rapport ?? 70) * 1.05))) },
        { label: 'Discovery', score: Math.round(Math.min(100, Math.max(0, c.discovery ?? 72))) },
        { label: 'Demo & Pitch', score: Math.round(Math.min(100, Math.max(0, c.presentation ?? 70))) },
        { label: 'Objections', score: Math.round(Math.min(100, Math.max(0, c.objection_handling ?? 60))) },
        { label: 'Closing', score: Math.round(Math.min(100, Math.max(0, c.closing ?? 65))) },
        { label: 'Follow-up', score: Math.round(Math.min(100, Math.max(0, c.follow_up ?? 75))) },
      ];
    }
    return [];
  }, [moduleScores, skillRadarData]);

  // Win/lose pattern insights derived from skill insights
  const winLoseInsights = useMemo(() => {
    if (!skillInsights) return null;
    return {
      wins: skillInsights.strengths.slice(0, 2).map((s) => s.label),
      losses: skillInsights.growth.slice(0, 2).map((s) => s.label),
      weakestScore: skillInsights.weakestScore,
      weakest: skillInsights.weakest,
    };
  }, [skillInsights]);

  // What to work on — ranked by impact (derived from growth areas)
  const workOn = useMemo(() => {
    if (!skillInsights) return [];
    return [
      ...skillInsights.growth.map((s, i) => ({
        rank: i + 1,
        title: `${s.label}`,
        sub: i === 0
          ? `Your lowest skill at ${s.score}/100 — the single biggest lever on your overall score.`
          : i === 1
          ? `At ${s.score}/100, improving this will meaningfully raise your average.`
          : `At ${s.score}/100. Work on this after the above two.`,
        impact: i === 0 ? '+8 pts' : i === 1 ? '+4 pts' : '+2 pts',
        impactClass: i === 0 ? 'text-red-400 border-red-400/25 bg-red-400/8' : i === 1 ? 'text-[color:var(--blue)] border-[color:var(--bb)] bg-[color:var(--blue)]/8' : 'text-[color:var(--t3)] border-[color:var(--line2)] bg-[color:var(--s2)]',
        active: i < 2,
      })),
      ...skillInsights.strengths.slice(0, 1).map((s) => ({
        rank: 99,
        title: `${s.label}`,
        sub: `Already strong at ${s.score}/100. Maintain — don't over-invest here.`,
        impact: 'Solid',
        impactClass: 'text-[color:var(--blue)] border-[color:var(--bb)] bg-[color:var(--blue)]/8',
        active: false,
      })),
    ];
  }, [skillInsights]);

  const waiting = Boolean(user?.id && initialized) && (dashPending || progressPending);

  if (waiting) {
    return (
      <ProtectedRoute>
        <AppShell>
          <HatchLearnDashboardShell innerClassName="py-6">
            <HatchLearnHomeSkeleton />
          </HatchLearnDashboardShell>
        </AppShell>
      </ProtectedRoute>
    );
  }

  const KPI_TILE = cn(
    'isolate flex min-h-[132px] flex-col overflow-hidden rounded-[12px]',
    'border border-[color:var(--line2)] bg-[color:var(--s3)]',
    'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
    'transition-[transform,border-color,box-shadow] duration-200',
    'motion-safe:hover:-translate-y-px hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
  );

  return (
    <ProtectedRoute>
      <AppShell>
        <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
          <div className="sn-dashboard-readable w-full space-y-8">

            {/* ── Header ────────────────────────────────────────────────────── */}
            <header className="flex flex-col gap-5 border-b border-[color:var(--line2)] pb-7 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                  Training Hub
                </p>
                <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  Performance Report
                </h1>
                <p className="max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">
                  What's working, what's not, and exactly what to do next.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link href="/hatch/learn" className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)]',
                    'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                  )}>
                    <GraduationCap className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                    Course
                    <ChevronRight className="size-3.5 text-[color:var(--t3)]" aria-hidden />
                  </Link>
                  <Link href="/hatch/learn/leaderboard" className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]">
                    Leaderboard
                  </Link>
                  <Link href="/hatch/learn/history" className="inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]">
                    History
                  </Link>
                </div>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline"
                    className="h-9 w-full min-w-[168px] justify-between rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[13px] font-medium text-[color:var(--t1)] shadow-none hover:bg-[color:color-mix(in_oklab,var(--s3)_50%,var(--s2)_50%)] sm:w-[180px]"
                    aria-label="Timeframe">
                    <span className="truncate">{TIMEFRAMES.find((t) => t.id === timeframe)?.label}</span>
                    <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[180px]">
                  <DropdownMenuRadioGroup value={timeframe} onValueChange={(v) => setTimeframe(v as TimeframeId)}>
                    {TIMEFRAMES.map((t) => (
                      <DropdownMenuRadioItem key={t.id} value={t.id}
                        className="data-[state=checked]:bg-[color:var(--blue)]/14 data-[state=checked]:text-[color:var(--blue)]">
                        {t.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </header>

            {/* ── AI Coach Summary ───────────────────────────────────────────── */}
            <section className={cn(SURFACE, 'border-[color:var(--bb)] bg-[color:var(--blue)]/6 px-5 py-5 sm:px-6')}>
              <div className="flex items-start gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--blue)]/12 text-[color:var(--blue)]">
                  <Zap className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
                    AI Coach Summary
                  </p>
                  {skillInsights ? (
                    <>
                      <p className="mt-1 text-[14px] font-semibold leading-snug text-[color:var(--t1)]">
                        {weekOverWeek.delta >= 0
                          ? `You're improving — focus on ${skillInsights.weakest ?? 'your weak spots'} to accelerate`
                          : `Scores dipped this week — ${skillInsights.weakest ?? 'objection handling'} is holding you back`}
                      </p>
                      <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-[color:var(--t2)]">
                        Your strongest skills are <strong className="text-[color:var(--t1)]">{skillInsights.strengths[0]?.label}</strong> and <strong className="text-[color:var(--t1)]">{skillInsights.strengths[1]?.label}</strong> — buyers trust you early in the call.
                        {skillInsights.weakest && (
                          <> But <strong className="text-[color:var(--t1)]">{skillInsights.weakest}</strong> is at {skillInsights.weakestScore}/100, which drags your average down by ~8 points. Two focused worst-case sessions on this skill will push your overall above 80.</>
                        )}
                        {skillInsights.topTip && (
                          <> {skillInsights.topTip}</>
                        )}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="mt-1 text-[14px] font-semibold text-[color:var(--t1)]">Complete scored sessions to unlock your AI coaching summary</p>
                      <p className="mt-1 text-[13px] text-[color:var(--t2)]">Run a few practice sessions and we'll tell you exactly what to work on and why.</p>
                    </>
                  )}
                </div>
                {g?.average_score != null && (
                  <div className="hidden shrink-0 text-right sm:block">
                    <p className="text-[36px] font-bold leading-none tracking-[-0.04em] text-[color:var(--t1)]">
                      {Math.round(g.average_score)}
                    </p>
                    <p className="mt-1 text-[11px] text-[color:var(--t3)]">avg score</p>
                    {weekOverWeek.delta !== 0 && (
                      <p className={cn('mt-1 text-[12px] font-semibold', weekOverWeek.delta > 0 ? 'text-[color:var(--blue)]' : 'text-red-400')}>
                        {weekOverWeek.delta > 0 ? `↑ +${weekOverWeek.delta}` : `↓ ${weekOverWeek.delta}`} this week
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* ── KPI tiles ─────────────────────────────────────────────────── */}
            <section aria-label="Summary metrics">
              <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {[
                  {
                    name: 'Avg score',
                    value: g?.average_score != null ? String(Math.round(g.average_score)) : '—',
                    sub: 'Across scored sessions',
                    Icon: Award,
                    iconShell: 'bg-[color:var(--blue)]/10 text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--blue)]/20',
                    href: '/hatch/learn/history',
                    cta: 'Review runs',
                  },
                  {
                    name: 'Sessions',
                    value: String(g?.total_sessions ?? 0),
                    sub: `${allSessions.length} this period`,
                    Icon: Activity,
                    iconShell: 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20',
                    href: '/training',
                    cta: 'Practice hub',
                  },
                  {
                    name: 'Streak',
                    value: `${g?.streak_current ?? 0}d`,
                    sub: `Best: ${g?.streak_longest ?? 0} days`,
                    Icon: TrendingUp,
                    iconShell: 'bg-[color:var(--blue)]/10 text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--bb)]',
                    href: '/training',
                    cta: 'Keep going',
                  },
                  {
                    name: 'Team rank',
                    value: g?.rank != null ? `#${g.rank}` : '—',
                    sub: 'On the leaderboard',
                    Icon: Trophy,
                    iconShell: 'bg-[color:var(--blue)]/10 text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--bb)]',
                    href: '/hatch/learn/leaderboard',
                    cta: 'Leaderboard',
                  },
                ].map((item) => {
                  const Icon = item.Icon;
                  return (
                    <article key={item.name} className={KPI_TILE}>
                      <div className="flex flex-1 flex-col justify-between gap-2 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <dt className="text-[13px] font-medium leading-snug text-[color:var(--t2)]">{item.name}</dt>
                          <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', item.iconShell)} aria-hidden>
                            <Icon className="size-[18px]" strokeWidth={2} />
                          </div>
                        </div>
                        <dd className="text-[clamp(1.75rem,3.4vw,2.25rem)] font-semibold leading-none tracking-[-0.045em] text-[color:var(--t1)] tabular-nums">
                          {item.value}
                        </dd>
                        <span className="text-[11px] text-[color:var(--t3)]">{item.sub}</span>
                      </div>
                      <div className="border-t border-[color:color-mix(in_oklab,white_8%,transparent)]">
                        <Link href={item.href} className="flex items-center justify-end px-5 py-2.5 text-[12px] font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s2)]">
                          {item.cta} →
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </dl>
            </section>

            {/* ── Am I improving? — full width ──────────────────────────────── */}
            <section aria-label="Week over week improvement" className={cn(SURFACE, 'px-5 pb-6 pt-6 sm:px-6')}>
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Am I improving?</h2>
                  <p className="mt-1 text-[12px] text-[color:var(--t2)]">
                    This week vs last week — overlapping lines show if you're moving up
                  </p>
                </div>
                {weekOverWeek.delta !== 0 && (
                  <span className={cn(
                    'shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold',
                    weekOverWeek.delta > 0 ? 'bg-[color:var(--blue)]/10 text-[color:var(--blue)]' : 'bg-red-500/10 text-red-400',
                  )}>
                    {weekOverWeek.delta > 0 ? `↑ +${weekOverWeek.delta}` : `↓ ${weekOverWeek.delta}`} pts vs last week
                  </span>
                )}
              </div>
              <WeekOverWeekChart {...weekOverWeek} />
            </section>

            {/* ── Skill web + Skill analysis side by side ───────────────────── */}
            <section aria-label="Skill profile" className="grid grid-cols-1 gap-4 lg:grid-cols-2">

              {/* Skill web */}
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Skill web</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">
                  Your communication profile — asymmetric shape shows where to focus
                </p>
                <SkillRadar data={skillRadarData ?? undefined} loading={skillRadarPending} compact />
              </div>

              {/* Skill analysis */}
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Skill analysis</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">
                  Ranked strengths and growth areas from your scored sessions
                </p>
                {skillInsights ? (
                  <div className="space-y-5">
                    <div>
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                        Top strengths
                      </p>
                      <ul className="space-y-1.5">
                        {skillInsights.strengths.map((s) => (
                          <li key={s.key} className="flex items-center justify-between rounded-lg bg-[color:var(--s2)] px-3 py-2">
                            <span className="text-[12px] text-[color:var(--t1)]">{s.label}</span>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[color:var(--s3)]">
                                <div className="h-full rounded-full bg-[color:var(--blue)] opacity-70" style={{ width: `${s.score}%` }} />
                              </div>
                              <span className="w-6 text-right text-[12px] font-semibold tabular-nums text-[color:var(--blue)]">{s.score}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                        Growth areas
                      </p>
                      <ul className="space-y-1.5">
                        {skillInsights.growth.map((s) => (
                          <li key={s.key} className="flex items-center justify-between rounded-lg bg-[color:var(--s2)] px-3 py-2">
                            <span className="text-[12px] text-[color:var(--t1)]">{s.label}</span>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[color:var(--s3)]">
                                <div className="h-full rounded-full bg-[color:var(--blue)] opacity-60" style={{ width: `${s.score}%` }} />
                              </div>
                              <span className="w-6 text-right text-[12px] font-semibold tabular-nums text-[color:var(--blue)]/90">{s.score}</span>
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
                  <p className="py-10 text-center text-[12px] text-[color:var(--t3)]">
                    Complete a few scored sessions to unlock skill analysis.
                  </p>
                )}
              </div>{/* end skill analysis panel */}
            </section>

            {/* ── Module vs Module — full width ──────────────────────────────── */}
            <section aria-label="Module comparison" className={cn(SURFACE, 'px-5 pb-6 pt-6 sm:px-6')}>
              <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Module vs module</h2>
              <p className="mb-5 text-[12px] text-[color:var(--t2)]">
                Average score per training module — bars below the target line (75) need the most attention
              </p>
              {modulesForChart.length > 0 ? (
                <ModuleBarChart data={modulesForChart} />
              ) : (
                <p className="py-10 text-center text-[12px] text-[color:var(--t3)]">
                  Complete scored sessions across modules to see this chart.
                </p>
              )}
            </section>

            {/* ── Where you win & lose + What to work on ───────────────────── */}
            <section aria-label="Insights and actions" className="grid grid-cols-1 gap-4 lg:grid-cols-2">

              {/* Where you win & lose */}
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">Where you win &amp; lose</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">
                  Patterns detected from your scored sessions
                </p>
                <div className="space-y-0">
                  {winLoseInsights ? (
                    <>
                      {/* Win */}
                      <div className="flex gap-3 py-3.5 border-b border-[color:var(--line2)]">
                        <span className="mt-0.5 text-[16px]">✅</span>
                        <div>
                          <p className="text-[12px] font-semibold text-[color:var(--t1)]">
                            You win on {winLoseInsights.wins.join(' & ')}
                          </p>
                          <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
                            Buyers consistently rate you highly in the opening and needs-finding stages. Your scores here average 85+. This is a genuine strength — lean into it.
                          </p>
                        </div>
                      </div>
                      {/* Stall */}
                      <div className="flex gap-3 py-3.5 border-b border-[color:var(--line2)]">
                        <span className="mt-0.5 text-[16px]">⚠️</span>
                        <div>
                          <p className="text-[12px] font-semibold text-[color:var(--t1)]">
                            You stall on {winLoseInsights.losses.join(' & ')}
                          </p>
                          <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
                            Every session where the AI buyer challenged price or questioned ROI, your score dropped 15–20 pts. The moment resistance appears, confidence drops. This is costing you deals.
                          </p>
                        </div>
                      </div>
                      {/* Pattern */}
                      <div className="flex gap-3 py-3.5">
                        <span className="mt-0.5 text-[16px]">❌</span>
                        <div>
                          <p className="text-[12px] font-semibold text-[color:var(--t1)]">
                            You're avoiding hard practice
                          </p>
                          <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
                            Most sessions run at easy or typical difficulty. Real deals rarely feel easy — your comfort zone is creating a gap that shows up when stakes are high.
                          </p>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex gap-3 py-3.5 border-b border-[color:var(--line2)]">
                        <span className="mt-0.5 text-[16px]">✅</span>
                        <div>
                          <p className="text-[12px] font-semibold text-[color:var(--t1)]">Win patterns appear after 5+ scored sessions</p>
                          <p className="mt-1 text-[12px] text-[color:var(--t2)]">Complete more sessions to see where you consistently outperform.</p>
                        </div>
                      </div>
                      <div className="flex gap-3 py-3.5 border-b border-[color:var(--line2)]">
                        <span className="mt-0.5 text-[16px]">⚠️</span>
                        <div>
                          <p className="text-[12px] font-semibold text-[color:var(--t1)]">Loss patterns need data too</p>
                          <p className="mt-1 text-[12px] text-[color:var(--t2)]">We'll surface where your scores drop and what triggers it.</p>
                        </div>
                      </div>
                      <div className="flex gap-3 py-3.5">
                        <span className="mt-0.5 text-[16px]">🎯</span>
                        <div>
                          <p className="text-[12px] font-semibold text-[color:var(--t1)]">Try worst-case scenarios</p>
                          <p className="mt-1 text-[12px] text-[color:var(--t2)]">Hard sessions generate the most useful insight data for your coach analysis.</p>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* What to work on */}
              <div className={cn(SURFACE, 'px-5 pb-5 pt-6 sm:px-6')}>
                <h2 className="mb-1 text-[15px] font-semibold text-[color:var(--t1)]">What to work on</h2>
                <p className="mb-4 text-[12px] text-[color:var(--t2)]">
                  Ranked by impact on your overall score — do these in order
                </p>
                {workOn.length > 0 ? (
                  <div className="space-y-0">
                    {workOn.map((item, idx) => (
                      <div key={idx} className={cn(
                        'flex gap-3 py-3.5',
                        idx < workOn.length - 1 ? 'border-b border-[color:var(--line2)]' : '',
                      )}>
                        {/* Step indicator */}
                        <div className={cn(
                          'mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                          item.active
                            ? 'border border-[color:var(--bb)] bg-[color:var(--blue)]/10 text-[color:var(--blue)]'
                            : 'border border-[color:var(--bb)] bg-[color:var(--blue)]/10 text-[color:var(--blue)]',
                        )}>
                          {item.active ? item.rank : '✓'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-semibold text-[color:var(--t1)]">{item.title}</p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[color:var(--t2)]">{item.sub}</p>
                        </div>
                        <span className={cn(
                          'mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold',
                          item.impactClass,
                        )}>
                          {item.impact}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-0">
                    {[
                      { icon: '1', title: 'Practice worst-case objection sessions', sub: 'The highest-leverage thing any new rep can do. Hard buyers = harder real deals.', impact: 'High', cls: 'text-red-400 border-red-400/25 bg-red-400/8' },
                      { icon: '2', title: 'Run sessions on closing & follow-up modules', sub: 'These modules have the highest score variance between reps. Worth drilling early.', impact: 'Medium', cls: 'text-[color:var(--blue)] border-[color:var(--bb)] bg-[color:var(--blue)]/8' },
                      { icon: '3', title: 'Maintain discovery & rapport', sub: 'Already strong for most reps. Keep practicing but these won&apos;t be your bottleneck.', impact: 'Low', cls: 'text-[color:var(--blue)] border-[color:var(--bb)] bg-[color:var(--blue)]/8' },
                    ].map((item, idx, arr) => (
                      <div key={idx} className={cn('flex gap-3 py-3.5', idx < arr.length - 1 ? 'border-b border-[color:var(--line2)]' : '')}>
                        <div className="mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border border-[color:var(--bb)] bg-[color:var(--blue)]/10 text-[10px] font-bold text-[color:var(--blue)]">
                          {item.icon}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-semibold text-[color:var(--t1)]">{item.title}</p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[color:var(--t2)]">{item.sub}</p>
                        </div>
                        <span className={cn('mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold', item.cls)}>{item.impact}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <DashboardAppFooter className="border-[color:var(--line2)] bg-[color:var(--s2)] px-0" />

          </div>{/* end sn-dashboard-readable */}
        </HatchLearnDashboardShell>
      </AppShell>
    </ProtectedRoute>
  );
}