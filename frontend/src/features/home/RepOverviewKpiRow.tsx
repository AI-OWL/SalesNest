'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, BookOpen, Focus, Target } from 'lucide-react';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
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
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';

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

/** Four overview KPIs from live sessions, skill radar, and course progress — no fabricated values. */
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
    if (!scored.length) return { avg: null as number | null, delta: null as number | null, count: 0 };
    const mean = (xs: number[]) => xs.reduce((s, n) => s + n, 0) / xs.length;
    const recent = scored.slice(-5).map((r) => r.score);
    const prior = scored.slice(-10, -5).map((r) => r.score);
    return {
      avg: Math.round(mean(recent)),
      delta: prior.length ? Math.round(mean(recent) - mean(prior)) : null,
      count: recent.length,
    };
  }, [sessionsQuery.data]);

  const weeklyGoal = useMemo(() => {
    const start = startOfWeekMs(new Date());
    const count = (sessionsQuery.data ?? []).filter((row) => {
      const ms = sessionDateMs(row);
      return ms != null && ms >= start;
    }).length;
    const goal = DEFAULT_WEEKLY_PRACTICE_GOAL;
    const remaining = Math.max(0, goal - count);
    return { count: Math.min(count, goal), rawCount: count, goal, remaining };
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
      pct: total > 0 ? Math.round((done / total) * 100) : 0,
      caption: formatDueCaption(learn?.due_date, remaining),
    };
  }, [progressQuery.data]);

  const loading =
    (sessionsQuery.isPending && !sessionsQuery.isError) ||
    Boolean(enabled && enrollmentId && progressQuery.isPending && !progressQuery.isError);

  return (
    <div className={cn('grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4', className)}>
      <WorkspaceKpiStatisticCard
        title="Practice score"
        valueDisplay={practiceScore.avg != null ? `${practiceScore.avg}/100` : '—'}
        deltaDisplay={
          practiceScore.delta != null && practiceScore.delta !== 0
            ? `${practiceScore.delta > 0 ? '+' : ''}${practiceScore.delta} points`
            : undefined
        }
        tone={
          practiceScore.delta == null || practiceScore.delta === 0
            ? 'neutral'
            : practiceScore.delta > 0
              ? 'up'
              : 'down'
        }
        priorDisplay={
          practiceScore.count > 0
            ? `Last ${practiceScore.count} scored session${practiceScore.count === 1 ? '' : 's'}`
            : 'No scored sessions yet'
        }
        headerIcon={Award}
        headerIconShellClassName={REP_KPI_ICON_SHELL.emerald}
        loading={loading}
        motionDelayMs={0}
        density="compact"
      />

      <WorkspaceKpiStatisticCard
        title="Weekly practice goal"
        valueDisplay={`${weeklyGoal.rawCount} of ${weeklyGoal.goal}`}
        priorDisplay={
          weeklyGoal.remaining > 0
            ? `${weeklyGoal.remaining} session${weeklyGoal.remaining === 1 ? '' : 's'} remaining`
            : weeklyGoal.rawCount > 0
              ? 'Weekly goal met'
              : 'No practice this week yet'
        }
        progress={Math.min(100, Math.round((weeklyGoal.rawCount / weeklyGoal.goal) * 100))}
        headerIcon={Target}
        headerIconShellClassName={REP_KPI_ICON_SHELL.sky}
        loading={loading}
        motionDelayMs={40}
        density="compact"
        explain={{
          meaning: `Target of ${DEFAULT_WEEKLY_PRACTICE_GOAL} practice sessions this week. Progress is counted from your completed sessions.`,
        }}
      />

      <WorkspaceKpiStatisticCard
        title="Current focus"
        valueDisplay={focus ? focus.label : '—'}
        deltaDisplay={focus ? `${focus.value}/100` : undefined}
        tone="neutral"
        priorDisplay={
          focus
            ? 'Recommended skill to practice'
            : skillQuery.isPending
              ? 'Loading skills…'
              : 'Practice to unlock skill focus'
        }
        headerIcon={Focus}
        headerIconShellClassName={REP_KPI_ICON_SHELL.amber}
        loading={loading || (skillQuery.isPending && !skillQuery.isError)}
        motionDelayMs={80}
        density="compact"
      />

      <WorkspaceKpiStatisticCard
        title="Training progress"
        valueDisplay={training.total > 0 ? `${training.done} of ${training.total}` : '—'}
        priorDisplay={training.total > 0 ? training.caption : 'No active course yet'}
        progress={training.total > 0 ? training.pct : undefined}
        headerIcon={BookOpen}
        headerIconShellClassName={REP_KPI_ICON_SHELL.violet}
        loading={loading}
        motionDelayMs={120}
        density="compact"
      />
    </div>
  );
}
