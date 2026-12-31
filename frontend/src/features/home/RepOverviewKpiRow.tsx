'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Crosshair, Target, TrendingUp } from 'lucide-react';
import { useRepHomeSessionsQuery } from '@/features/home/RepGrowthCards';
import { sessionDateMs, sessionScore } from '@/features/home/RepHomePracticeScoreCard';
import { getWeakestSkill } from '@/features/home/homeDashboardInsights';
import {
  REP_HOME_GC_MS,
  REP_HOME_ENROLLMENTS_STALE_MS,
  REP_HOME_STALE_MS,
  repHomeEnrolledCoursesQueryKey,
  repHomeProgressQueryKey,
} from '@/features/home/repHomeQueryKeys';
import { fetchRepHomeEnrolledCourses } from '@/features/home/repHomeEnrolledCourses';
import { fetchRepHomeLearnProgress, resolveRepHomeProgressEnrollmentId } from '@/features/home/repHomeQueries';
import { useAuthStore } from '@/store/authStore';
import { authFetch } from '@/lib/api/authFetch';
import type { SkillRadarData } from '@/components/analytics/SkillRadar';
import { repAnalyticsQueryKey, repAnalyticsUrl } from '@/features/analytics/rep/repAnalyticsFetch';
import {
  analyticsRangeMetricsCaption,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  OverviewKpiGoalTicks,
  OverviewKpiProgressTrack,
  OverviewKpiScoreBars,
  OverviewWeekGlanceCard,
  overviewKpiBarHeights,
  type OverviewKpiTone,
} from '@/components/workspace/OverviewWeekGlanceKpi';

/** Product default until org-level weekly practice targets exist. Count is always real. */
export const DEFAULT_WEEKLY_PRACTICE_GOAL = 5;

function startOfWeekMs(now: Date): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

function formatDueCaption(dueDate: string | null | undefined, remainingLessons: number): string {
  if (remainingLessons <= 0) return 'Course complete';
  if (!dueDate) {
    return remainingLessons === 1 ? '1 lesson remaining' : `${remainingLessons} lessons remaining`;
  }
  const ms = Date.parse(dueDate);
  if (!Number.isFinite(ms)) {
    return remainingLessons === 1 ? '1 lesson remaining' : `${remainingLessons} lessons remaining`;
  }
  const day = new Date(ms).toLocaleDateString(undefined, { weekday: 'long' });
  return remainingLessons === 1 ? `1 lesson due ${day}` : `${remainingLessons} lessons · due ${day}`;
}

export function RepOverviewKpiRow({
  dateRange,
  className,
}: {
  dateRange: AnalyticsDateRange;
  className?: string;
}) {
  const { user, initialized } = useAuthStore();
  const enabled = Boolean(user?.id && initialized);
  const sessionsQuery = useRepHomeSessionsQuery();

  const enrolledQuery = useQuery({
    queryKey: repHomeEnrolledCoursesQueryKey(user?.id),
    queryFn: fetchRepHomeEnrolledCourses,
    enabled,
    staleTime: REP_HOME_ENROLLMENTS_STALE_MS,
    gcTime: REP_HOME_GC_MS,
  });

  const enrollmentIds = useMemo(
    () =>
      (enrolledQuery.data ?? [])
        .map((row) => row.enrollmentId?.trim())
        .filter((id): id is string => Boolean(id)),
    [enrolledQuery.data],
  );

  const enrollmentId = useMemo(
    () => resolveRepHomeProgressEnrollmentId({ enrollmentIds, eventEnrollmentId: null, userId: user?.id }),
    [enrollmentIds, user?.id],
  );

  const progressQuery = useQuery({
    queryKey: repHomeProgressQueryKey(user?.id, enrollmentId),
    queryFn: () => fetchRepHomeLearnProgress(enrollmentId ? { enrollmentId } : undefined),
    enabled: Boolean(enabled && enrollmentId),
    staleTime: REP_HOME_STALE_MS,
    gcTime: REP_HOME_GC_MS,
  });

  const skillQuery = useQuery({
    queryKey: repAnalyticsQueryKey('skill-radar', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>(repAnalyticsUrl('/api/analytics/skill-radar', dateRange));
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled,
    staleTime: 60_000,
  });

  const practiceScore = useMemo(() => {
    const scored = (sessionsQuery.data ?? [])
      .map((row) => ({ score: sessionScore(row), ms: sessionDateMs(row) ?? 0 }))
      .filter((r): r is { score: number; ms: number } => r.score != null)
      .sort((a, b) => a.ms - b.ms);
    if (!scored.length) {
      return { avg: null as number | null, delta: null as number | null, count: 0, trend: [] as number[] };
    }
    const mean = (xs: number[]) => xs.reduce((s, n) => s + n, 0) / xs.length;
    const recent = scored.slice(-5).map((r) => r.score);
    const prior = scored.slice(-10, -5).map((r) => r.score);
    const avg = Math.round(mean(recent));
    const delta = prior.length ? Math.round(mean(recent) - mean(prior)) : null;
    const trend = scored.slice(-8).map((r) => r.score);
    return { avg, delta, count: recent.length, trend };
  }, [sessionsQuery.data]);

  const weeklyGoal = useMemo(() => {
    const start = startOfWeekMs(new Date());
    const count = (sessionsQuery.data ?? []).filter((row) => {
      const ms = sessionDateMs(row);
      return ms != null && ms >= start;
    }).length;
    const goal = DEFAULT_WEEKLY_PRACTICE_GOAL;
    const remaining = Math.max(0, goal - count);
    return { rawCount: count, goal, remaining };
  }, [sessionsQuery.data]);

  const focus = useMemo(() => getWeakestSkill(skillQuery.data?.current ?? null), [skillQuery.data]);

  const training = useMemo(() => {
    const learn = progressQuery.data;
    const done = learn?.completed_modules ?? 0;
    const total = learn?.total_modules ?? 0;
    const remaining = Math.max(0, total - done);
    return {
      done,
      total,
      caption: formatDueCaption(learn?.due_date, remaining),
      pct: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  }, [progressQuery.data]);

  const loading =
    (sessionsQuery.isPending && !sessionsQuery.isError) ||
    (enrolledQuery.isPending && !enrolledQuery.isError) ||
    Boolean(enabled && enrollmentId && progressQuery.isPending && !progressQuery.isError);

  const focusLoading = loading || (skillQuery.isPending && !skillQuery.isError);

  const practiceCaption =
    practiceScore.avg == null
      ? 'No scored sessions yet'
      : practiceScore.delta == null || practiceScore.delta === 0
        ? practiceScore.count === 1
          ? 'Last scored session'
          : `Last ${practiceScore.count} scored sessions`
        : practiceScore.delta > 0
          ? `Up ${practiceScore.delta} vs prior`
          : `Down ${Math.abs(practiceScore.delta)} vs prior`;

  const practiceScoreDelta =
    practiceScore.avg != null && practiceScore.delta != null && practiceScore.delta !== 0
      ? `${practiceScore.delta > 0 ? '+' : ''}${practiceScore.delta}`
      : undefined;

  const practiceScoreTone: OverviewKpiTone =
    practiceScore.delta == null || practiceScore.delta === 0
      ? 'neutral'
      : practiceScore.delta > 0
        ? 'up'
        : 'down';

  const practiceBarHeights = useMemo(
    () => overviewKpiBarHeights(practiceScore.trend),
    [practiceScore.trend],
  );

  const weeklyGoalTicks = Math.min(
    5,
    Math.max(0, Math.round((weeklyGoal.rawCount / weeklyGoal.goal) * 5)),
  );

  const weeklyCaption =
    weeklyGoal.remaining > 0
      ? `${weeklyGoal.remaining} session${weeklyGoal.remaining === 1 ? '' : 's'} remaining`
      : weeklyGoal.rawCount > 0
        ? 'Weekly goal met'
        : 'No practice this week yet';

  const focusCaption = focus
    ? focus.label
    : skillQuery.isPending
      ? 'Loading skills…'
      : 'Practice to unlock skill focus';

  const trainingCaption = training.total > 0 ? training.caption : 'No active course yet';

  const focusPct = focus?.value ?? 0;

  return (
    <section aria-label="This week at a glance" className={cn('flex min-w-0 flex-col gap-2.5', className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
          This week at a glance
        </p>
        <p className="text-sn-xs text-[color:var(--t3)]">
          {analyticsRangeMetricsCaption(dateRange)} · goal {DEFAULT_WEEKLY_PRACTICE_GOAL} sessions
        </p>
      </div>
      <div className="grid min-w-0 grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <OverviewWeekGlanceCard
          title="Practice score"
          valueMain={practiceScore.avg != null && practiceScore.avg > 0 ? String(practiceScore.avg) : '0'}
          valueSuffix="/100"
          valueAriaLabel={
            practiceScore.avg != null && practiceScore.avg > 0
              ? `${practiceScore.avg} out of 100`
              : '0 out of 100'
          }
          caption={practiceCaption}
          deltaDisplay={practiceScoreDelta}
          tone={practiceScoreTone}
          explain={{
            meaning: 'Your average score on recent scored practice sessions in the selected time range.',
          }}
          headerIcon={TrendingUp}
          headerIconShellClassName={REP_KPI_ICON_SHELL.emerald}
          loading={loading}
          visual={<OverviewKpiScoreBars heights={practiceBarHeights} />}
        />
        <OverviewWeekGlanceCard
          title="Weekly practice goal"
          valueMain={String(weeklyGoal.rawCount)}
          valueSuffix={`of ${weeklyGoal.goal}`}
          valueAriaLabel={`${weeklyGoal.rawCount} of ${weeklyGoal.goal}`}
          caption={weeklyCaption}
          explain={{
            meaning: `How many scored practice sessions you completed this week. The default goal is ${DEFAULT_WEEKLY_PRACTICE_GOAL} sessions.`,
          }}
          headerIcon={Target}
          headerIconShellClassName={REP_KPI_ICON_SHELL.sky}
          loading={loading}
          visual={<OverviewKpiGoalTicks filled={weeklyGoalTicks} />}
        />
        <OverviewWeekGlanceCard
          title="Current focus"
          valueMain={String(focusPct)}
          valueSuffix="/100"
          valueAriaLabel={`${focusPct} out of 100 on your lowest skill`}
          caption={focusCaption}
          explain={{
            meaning: 'The skill dimension that is currently lowest on your radar. Practice there for the fastest lift.',
          }}
          headerIcon={Crosshair}
          headerIconShellClassName={REP_KPI_ICON_SHELL.violet}
          loading={focusLoading}
          visual={<OverviewKpiProgressTrack pct={focusPct} />}
        />
        <OverviewWeekGlanceCard
          title="Training progress"
          valueMain={training.total > 0 ? String(training.done) : '0'}
          valueSuffix={training.total > 0 ? `of ${training.total}` : undefined}
          valueAriaLabel={
            training.total > 0 ? `${training.done} of ${training.total} modules` : '0 modules'
          }
          caption={trainingCaption}
          explain={{
            meaning: 'Modules you have completed in your active course versus the total assigned.',
          }}
          headerIcon={BookOpen}
          headerIconShellClassName={REP_KPI_ICON_SHELL.neutral}
          loading={loading}
          visual={<OverviewKpiProgressTrack pct={training.pct} />}
        />
      </div>
    </section>
  );
}