'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, PlaySquare, ShieldCheck, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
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
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { ADMIN_EMPTY } from '@/components/analytics/adminPage/adminAnalyticsShared';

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
  const keys = new Set<string>();
  for (let t = startMs; t <= endMs; t += 86_400_000) {
    keys.add(weekKey(isoDateOnly(new Date(t))));
  }
  return [...keys].sort();
}

function weeklySessionTotals(
  points: { date: string; sessions?: number; call_count?: number }[],
): { label: string; sessions: number; weekIndex: number }[] {
  const buckets = new Map<string, number>();
  for (const pt of points) {
    const n = pt.sessions ?? pt.call_count ?? 0;
    if (n <= 0) continue;
    const key = weekKey(pt.date);
    buckets.set(key, (buckets.get(key) ?? 0) + n);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, sessions], i) => {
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
    <div className="flex h-2.5 min-w-[6rem] overflow-hidden rounded-full">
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
  const voiceQuery = useQuery({
    queryKey: ['admin-team-practice-voice', dateRange, repIds ? [...repIds].sort().join(',') : 'all'],
    queryFn: async () => {
      const res = await fetchVoiceLiveAnalytics(dateRange);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load practice volume');
      return res.data;
    },
    staleTime: 60_000,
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
    if (scopedHeatmap.length > 0) return moduleRowsFromHeatmap(scopedHeatmap).slice(0, 6);
    if (coursesSectionData) {
      return moduleRowsFromLessons(coursesSectionData.lessons.map((l) => mapLessonCardFromApi(l))).slice(0, 6);
    }
    return [];
  }, [scopedHeatmap, coursesSectionData]);

  const weeklyBars = useMemo(() => {
    const voiceSeries = (voiceQuery.data?.volume_over_time ?? []).map((p) => ({
      date: p.date,
      sessions: p.sessions,
    }));
    if (voiceSeries.length > 0) {
      return weeklySessionTotals(voiceSeries);
    }
    return weeklySessionTotals(trend?.series ?? []);
  }, [voiceQuery.data?.volume_over_time, trend?.series]);

  const totalWeeks = weeksInRange(dateRange).length;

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
      { label: `All ${totalWeeks || '…'} weeks`, count: allWeeks, pct: (allWeeks / max) * 100 },
      { label: '2 to 3 weeks', count: mid, pct: (mid / max) * 100 },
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
    priorDisplay: string;
    Icon: LucideIcon;
    iconShell: string;
    progress?: number;
  }[] => {
    return [
      {
        title: 'Practicing reps',
        valueDisplay: rosterTotal ? `${practicingNow} of ${rosterTotal}` : String(practicingNow),
        priorDisplay: compareOff
          ? 'Comparison off'
          : priorTrendVolume > 0
            ? `${priorTrendVolume} sessions prior period`
            : 'Reps with scored practice in range',
        Icon: Users,
        iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
        progress: rosterTotal > 0 ? Math.round((practicingNow / rosterTotal) * 100) : undefined,
      },
      {
        title: 'Completed sessions',
        valueDisplay: String(completedSessions),
        priorDisplay: compareOff
          ? 'Comparison off'
          : sessionDelta != null
            ? `${sessionDelta >= 0 ? '+' : ''}${sessionDelta} vs prior period`
            : analyticsRangeMetricsCaption(dateRange),
        Icon: PlaySquare,
        iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
      },
      {
        title: 'Assigned items completed',
        valueDisplay:
          trainingTotals.total > 0
            ? `${trainingTotals.completed} of ${trainingTotals.total}`
            : ADMIN_EMPTY,
        priorDisplay:
          trainingTotals.total > 0 ? `${trainingTotals.pct}% of assignments` : 'No assignments yet',
        Icon: ShieldCheck,
        iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
        progress: trainingTotals.total > 0 ? trainingTotals.pct : undefined,
      },
    ];
  }, [
    rosterTotal,
    practicingNow,
    priorTrendVolume,
    completedSessions,
    sessionDelta,
    dateRange,
    trainingTotals,
    compareOff,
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

  const loading = coursesLoading && !coursesSectionData && voiceQuery.isPending;

  if (loading) {
    return <RouteMorphLoading label="Loading practice and completion" variant="embedded" />;
  }

  return (
    <div className="space-y-6">
      <section aria-label="Practice and completion summary">
        <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {kpiCards.map((card, i) => (
            <WorkspaceKpiStatisticCard
              key={card.title}
              title={card.title}
              valueDisplay={card.valueDisplay}
              priorDisplay={card.priorDisplay}
              progress={card.progress}
              density="compact"
              headerIcon={card.Icon}
              headerIconShellClassName={card.iconShell}
              motionDelayMs={70 + i * 75}
            />
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-6">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5 lg:col-span-2')}>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Practice activity by week</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t2)]">Completed sessions</p>
          {weeklyBars.length === 0 ? (
            <p className="mt-8 text-sn-sm text-[color:var(--t2)]">No completed sessions in this period yet.</p>
          ) : (
            <>
              <div className="mt-4 h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyBars} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                    <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fill: 'var(--t3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: 'var(--t3)', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
                    <Tooltip
                      cursor={{ fill: 'color-mix(in oklab, var(--blue) 8%, transparent)' }}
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
                    <Bar dataKey="sessions" fill="var(--blue)" radius={[6, 6, 0, 0]} maxBarSize={48} label={{ position: 'insideTop', fill: '#fff', fontSize: 11, formatter: (v: number) => (v > 0 ? v : '') }} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
                {completedSessions} completed session{completedSessions === 1 ? '' : 's'} during{' '}
                {analyticsRangeMetricsCaption(dateRange).toLowerCase()}.
              </p>
            </>
          )}
        </section>

        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col p-4 sm:p-5')}>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Training completion</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t2)]">Assigned modules · current roster</p>
          {trainingTotals.total === 0 ? (
            <p className="mt-8 flex-1 text-sn-sm text-[color:var(--t2)]">No module assignments to show yet.</p>
          ) : (
            <>
              <div className="relative mx-auto mt-2 h-[180px] w-full max-w-[200px] flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="58%"
                      outerRadius="88%"
                      strokeWidth={0}
                      paddingAngle={2}
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color === 'var(--blue)' ? 'var(--blue)' : entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[clamp(1.5rem,3vw,1.85rem)] font-semibold tabular-nums text-[color:var(--t1)]">
                    {trainingTotals.pct}%
                  </span>
                </div>
              </div>
              <ul className="mt-3 space-y-1.5 text-sn-xs text-[color:var(--t2)]">
                <li className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[color:var(--blue)]" aria-hidden />
                    Completed
                  </span>
                  <span className="tabular-nums text-[color:var(--t1)]">{trainingTotals.completed}</span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[color:color-mix(in_oklab,var(--blue)_45%,var(--s2))]" aria-hidden />
                    In progress
                  </span>
                  <span className="tabular-nums text-[color:var(--t1)]">{trainingTotals.inProgress}</span>
                </li>
                <li className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[color:color-mix(in_oklab,var(--t3)_30%,var(--s2))]" aria-hidden />
                    Not started
                  </span>
                  <span className="tabular-nums text-[color:var(--t1)]">{trainingTotals.notStarted}</span>
                </li>
              </ul>
              <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
                {trainingTotals.total} items assigned{courseTitle ? ` · ${courseTitle}` : ''} for{' '}
                {analyticsRangeMetricsCaption(dateRange).toLowerCase()}.
              </p>
            </>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-6">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5 lg:col-span-2')}>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Where training slows down</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t2)]">Status of assigned modules</p>
          {moduleRows.length === 0 ? (
            <p className="mt-6 text-sn-sm text-[color:var(--t2)]">Publish lessons and enroll reps to see module status.</p>
          ) : (
            <>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[520px] text-sn-sm">
                  <thead>
                    <tr className="border-b border-[color:var(--line)] text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                      {['Module', 'Progress', 'Done', 'Active', 'Not started'].map((h) => (
                        <th key={h} className={cn('pb-2 pr-3 text-left font-semibold', h === 'Module' && 'min-w-[8rem]')}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {moduleRows.map((row) => (
                      <tr key={row.moduleId} className="border-b border-[color:var(--line)] last:border-0">
                        <td className="py-2.5 pr-3 font-medium text-[color:var(--t1)]">{row.title}</td>
                        <td className="py-2.5 pr-3">
                          <StackedModuleBar row={row} />
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums text-[color:var(--t1)]">{row.completed}</td>
                        <td className="py-2.5 pr-3 tabular-nums text-[color:var(--t1)]">{row.inProgress}</td>
                        <td className="py-2.5 tabular-nums text-[color:var(--t1)]">{row.notStarted}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
                {moduleRows.length} module{moduleRows.length === 1 ? '' : 's'} · {rosterTotal || ADMIN_EMPTY} rep
                assignments in view
              </p>
            </>
          )}
        </section>

        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 sm:p-5')}>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Practice consistency</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t2)]">Weeks with at least one completed session</p>
          <ul className="mt-4 space-y-3">
            {consistency.map((row) => (
              <li key={row.label}>
                <div className="mb-1 flex items-center justify-between gap-2 text-sn-xs">
                  <span className="text-[color:var(--t2)]">{row.label}</span>
                  <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                    {row.count} rep{row.count === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t3)_14%,transparent)]">
                  <div
                    className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500"
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="flex flex-col gap-3 border-t border-[color:var(--line2)] pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl text-sn-xs text-[color:var(--t2)]">
          Practice sessions and assigned training completion match the activity shown on each rep&apos;s progress page.
        </p>
        <Link
          href="/team"
          className="inline-flex items-center gap-1 text-sn-sm font-semibold text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
        >
          View training in My Team
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
