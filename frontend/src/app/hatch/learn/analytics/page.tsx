'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart2,
  BookOpen,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Library,
  Trophy,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useQuery } from '@tanstack/react-query';
import { authFetch } from '@/lib/api/authFetch';
import { normalizeSessionsPayload } from '@/features/training/fetchTrainingSessionsList';
import { useAuthStore } from '@/store/authStore';
import { getTrainingDashboard } from '@/features/training/api';
import { trainingDashboardQueryKey } from '@/features/training/dashboardQuery';
import { getProgress, type ModuleSummary } from '@/features/hatch-learning/api';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome';
import { ModulesCompletedInteractiveCard } from '@/components/analytics/ModulesCompletedInteractiveCard';
import type { ModulesCompletedPoint } from '@/components/analytics/ModulesCompletedDualLineChart';
import { CourseModuleJourneyCard, type CourseJourneyModule } from '@/components/analytics/CourseModuleJourneyCard';
import { MultiSeriesBarBig, type GroupedBarChartDataPoint } from '@/components/ui/multi-series-bar-big';
import {
  ProgramTrendExplorer,
  type ProgramMetricKey,
  type ProgramMetricSeriesConfig,
} from '@/components/analytics/ProgramTrendExplorer';
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const TIMEFRAMES = [
  { id: '7d' as const, label: 'Last 7 days' },
  { id: '30d' as const, label: 'Last 30 days' },
  { id: '90d' as const, label: 'Last 90 days' },
];

type TimeframeId = (typeof TIMEFRAMES)[number]['id'];

const DAY_MS = 86400000;
const KPI_TILE = cn(
  'isolate flex min-h-[152px] min-w-0 flex-col overflow-hidden',
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
  'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
  'transition-[transform,border-color,box-shadow] duration-200',
  'motion-safe:hover:-translate-y-px',
  'hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
);

const SURFACE_PANEL = ENTERPRISE_SURFACE_PANEL;

const METRIC_KEYS = ['completion', 'velocity', 'quality', 'retention'] as const satisfies readonly ProgramMetricKey[];

function sessionScore(row: Record<string, unknown>): number | null {
  const scoreRaw = row.overall_score ?? row.score;
  return typeof scoreRaw === 'number' ? Math.round(scoreRaw) : null;
}

function sessionTimeMs(row: Record<string, unknown>): number | null {
  const dateRaw = String(row.completed_at ?? row.started_at ?? '');
  if (!dateRaw) return null;
  const t = new Date(dateRaw).getTime();
  return Number.isNaN(t) ? null : t;
}

function startOfLocalDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Sessions completed in [windowStart, now], grouped into buckets (practice volume vs program benchmark curve). */
function buildPracticeMomentumPoints(
  sessions: Record<string, unknown>[],
  tf: TimeframeId,
): ModulesCompletedPoint[] {
  const now = Date.now();
  const windowMs = tf === '7d' ? 7 * DAY_MS : tf === '30d' ? 30 * DAY_MS : 90 * DAY_MS;
  const windowStart = now - windowMs;

  const inWin = sessions.filter((row) => {
    const t = sessionTimeMs(row);
    return t != null && t >= windowStart && t <= now;
  });

  const evenTarget = Math.max(1, Math.ceil(inWin.length / Math.max(1, tf === '7d' ? 7 : 4)));

  if (tf === '7d') {
    const dayStarts: number[] = [];
    for (let i = 6; i >= 0; i--) {
      dayStarts.push(startOfLocalDay(now - i * DAY_MS));
    }
    return dayStarts.map((start, idx) => {
      const end = idx < 6 ? dayStarts[idx + 1]! : now + 1;
      const count = inWin.filter((row) => {
        const t = sessionTimeMs(row);
        return t != null && t >= start && t < end;
      }).length;
      const label = new Date(start).toLocaleDateString(undefined, { weekday: 'short' });
      return {
        label,
        completed: count,
        benchmark: evenTarget,
        byRep: [{ name: 'You', modules: count }],
      };
    });
  }

  const buckets = 4;
  const bucketMs = windowMs / buckets;
  const out: ModulesCompletedPoint[] = [];
  for (let i = 0; i < buckets; i++) {
    const start = windowStart + i * bucketMs;
    const end = i === buckets - 1 ? now + 1 : windowStart + (i + 1) * bucketMs;
    const count = inWin.filter((row) => {
      const t = sessionTimeMs(row)!;
      return t >= start && t < end;
    }).length;
    const label = new Date(end - 1).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    out.push({
      label,
      completed: count,
      benchmark: evenTarget,
      byRep: [{ name: 'You', modules: count }],
    });
  }
  return out;
}

function practiceVolumeToGroupedData(rows: { label: string; sessions: number; target: number }[]): GroupedBarChartDataPoint[] {
  return rows.map((r) => ({
    key: r.label,
    data: [
      { key: 'Sessions', data: r.sessions },
      { key: 'Target', data: r.target },
    ],
  }));
}

/** Rolling buckets aligned to selected timeframe for “practice vs target”. */
function buildPracticeVsTargetRows(sessions: Record<string, unknown>[], tf: TimeframeId) {
  const now = Date.now();
  if (tf === '7d') {
    const rows: { label: string; sessions: number; target: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const start = startOfLocalDay(now - i * DAY_MS);
      const end = i > 0 ? startOfLocalDay(now - (i - 1) * DAY_MS) : now + 1;
      const count = sessions.filter((row) => {
        const t = sessionTimeMs(row);
        return t != null && t >= start && t < end;
      }).length;
      const label = new Date(start).toLocaleDateString(undefined, { weekday: 'narrow' });
      rows.push({ label, sessions: count, target: 1 });
    }
    const avg = rows.reduce((s, r) => s + r.sessions, 0) / rows.length;
    const target = Math.max(1, Math.ceil(avg * 1.05) || 1);
    return rows.map((r) => ({ ...r, target }));
  }

  const n = tf === '30d' ? 4 : 4;
  const windowMs = tf === '30d' ? 30 * DAY_MS : 90 * DAY_MS;
  const windowStart = now - windowMs;
  const bucketMs = windowMs / n;
  const rows: { label: string; sessions: number; target: number }[] = [];
  for (let i = 0; i < n; i++) {
    const start = windowStart + i * bucketMs;
    const end = i === n - 1 ? now + 1 : windowStart + (i + 1) * bucketMs;
    const count = sessions.filter((row) => {
      const t = sessionTimeMs(row);
      return t != null && t >= start && t < end;
    }).length;
    const label =
      tf === '30d'
        ? `W${i + 1}`
        : new Date(end - 1).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    rows.push({ label, sessions: count, target: 1 });
  }
  const avg = rows.reduce((s, r) => s + r.sessions, 0) / rows.length;
  const target = Math.max(1, Math.ceil(avg * 1.08) || 1);
  return rows.map((r) => ({ ...r, target }));
}

function normalizeMixPercents(rows: { name: string; value: number; fill: string }[]) {
  const sum = rows.reduce((a, b) => a + b.value, 0);
  if (sum === 0) return rows.map((r) => ({ ...r, value: 25 }));
  if (sum === 100) return rows;
  return rows.map((r) => ({ ...r, value: Math.round((r.value / sum) * 100) }));
}

function buildRepLearningMix(modules: ModuleSummary[], sessionCount: number) {
  const blockTicks = modules.reduce((s, m) => s + m.blocks_completed, 0);
  const quizWeight = modules.filter((m) => m.has_assessment_quiz).length;
  const milestoneWeight = modules.filter((m) => m.has_milestone_call).length;
  const raw = [
    { name: 'Course content', value: blockTicks + 2, fill: 'var(--blue)' },
    { name: 'AI practice', value: sessionCount * 4 + 2, fill: 'var(--g)' },
    {
      name: 'Checks & quizzes',
      value: quizWeight * 6 + 2,
      fill: 'color-mix(in oklab, var(--t2) 75%, var(--t1) 25%)',
    },
    { name: 'Milestone moments', value: milestoneWeight * 8 + 2, fill: 'var(--a)' },
  ];
  return normalizeMixPercents(raw);
}

function modulesToJourney(modules: ModuleSummary[], scoreFallback: number): CourseJourneyModule[] {
  const fb = Number.isFinite(scoreFallback) ? Math.round(scoreFallback) : 0;
  return [...modules]
    .sort((a, b) => a.order_index - b.order_index)
    .map((m) => {
      const pct =
        m.progress_status === 'completed'
          ? 100
          : m.blocks_total > 0
            ? Math.round((m.blocks_completed / m.blocks_total) * 100)
            : 0;
      const quiz = m.assessment_quiz_score;
      const avgScore = typeof quiz === 'number' && !Number.isNaN(quiz) ? Math.round(quiz) : fb;
      const friction =
        pct < 38 && m.order_index > 0 && m.progress_status !== 'completed' ? ('high' as const) : null;
      const estMin = Math.min(120, Math.max(6, Math.round(Math.max(1, m.blocks_total) * 4)));
      return {
        id: m.id,
        title: m.title,
        startPct: pct,
        avgMin: estMin,
        avgScore,
        friction,
        dropToNext: null,
      };
    });
}

function modulePulseStatus(m: ModuleSummary): 'on_track' | 'watch' | 'stalled' {
  if (m.progress_status === 'completed') return 'on_track';
  const pct =
    m.blocks_total > 0 ? Math.round((m.blocks_completed / m.blocks_total) * 100) : m.blocks_completed > 0 ? 50 : 0;
  if (pct === 0) return 'stalled';
  if (pct < 40) return 'watch';
  return 'on_track';
}

function statusDotClass(status: ReturnType<typeof modulePulseStatus>) {
  if (status === 'on_track') return 'bg-[color:var(--g)] shadow-[0_0_0_2px_color-mix(in_oklab,var(--g)_35%,transparent)]';
  if (status === 'watch') return 'bg-[color:var(--a)] shadow-[0_0_0_2px_color-mix(in_oklab,var(--a)_35%,transparent)]';
  return 'bg-[color:var(--r)] shadow-[0_0_0_2px_color-mix(in_oklab,var(--r)_35%,transparent)]';
}

function buildRepProgramTrends(params: {
  sessions: Record<string, unknown>[];
  coursePct: number;
  avgScore: number | null;
}): ProgramMetricSeriesConfig {
  const WEEK = 7 * DAY_MS;
  const now = Date.now();
  const labels: string[] = [];
  const velocity: number[] = [];
  const quality: number[] = [];
  const activePct: number[] = [];

  for (let i = 4; i >= 0; i--) {
    const end = now - i * WEEK;
    const start = end - WEEK;
    labels.push(new Date(end).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
    const slice = params.sessions.filter((row) => {
      const t = sessionTimeMs(row);
      return t != null && t >= start && t < end;
    });
    velocity.push(slice.length);
    const scored = slice.map(sessionScore).filter((x): x is number => x != null);
    quality.push(scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : params.avgScore ?? 0);
    activePct.push(slice.length > 0 ? Math.min(100, 35 + slice.length * 22) : 12);
  }

  const lastIdx = labels.length - 1;
  const completionPts = labels.map((label, idx) => ({
    label,
    v:
      idx === lastIdx
        ? Math.round(params.coursePct)
        : Math.round(params.coursePct * ((idx + 1) / labels.length)),
  }));

  return {
    completion: {
      label: 'Course completion %',
      suffix: '%',
      points: completionPts,
    },
    velocity: {
      label: 'Sessions / week',
      suffix: '',
      points: labels.map((label, idx) => ({ label, v: velocity[idx] ?? 0 })),
    },
    quality: {
      label: 'Avg session score',
      suffix: '',
      points: labels.map((label, idx) => ({ label, v: quality[idx] ?? 0 })),
    },
    retention: {
      label: 'Practice rhythm score',
      suffix: '%',
      points: labels.map((label, idx) => ({ label, v: activePct[idx] ?? 0 })),
    },
  };
}

export default function HatchLearnAnalyticsPage() {
  const { user, initialized } = useAuthStore();
  const [timeframe, setTimeframe] = useState<TimeframeId>('30d');
  const [programMetric, setProgramMetric] = useState<ProgramMetricKey>('velocity');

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

  const { data: allSessions = [], isPending: sessionsPending } = useQuery({
    queryKey: ['analytics-training-sessions', user?.id],
    queryFn: async ({ signal }) => {
      const res = await authFetch<unknown>('/api/training/sessions?limit=120', { signal });
      if (res.error || res.data == null) return [];
      return normalizeSessionsPayload(res.data);
    },
    enabled: Boolean(user?.id && initialized),
    staleTime: 60_000,
  });

  const g = dash?.gamification;
  const progress = progressResult?.data ?? null;
  const completed = progress?.completed_modules ?? 0;
  const totalMods = progress?.total_modules ?? 0;
  const coursePct =
    typeof progress?.progress_percent === 'number'
      ? Math.round(Math.max(0, Math.min(100, progress.progress_percent)))
      : totalMods > 0
        ? Math.round((completed / totalMods) * 100)
        : 0;

  const recent = Array.isArray(dash?.recent_sessions) ? dash.recent_sessions.slice(0, 8) : [];

  const momentumPoints = useMemo(
    () => buildPracticeMomentumPoints(allSessions, timeframe),
    [allSessions, timeframe],
  );

  const practiceGroupedBarData = useMemo(
    () => practiceVolumeToGroupedData(buildPracticeVsTargetRows(allSessions, timeframe)),
    [allSessions, timeframe],
  );

  const learningMixData = useMemo(
    () => buildRepLearningMix(progress?.modules ?? [], allSessions.length),
    [progress?.modules, allSessions.length],
  );

  const journeyModules = useMemo(
    () => modulesToJourney(progress?.modules ?? [], g?.average_score ?? 0),
    [progress?.modules, g?.average_score],
  );

  const programTrendSeries = useMemo(
    () =>
      buildRepProgramTrends({
        sessions: allSessions,
        coursePct,
        avgScore: g?.average_score != null ? Math.round(g.average_score) : null,
      }),
    [allSessions, coursePct, g?.average_score],
  );

  const xpPct =
    g != null && g.xp_to_next > 0 ? Math.min(100, Math.round((g.xp_in_level / g.xp_to_next) * 100)) : 0;

  const sortedModules = useMemo(
    () => [...(progress?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [progress?.modules],
  );

  const waiting = Boolean(user?.id && initialized) && (dashPending || progressPending);

  if (waiting) {
    return (
      <HatchLearnDashboardShell innerClassName="!max-w-none !px-0 pb-16 sm:!px-0 md:!px-0 lg:!px-0">
        <div className={cn(ENTERPRISE_PAGE_TYPOGRAPHY, ENTERPRISE_MAIN_SCROLL_CLASS)}>
          <Skeleton className="h-10 w-72" />
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-[152px] rounded-[12px]" />
            ))}
          </div>
          <Skeleton className="min-h-[320px] rounded-[12px]" />
          <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
            <Skeleton className="h-[420px] rounded-[12px] lg:col-span-4" />
            <Skeleton className="h-[420px] rounded-[12px] lg:col-span-8" />
          </div>
          <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
            <Skeleton className="h-[280px] rounded-[12px]" />
            <Skeleton className="h-[280px] rounded-[12px]" />
          </div>
        </div>
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell innerClassName="!max-w-none !px-0 pb-16 sm:!px-0 md:!px-0 lg:!px-0">
      <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
          <header className="flex flex-col gap-6 border-b border-[color:var(--line2)] pb-8 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--t2)]">
                Course & practice
              </p>
              <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                Your learning analytics
              </h1>
              <p className="max-w-xl text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
                Personal view of curriculum progress, AI practice rhythm, and score trends — aligned with how program
                admins read cohort analytics.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href="/hatch/learn"
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-semibold text-[color:var(--t1)]',
                    'transition-colors duration-200 hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
                  )}
                >
                  <GraduationCap className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                  Course overview
                  <ChevronRight className="size-3.5 text-[color:var(--t3)]" aria-hidden />
                </Link>
                <Link
                  href="/hatch/learn/leaderboard"
                  className="inline-flex h-9 items-center rounded-[10px] px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors duration-200 hover:bg-white/[0.05] hover:text-[color:var(--t1)]"
                >
                  Leaderboard
                </Link>
                <Link
                  href="/hatch/learn/history"
                  className="inline-flex h-9 items-center rounded-[10px] px-3 text-[12px] font-semibold text-[color:var(--t2)] transition-colors duration-200 hover:bg-white/[0.05] hover:text-[color:var(--t1)]"
                >
                  History
                </Link>
              </div>
            </div>
            <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 w-full min-w-[168px] justify-between rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[13px] font-medium text-[color:var(--t1)] shadow-none hover:bg-[color:color-mix(in_oklab,var(--s3)_50%,var(--s2)_50%)] sm:w-[188px]"
                    aria-label="Timeframe"
                  >
                    <span className="truncate">
                      {TIMEFRAMES.find((t) => t.id === timeframe)?.label ?? 'Timeframe'}
                    </span>
                    <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[188px]">
                  <DropdownMenuRadioGroup
                    value={timeframe}
                    onValueChange={(v) => setTimeframe(v as TimeframeId)}
                  >
                    {TIMEFRAMES.map((t) => (
                      <DropdownMenuRadioItem key={t.id} value={t.id}>
                        {t.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          <section aria-label="Summary metrics">
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
              {[
                {
                  name: 'Course progress',
                  value: `${coursePct}%`,
                  change: totalMods ? `${completed}/${totalMods} modules` : 'Not enrolled',
                  deltaClass: 'text-[color:var(--t2)]',
                  href: '/hatch/learn',
                  cta: 'Continue course',
                  Icon: Library,
                  iconShell: 'bg-violet-500/10 text-violet-200 ring-1 ring-inset ring-violet-500/25',
                },
                {
                  name: 'Practice sessions',
                  value: String(g?.total_sessions ?? 0),
                  change: `${allSessions.length} loaded`,
                  deltaClass: 'text-[color:var(--t3)]',
                  href: '/training',
                  cta: 'Practice hub',
                  Icon: Activity,
                  iconShell: 'bg-sky-500/10 text-sky-300 ring-1 ring-inset ring-sky-500/20',
                },
                {
                  name: 'Avg rubric score',
                  value: g?.average_score != null ? String(Math.round(g.average_score)) : '—',
                  change: g?.average_score != null ? 'Across scored sessions' : 'No scores yet',
                  deltaClass: 'text-[color:var(--t2)]',
                  href: '/hatch/learn/history',
                  cta: 'Review runs',
                  Icon: Award,
                  iconShell: 'bg-white/[0.06] text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]',
                },
                {
                  name: 'Rank & streak',
                  value: g?.rank != null ? `#${g.rank}` : '—',
                  change: `${g?.streak_current ?? 0}d streak · best ${g?.streak_longest ?? 0}`,
                  deltaClass: 'text-[color:var(--t2)]',
                  href: '/hatch/learn/leaderboard',
                  cta: 'Leaderboard',
                  Icon: Trophy,
                  iconShell: 'bg-orange-500/10 text-orange-200 ring-1 ring-inset ring-orange-400/25',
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

          <section aria-label="Practice momentum">
            <ModulesCompletedInteractiveCard
              surfaceClassName={SURFACE_PANEL}
              title="Practice momentum"
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              timeframeSubtitle={`Sessions logged in ${TIMEFRAMES.find((t) => t.id === timeframe)?.label.toLowerCase() ?? 'this period'}, compared to an even baseline.`}
              points={momentumPoints}
              primaryLabel="Your sessions"
              secondaryLabel="Even baseline"
              helperText="Hover a bucket for counts — taller stacks mean busier practice weeks."
            />
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
            <section className="lg:col-span-4" aria-label="Your progress pulse">
              <div className={cn(SURFACE_PANEL, 'flex h-full flex-col px-5 pb-5 pt-6 sm:px-6')}>
                <div className="mb-5 flex items-baseline justify-between gap-3 border-b border-[color:var(--line2)] pb-4">
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-semibold leading-tight text-[color:var(--t1)]">Your pulse</h2>
                    <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">Module-by-module completion signals</p>
                  </div>
                  <span className="shrink-0 text-[26px] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
                    {coursePct}%
                  </span>
                </div>
                <p className="mb-4 border-b border-[color:var(--line2)] pb-3 text-[12px] text-[color:var(--t2)]">
                  Based on blocks finished inside each module right now — not historical snapshots.
                </p>
                <ul className="divide-y divide-[color:color-mix(in_oklab,white_8%,transparent)]">
                  {sortedModules.length === 0 ? (
                    <li className="py-8 text-center text-[13px] text-[color:var(--t2)]">
                      Enroll in a course to populate this list.
                    </li>
                  ) : (
                    sortedModules.map((m) => {
                      const status = modulePulseStatus(m);
                      const pct =
                        m.progress_status === 'completed'
                          ? 100
                          : m.blocks_total > 0
                            ? Math.round((m.blocks_completed / m.blocks_total) * 100)
                            : 0;
                      const touched =
                        typeof m.last_touched_at === 'string'
                          ? new Date(m.last_touched_at).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })
                          : '—';
                      return (
                        <li key={m.id}>
                          <div className="flex w-full items-center gap-3 py-3 sm:px-1">
                            <span
                              className={cn('size-2 shrink-0 rounded-full', statusDotClass(status))}
                              title={status.replace('_', ' ')}
                              aria-hidden
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13px] font-medium text-[color:var(--t1)]">
                                {m.title}
                              </span>
                              <span className="mt-0.5 block text-[11px] text-[color:var(--t3)]">
                                Last touched {touched}
                              </span>
                            </span>
                            <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">
                              {pct}%
                            </span>
                          </div>
                        </li>
                      );
                    })
                  )}
                </ul>
              </div>
            </section>

            <section className="lg:col-span-8" aria-label="Module journey">
              {journeyModules.length ? (
                <CourseModuleJourneyCard
                  surfaceClassName={SURFACE_PANEL}
                  courseTitle={progress?.course_title ?? 'Your curriculum'}
                  overallCompletion={coursePct}
                  modules={journeyModules}
                  detailCaption="Your modules show completion share through blocks, estimated study effort, and quiz outcomes where recorded. Focus next on modules flagged as high friction."
                />
              ) : (
                <div
                  className={cn(
                    SURFACE_PANEL,
                    'flex min-h-[280px] flex-col items-center justify-center px-6 py-16 text-center',
                  )}
                >
                  <BookOpen className="mb-3 size-9 text-[color:var(--t3)]" aria-hidden />
                  <p className="max-w-md text-[14px] font-medium text-[color:var(--t1)]">No enrolled modules yet</p>
                  <p className="mt-2 max-w-md text-[13px] text-[color:var(--t2)]">
                    Once you start the course, your funnel-style breakdown appears here — same visualization admins use,
                    scoped to your progress.
                  </p>
                  <Link
                    href="/hatch/learn"
                    className="mt-5 inline-flex items-center gap-1 text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
                  >
                    Go to course <ChevronRight className="size-4" aria-hidden />
                  </Link>
                </div>
              )}
            </section>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
            <section aria-label="Learning activity mix">
              <div className={cn(SURFACE_PANEL, 'h-full px-5 pb-5 pt-6 sm:px-6')}>
                <div className="mb-5 space-y-1">
                  <h2 className="text-[15px] font-semibold leading-tight text-[color:var(--t1)]">Activity mix</h2>
                  <p className="text-[12px] text-[color:var(--t2)]">
                    Rough split inferred from blocks finished, sessions logged, and module milestones — useful for seeing
                    where your energy goes.
                  </p>
                </div>
                <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="h-[200px] w-full max-w-[220px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={learningMixData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={56}
                          outerRadius={80}
                          paddingAngle={2}
                          stroke="var(--s3)"
                          strokeWidth={1}
                        >
                          {learningMixData.map((entry) => (
                            <Cell key={entry.name} fill={entry.fill} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(v: number, name: string) => [`${v}%`, name]}
                          contentStyle={{
                            borderRadius: 10,
                            border: '1px solid var(--line2)',
                            background: 'var(--s2)',
                            fontSize: 12,
                            color: 'var(--t1)',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="w-full max-w-xs space-y-1">
                    {learningMixData.map((s) => (
                      <li
                        key={s.name}
                        className="flex items-center justify-between rounded-[10px] px-3 py-2 text-[13px] transition-colors duration-200 hover:bg-white/[0.04]"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.fill }} aria-hidden />
                          <span className="truncate text-[color:var(--t1)]">{s.name}</span>
                        </span>
                        <span className="shrink-0 tabular-nums text-[color:var(--t2)]">{s.value}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            <section aria-label="Practice volume vs target">
              <div className={cn(SURFACE_PANEL, 'h-full px-5 pb-5 pt-6 sm:px-6')}>
                <div className="mb-5 space-y-1">
                  <h2 className="text-[15px] font-semibold leading-tight text-[color:var(--t1)]">
                    Practice volume vs target
                  </h2>
                  <p className="text-[12px] text-[color:var(--t2)]">
                    Sessions in each bucket versus a gentle consistency target derived from your recent cadence.
                  </p>
                </div>
                <div className="w-full min-w-0">
                  {sessionsPending ? (
                    <Skeleton className="h-[240px] w-full rounded-lg" />
                  ) : (
                    <MultiSeriesBarBig
                      variant="workspace"
                      embedded
                      compact
                      groupedData={practiceGroupedBarData}
                      legendItems={[
                        { name: 'Sessions', color: '#60a5fa' },
                        { name: 'Target', color: 'rgba(148,163,184,0.65)' },
                      ]}
                      colorScheme={['#60a5fa', 'rgba(148,163,184,0.7)']}
                      timePeriodOptions={[]}
                    />
                  )}
                </div>
              </div>
            </section>
          </div>

          <section aria-label="Personal trend explorer">
            <ProgramTrendExplorer
              surfaceClassName={SURFACE_PANEL}
              memberScoped
              series={programTrendSeries}
              metricKeys={METRIC_KEYS}
              selected={programMetric}
              onSelect={setProgramMetric}
            />
          </section>

          {g != null && g.xp_to_next > 0 ? (
            <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-5 shadow-[0_2px_12px_rgba(0,0,0,0.22)]">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                    Level progress
                  </p>
                  <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                    <span className="font-semibold text-[color:var(--t1)]">{g.xp_in_level}</span> / {g.xp_to_next} XP to
                    level {g.level + 1}
                  </p>
                </div>
                <span className="text-[12px] tabular-nums text-[color:var(--t3)]">{xpPct}%</span>
              </div>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[color:var(--s2)] ring-1 ring-[color:var(--line2)]">
                <div
                  className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>
          ) : null}

          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-3 rounded-[12px]',
              'border border-dashed border-[color:color-mix(in_oklab,white_14%,var(--line2))]',
              'bg-[color:var(--s1)] px-5 py-4 text-[13px] text-[color:var(--t2)]',
            )}
          >
            <span className="inline-flex items-center gap-2">
              <BarChart2 className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
              Want skill-level breakdown? Managers open{' '}
              <span className="font-semibold text-[color:var(--t1)]">Skill radar</span> from the workspace analytics hub.
            </span>
            <Link
              href="/hatch/learn/history"
              className="inline-flex items-center gap-1.5 font-semibold text-[color:var(--t1)] underline-offset-4 hover:text-[color:var(--blue)] hover:underline"
            >
              Open session history
            </Link>
          </div>

          <div className="overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] shadow-[0_2px_12px_rgba(0,0,0,0.22)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line)] px-6 py-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                Recent practice
              </span>
              <Link
                href="/hatch/learn/history"
                className="text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
              >
                Full history
              </Link>
            </div>
            <div className="divide-y divide-[color:var(--line2)]">
              {recent.length === 0 ? (
                <p className="px-6 py-10 text-center text-[13px] text-[color:var(--t2)]">
                  No sessions yet. Start a module from the course map.
                </p>
              ) : (
                recent.map((row, idx) => {
                  const id = String(row.id ?? idx);
                  const title =
                    (typeof row.module_name === 'string' && row.module_name) ||
                    (typeof row.lead_name === 'string' && row.lead_name) ||
                    'Practice session';
                  const scoreRaw = row.overall_score ?? row.score;
                  const score = typeof scoreRaw === 'number' ? Math.round(scoreRaw) : null;
                  const dateRaw = String(row.completed_at ?? row.started_at ?? '');
                  const dateLabel = dateRaw
                    ? new Date(dateRaw).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                    : '—';
                  return (
                    <div key={id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">{title}</p>
                        <p className="text-[11px] text-[color:var(--t3)]">{dateLabel}</p>
                      </div>
                      <span
                        className={cn(
                          'text-[13px] font-bold tabular-nums',
                          score != null && score >= 80
                            ? 'text-emerald-400'
                            : score != null
                              ? 'text-[color:var(--t1)]'
                              : 'text-[color:var(--t3)]',
                        )}
                      >
                        {score != null ? `${score}` : '—'}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <DashboardAppFooter className="border-[color:var(--line2)] !bg-transparent px-0" />
        </div>
      </div>
    </HatchLearnDashboardShell>
  );
}
