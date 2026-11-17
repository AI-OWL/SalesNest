'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useReducedMotion } from 'framer-motion';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Check, Info, Play, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { Skeleton } from '@/components/analytics/ui/Skeleton';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { ScrollPop } from '@/components/ui/scroll-pop';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  analyticsRangeBounds,
  analyticsRangeMetricsCaption,
  isoDateOnly,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import {
  fetchVoiceLiveAnalytics,
  type CoursesSectionPayload,
  type HatchTeamHeatmapCell,
  type TeamResultsPersonRow,
  type TeamResultsTrendPayload,
} from '@/features/hatch-admin/api';
import {
  mapCourseSummaryFromApi,
  mapLessonCardFromApi,
} from '@/lib/analytics/mapAdminAnalyticsApi';
import { STANDARD_NEW_HIRE_MODULE_COUNT } from '@/lib/library/newHireCourseWizard';

/** Canonical Sales Ramp order — used to sort “Where training slows down” toward the 13-module curriculum. */
const STANDARD_MODULE_ORDER = [
  'company information',
  'your role and impact',
  'understanding your icp',
  'your pitch',
  'discovery',
  'presenting solutions',
  'objection handling',
  'your close',
  'leaving a voicemail',
  'follow-up',
  'mindset and performance',
  'advanced sales conversations',
  'live readiness',
] as const;

function normalizeModuleTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/^company dna\b/, 'company information')
    .replace(/:\s*overview$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function standardModuleRank(title: string): number {
  const key = normalizeModuleTitle(title);
  const idx = STANDARD_MODULE_ORDER.findIndex(
    (t) => key === t || key.startsWith(t) || t.startsWith(key),
  );
  return idx >= 0 ? idx : 1000;
}

function weekKey(isoDay: string): string {
  const d = new Date(`${isoDay}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDay;
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return isoDateOnly(d);
}

function weeksInRange(range: AnalyticsDateRange): string[] {
  const { startMs, endMs } = analyticsRangeBounds(range);
  // ponytail: cap the walk so "all time" (epoch start) cannot freeze the tab. Last ~17 weeks is enough for this chart.
  const maxSpan = 120 * 86_400_000;
  const from = endMs - startMs > maxSpan ? endMs - maxSpan : startMs;
  const keys = new Set<string>();
  for (let t = from; t <= endMs; t += 86_400_000) {
    keys.add(weekKey(isoDateOnly(new Date(t))));
  }
  return [...keys].sort();
}

function weeklySessionTotals(
  points: { date: string; sessions?: number; call_count?: number }[],
  weekKeys: string[],
): { label: string; shortLabel: string; sessions: number; weekIndex: number }[] {
  const keys = weekKeys.length
    ? weekKeys
    : [...new Set(points.map((pt) => weekKey(pt.date)))].sort();
  const buckets = new Map(keys.map((key) => [key, 0]));
  for (const pt of points) {
    const key = weekKey(pt.date);
    if (!buckets.has(key)) continue;
    buckets.set(key, (buckets.get(key) ?? 0) + Math.max(0, pt.sessions ?? pt.call_count ?? 0));
  }
  return [...buckets.entries()].map(([date, sessions], i) => {
    const d = new Date(`${date}T12:00:00`);
    return {
      label: `Week ${i + 1}`,
      shortLabel: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      sessions,
      weekIndex: i + 1,
    };
  });
}

type ModuleBreakdownRow = {
  moduleId: string;
  title: string;
  completed: number;
  inProgress: number;
  notStarted: number;
  total: number;
};

function moduleRowsFromHeatmap(cells: HatchTeamHeatmapCell[]): ModuleBreakdownRow[] {
  const map = new Map<string, ModuleBreakdownRow>();
  for (const c of cells) {
    let row = map.get(c.module_id);
    if (!row) {
      row = {
        moduleId: c.module_id,
        title: c.module_title || 'Module',
        completed: 0,
        inProgress: 0,
        notStarted: 0,
        total: 0,
      };
      map.set(c.module_id, row);
    }
    row.total += 1;
    if (c.status === 'completed' || c.status === 'graduated') row.completed += 1;
    else if (c.status === 'in_progress') row.inProgress += 1;
    else row.notStarted += 1;
  }
  return [...map.values()].sort((a, b) => {
    const stuck = b.notStarted + b.inProgress - (a.notStarted + a.inProgress);
    return stuck || a.title.localeCompare(b.title);
  });
}

function moduleRowsFromLessons(
  lessons: ReturnType<typeof mapLessonCardFromApi>[],
): ModuleBreakdownRow[] {
  return lessons.map((l) => {
    const notStarted = Math.max(0, l.assigned - l.passed - l.inProgress);
    return {
      moduleId: l.moduleId,
      title: l.title,
      completed: l.passed,
      inProgress: l.inProgress,
      notStarted,
      total: l.assigned,
    };
  });
}

function StackedModuleBar({ row }: { row: ModuleBreakdownRow }) {
  if (row.total <= 0) {
    return <div className="h-2.5 rounded-full bg-[color:var(--s3)]" />;
  }
  const parts: { n: number; className: string }[] = [
    { n: row.completed, className: 'bg-[color:var(--blue)]' },
    { n: row.inProgress, className: 'bg-[color:color-mix(in_oklab,var(--blue)_42%,var(--s2))]' },
    { n: row.notStarted, className: 'bg-[color:color-mix(in_oklab,var(--t3)_28%,var(--s2))]' },
  ].filter((p) => p.n > 0);
  return (
    <div className="flex h-3 min-w-[6rem] overflow-hidden rounded-full">
      {parts.map((p, i) => (
        <div
          key={i}
          style={{ width: `${(p.n / row.total) * 100}%` }}
          className={cn('h-full', p.className)}
        />
      ))}
    </div>
  );
}

export type AdminTeamPracticeTabProps = {
  dateRange: AnalyticsDateRange;
  teamId?: string;
  repIds: Set<string> | null;
  teamRosterSize: number;
  trend: TeamResultsTrendPayload | undefined;
  priorTrendVolume: number;
  compareOff?: boolean;
  people: TeamResultsPersonRow[];
  coursesSectionData: CoursesSectionPayload | null;
  coursesLoading?: boolean;
  heatmap: HatchTeamHeatmapCell[];
};

export function AdminTeamPracticeTab({
  dateRange,
  teamId,
  repIds,
  teamRosterSize,
  trend,
  priorTrendVolume,
  people,
  coursesSectionData,
  coursesLoading,
  heatmap,
  compareOff = false,
}: AdminTeamPracticeTabProps) {
  const voiceScopeId = teamId && teamId !== 'all' ? teamId : undefined;
  const voiceQuery = useQuery({
    queryKey: ['admin-team-practice-voice', dateRange, teamId ?? 'all'],
    queryFn: async () => {
      const res = await fetchVoiceLiveAnalytics(dateRange, voiceScopeId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load practice volume');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const scopedHeatmap = useMemo(() => {
    if (!repIds) return heatmap;
    return heatmap.filter((c) => repIds.has(c.user_id));
  }, [heatmap, repIds]);

  const voiceReps = useMemo(() => {
    const rows = voiceQuery.data?.per_rep ?? [];
    if (!repIds) return rows;
    return rows.filter((r) => repIds.has(r.user_id));
  }, [voiceQuery.data?.per_rep, repIds]);

  const rosterTotal = teamRosterSize > 0 ? teamRosterSize : people.length;

  const practicingNow = useMemo(
    () => people.filter((p) => p.practice_call_count > 0).length,
    [people],
  );


  const completedSessions = trend?.current_call_volume ?? voiceQuery.data?.completed_sessions ?? 0;
  const sessionPrior = trend?.prior_call_volume ?? null;
  const sessionDelta =
    sessionPrior != null ? completedSessions - sessionPrior : null;

  const trainingTotals = useMemo(() => {
    if (scopedHeatmap.length > 0) {
      let completed = 0;
      let inProgress = 0;
      let notStarted = 0;
      for (const c of scopedHeatmap) {
        if (c.status === 'completed' || c.status === 'graduated') completed += 1;
        else if (c.status === 'in_progress') inProgress += 1;
        else notStarted += 1;
      }
      const total = completed + inProgress + notStarted;
      const pct = total ? Math.round((completed / total) * 100) : 0;
      return { completed, inProgress, notStarted, total, pct };
    }
    if (coursesSectionData) {
      const lessons = coursesSectionData.lessons.map((l) => mapLessonCardFromApi(l));
      const completed = lessons.reduce((s, l) => s + l.passed, 0);
      const inProgress = lessons.reduce((s, l) => s + l.inProgress, 0);
      const totalAssigned = lessons.reduce((s, l) => s + l.assigned, 0);
      const notStarted = Math.max(0, totalAssigned - completed - inProgress);
      const total = totalAssigned || completed + inProgress + notStarted;
      const pct = total ? Math.round((completed / total) * 100) : 0;
      return { completed, inProgress, notStarted, total, pct };
    }
    return { completed: 0, inProgress: 0, notStarted: 0, total: 0, pct: 0 };
  }, [scopedHeatmap, coursesSectionData]);

  const moduleRows = useMemo(() => {
    // Prefer course lesson cards (Sales Ramp modules) over raw heatmap cells, which can mix DNA areas.
    const fromLessons = coursesSectionData?.lessons?.length
      ? moduleRowsFromLessons(coursesSectionData.lessons.map((l) => mapLessonCardFromApi(l)))
      : [];
    const fromHeatmap =
      scopedHeatmap.length > 0 ? moduleRowsFromHeatmap(scopedHeatmap) : [];
    const rows = fromLessons.length > 0 ? fromLessons : fromHeatmap;
    return [...rows]
      .sort((a, b) => {
        const rank = standardModuleRank(a.title) - standardModuleRank(b.title);
        if (rank !== 0) return rank;
        const stuck = b.notStarted + b.inProgress - (a.notStarted + a.inProgress);
        return stuck || a.title.localeCompare(b.title);
      })
      .slice(0, STANDARD_NEW_HIRE_MODULE_COUNT);
  }, [scopedHeatmap, coursesSectionData]);

  const weekKeys = useMemo(() => weeksInRange(dateRange), [dateRange]);

  const weeklyBars = useMemo(() => {
    const voiceSeries = (voiceQuery.data?.volume_over_time ?? []).map((p) => ({
      date: p.date,
      sessions: p.sessions,
    }));
    const points =
      voiceSeries.length > 0
        ? voiceSeries
        : (trend?.series ?? []).map((p) => ({ date: p.date, call_count: p.call_count }));
    return weeklySessionTotals(points, weekKeys);
  }, [voiceQuery.data?.volume_over_time, trend?.series, weekKeys]);

  const totalWeeks = weekKeys.length;
  const sessionsInView = weeklyBars.reduce((sum, row) => sum + row.sessions, 0);

  const consistency = useMemo(() => {
    let allWeeks = 0;
    let mid = 0;
    let one = 0;
    let none = 0;
    const reps = voiceReps.length > 0 ? voiceReps : null;
    if (reps) {
      for (const rep of reps) {
        const activeWeeks = new Set<string>();
        for (const pt of rep.volume_over_time ?? []) {
          if ((pt.sessions ?? 0) > 0) activeWeeks.add(weekKey(pt.date));
        }
        const w = activeWeeks.size;
        if (w === 0) none += 1;
        else if (totalWeeks > 0 && w >= totalWeeks) allWeeks += 1;
        else if (w >= 2) mid += 1;
        else one += 1;
      }
    } else {
      for (const p of people) {
        if (p.practice_call_count <= 0) none += 1;
        else if (p.practice_call_count >= Math.max(2, totalWeeks)) allWeeks += 1;
        else if (p.practice_call_count >= 2) mid += 1;
        else one += 1;
      }
    }
    const max = Math.max(1, allWeeks, mid, one, none);
    return [
      { label: totalWeeks > 0 ? `All ${totalWeeks} weeks` : 'All weeks', count: allWeeks, pct: (allWeeks / max) * 100 },
      { label: '2–3 weeks', count: mid, pct: (mid / max) * 100 },
      { label: '1 week', count: one, pct: (one / max) * 100 },
      { label: 'No practice', count: none, pct: (none / max) * 100 },
    ];
  }, [voiceReps, people, totalWeeks]);

  const courseTitle = useMemo(() => {
    if (!coursesSectionData) return null;
    return mapCourseSummaryFromApi(coursesSectionData.summary).courseTitle;
  }, [coursesSectionData]);

  const kpiCards = useMemo((): {
    title: string;
    valueDisplay: string;
    priorDisplay?: string;
    deltaDisplay?: string;
    tone?: 'up' | 'down' | 'neutral';
    Icon: LucideIcon;
    iconShell: string;
  }[] => {
    const sessionTone =
      sessionDelta == null || sessionDelta === 0 ? 'neutral' : sessionDelta > 0 ? 'up' : 'down';
    return [
      {
        title: 'Practicing reps',
        valueDisplay: rosterTotal ? `${practicingNow} of ${rosterTotal}` : String(practicingNow),
        Icon: Users,
        iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
      },
      {
        title: 'Completed sessions',
        valueDisplay: String(completedSessions),
        deltaDisplay:
          !compareOff && sessionDelta != null && sessionDelta !== 0
            ? `${sessionDelta > 0 ? '+' : ''}${sessionDelta}`
            : undefined,
        tone: compareOff ? 'neutral' : sessionTone,
        priorDisplay:
          !compareOff && sessionDelta == null && priorTrendVolume > 0
            ? `${priorTrendVolume} sessions in the prior period`
            : undefined,
        Icon: Play,
        iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
      },
      {
        title: 'Assigned items completed',
        valueDisplay:
          trainingTotals.total > 0
            ? `${trainingTotals.completed} of ${trainingTotals.total} · ${trainingTotals.pct}%`
            : '—',
        Icon: Check,
        iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
      },
    ];
  }, [
    rosterTotal,
    practicingNow,
    completedSessions,
    sessionDelta,
    trainingTotals,
    compareOff,
    priorTrendVolume,
  ]);

  const donutData = useMemo(
    () =>
      [
        { name: 'Completed', value: trainingTotals.completed, color: 'var(--blue)' },
        { name: 'In progress', value: trainingTotals.inProgress, color: 'color-mix(in oklab, var(--blue) 45%, var(--s2))' },
        { name: 'Not started', value: trainingTotals.notStarted, color: 'color-mix(in oklab, var(--t3) 30%, var(--s2))' },
      ].filter((d) => d.value > 0),
    [trainingTotals],
  );

  const refreshing = voiceQuery.isFetching && Boolean(voiceQuery.data);
  const reduceMotion = useReducedMotion() ?? false;
  const chartPending = voiceQuery.isPending && !voiceQuery.data && sessionsInView === 0;
  const donutPending = coursesLoading && !coursesSectionData && scopedHeatmap.length === 0 && trainingTotals.total === 0;
  const showBootSkeleton = chartPending && people.length === 0 && trainingTotals.total === 0;

  if (showBootSkeleton) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading practice and completion">
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'grid grid-cols-1 overflow-hidden sm:grid-cols-3')}>
          {Array.from({ length: 3 }, (_, i) => (
            <div
              key={i}
              className={cn('space-y-3 p-5', i > 0 && 'border-t border-[color:var(--line2)] sm:border-l sm:border-t-0')}
            >
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-8 w-24" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-[14px] lg:col-span-2" />
          <Skeleton className="h-72 rounded-[14px]" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-[14px] lg:col-span-2" />
          <Skeleton className="h-64 rounded-[14px]" />
        </div>
      </div>
    );
  }

  return (
    <div className={cn('space-y-4 transition-opacity duration-200', refreshing && 'opacity-[0.88]')}>
      <section aria-label="Practice and completion summary" className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
        <div className="grid grid-cols-1 sm:grid-cols-3">
          {kpiCards.map((card, i) => (
            <div
              key={card.title}
              className={cn(
                i > 0 && 'border-t border-[color:var(--line2)] sm:border-l sm:border-t-0',
              )}
            >
              <WorkspaceKpiStatisticCard
                title={card.title}
                valueDisplay={card.valueDisplay}
                priorDisplay={card.priorDisplay}
                deltaDisplay={card.deltaDisplay}
                tone={card.tone}
                density="compact"
                embedded
                headerIcon={card.Icon}
                headerIconShellClassName={card.iconShell}
                motionDelayMs={70 + i * 75}
              />
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ScrollPop delayMs={0} className="h-full min-w-0 lg:col-span-2">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'h-full p-5')}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Practice activity by week</h2>
            <span className="inline-flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
              <span className="size-2.5 rounded-sm bg-[color:var(--blue)]" aria-hidden />
              Completed practice sessions
            </span>
          </div>
          {chartPending ? (
            <Skeleton className="mt-4 h-[240px] w-full rounded-lg" />
          ) : sessionsInView === 0 ? (
            <p className="mt-8 text-sn-sm text-[color:var(--t2)]">No completed sessions in this period yet.</p>
          ) : (
            <>
              <div className="mt-4 flex h-[240px] gap-1">
                <span className="flex items-center text-[10px] leading-none text-[color:var(--t3)] [writing-mode:vertical-rl] rotate-180">
                  Completed sessions
                </span>
                <div className="min-w-0 flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyBars} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                      <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 3" />
                      <XAxis dataKey="label" tick={{ fill: 'var(--t3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: 'var(--t3)', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
                      <Tooltip
                        cursor={false}
                        contentStyle={{
                          background: 'var(--s2)',
                          border: '1px solid var(--line2)',
                          borderRadius: 10,
                          fontSize: 12,
                        }}
                        formatter={(v: number) => [v, 'Sessions']}
                        labelFormatter={(_, payload) => {
                          const row = payload?.[0]?.payload as { shortLabel?: string; label?: string } | undefined;
                          return row?.shortLabel ?? row?.label ?? '';
                        }}
                      />
                      <Bar
                        dataKey="sessions"
                        fill="var(--blue)"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={56}
                        isAnimationActive={!reduceMotion}
                      >
                        <LabelList
                          dataKey="sessions"
                          position="insideTop"
                          offset={10}
                          formatter={(value: unknown) => (Number(value) > 0 ? String(value) : '')}
                          style={{ fill: 'white', fontSize: 12, fontWeight: 600 }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
                {completedSessions} completed session{completedSessions === 1 ? '' : 's'} during{' '}
                {analyticsRangeMetricsCaption(dateRange).toLowerCase()}.
              </p>
            </>
          )}
        </section>
        </ScrollPop>

        <ScrollPop delayMs={70} className="h-full min-w-0">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'flex h-full flex-col p-5')}>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Training completion</h2>
          {donutPending ? (
            <Skeleton className="mx-auto mt-6 h-[168px] w-[168px] rounded-full" />
          ) : trainingTotals.total === 0 ? (
            <p className="mt-8 flex-1 text-sn-sm text-[color:var(--t2)]">No module assignments to show yet.</p>
          ) : (
            <>
              <div className="mt-3 flex flex-1 flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-center sm:gap-6">
                <div className="relative h-[168px] w-[168px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius="62%"
                        outerRadius="88%"
                        strokeWidth={0}
                        paddingAngle={donutData.length > 1 ? 2 : 0}
                        isAnimationActive={!reduceMotion}
                      >
                        {donutData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="text-[clamp(1.65rem,3vw,2.15rem)] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
                      {trainingTotals.pct}%
                    </span>
                  </div>
                </div>
                <ul className="w-full min-w-[9.5rem] space-y-2.5 text-sn-sm text-[color:var(--t2)] sm:w-auto">
                  <li className="flex items-center justify-between gap-6">
                    <span className="inline-flex items-center gap-2">
                      <span className="size-2.5 rounded-full bg-[color:var(--blue)]" aria-hidden />
                      Completed
                    </span>
                    <span className="font-medium tabular-nums text-[color:var(--t1)]">{trainingTotals.completed}</span>
                  </li>
                  <li className="flex items-center justify-between gap-6">
                    <span className="inline-flex items-center gap-2">
                      <span className="size-2.5 rounded-full bg-[color:color-mix(in_oklab,var(--blue)_45%,var(--s2))]" aria-hidden />
                      In progress
                    </span>
                    <span className="font-medium tabular-nums text-[color:var(--t1)]">{trainingTotals.inProgress}</span>
                  </li>
                  <li className="flex items-center justify-between gap-6">
                    <span className="inline-flex items-center gap-2">
                      <span className="size-2.5 rounded-full bg-[color:color-mix(in_oklab,var(--t3)_30%,var(--s2))]" aria-hidden />
                      Not started
                    </span>
                    <span className="font-medium tabular-nums text-[color:var(--t1)]">{trainingTotals.notStarted}</span>
                  </li>
                </ul>
              </div>
              <p className="mt-4 text-sn-xs text-[color:var(--t3)]">
                {trainingTotals.total} items assigned{courseTitle ? ` · ${courseTitle}` : ''} for{' '}
                {analyticsRangeMetricsCaption(dateRange).toLowerCase()}.
              </p>
            </>
          )}
        </section>
        </ScrollPop>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ScrollPop delayMs={80} className="h-full min-w-0 lg:col-span-2">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'h-full p-5')}>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Where training slows down</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t2)]">Status of assigned modules</p>
          {moduleRows.length === 0 ? (
            <p className="mt-6 text-sn-sm text-[color:var(--t2)]">Publish lessons and enroll reps to see module status.</p>
          ) : (
            <>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[520px] text-sn-sm">
                  <thead>
                    <tr className="border-b border-[color:var(--line)] text-sn-xs font-medium text-[color:var(--t3)]">
                      <th className="pb-2 pr-3 text-left font-medium">Module</th>
                      <th className="w-[36%] pb-2 pr-4" aria-hidden="true" />
                      <th className="pb-2 pr-3 text-right font-medium">Completed</th>
                      <th className="pb-2 pr-3 text-right font-medium">In progress</th>
                      <th className="pb-2 text-right font-medium">Not started</th>
                    </tr>
                  </thead>
                  <tbody>
                    {moduleRows.map((row) => (
                      <tr key={row.moduleId} className="border-b border-[color:var(--line)] last:border-0">
                        <td className="py-3 pr-3 font-medium text-[color:var(--t1)]">{row.title}</td>
                        <td
                          className="w-[36%] py-3 pr-4"
                          aria-label={`Progress: ${row.completed} completed, ${row.inProgress} in progress, ${row.notStarted} not started`}
                        >
                          <StackedModuleBar row={row} />
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums text-[color:var(--t1)]">{row.completed}</td>
                        <td className="py-3 pr-3 text-right tabular-nums text-[color:var(--t1)]">{row.inProgress}</td>
                        <td className="py-3 text-right tabular-nums text-[color:var(--t1)]">{row.notStarted}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
                {moduleRows.length} module{moduleRows.length === 1 ? '' : 's'}
                {rosterTotal ? ` · ${rosterTotal} rep assignment${rosterTotal === 1 ? '' : 's'} in view` : ''}
              </p>
            </>
          )}
        </section>
        </ScrollPop>

        <ScrollPop delayMs={140} className="h-full min-w-0">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'h-full p-5')}>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Practice consistency</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t2)]">Weeks with at least one completed session</p>
          <ul className="mt-5 space-y-3.5">
            {consistency.map((row) => (
              <li
                key={row.label}
                className="grid grid-cols-[minmax(5.75rem,7.5rem)_minmax(0,1fr)_auto] items-center gap-3"
              >
                <span className="text-sn-sm text-[color:var(--t2)]">{row.label}</span>
                <div className="h-2.5 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t3)_14%,transparent)]">
                  <div
                    className={cn(
                      'h-full rounded-full bg-[color:var(--blue)]',
                      !reduceMotion && 'transition-[width] duration-500 motion-reduce:transition-none',
                    )}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
                <span className="text-sn-sm font-medium tabular-nums text-[color:var(--t1)]">
                  {row.count} rep{row.count === 1 ? '' : 's'}
                </span>
              </li>
            ))}
          </ul>
        </section>
        </ScrollPop>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="inline-flex max-w-xl items-start gap-2 text-sn-xs text-[color:var(--t2)]">
          <Info className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
          Practice sessions and assigned training completion match the activity shown on each rep&apos;s progress page.
        </p>
        <Link
          href="/team"
          className="inline-flex items-center gap-1 rounded-md text-sn-sm font-semibold text-[color:var(--blue)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
        >
          View training in My Team
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
