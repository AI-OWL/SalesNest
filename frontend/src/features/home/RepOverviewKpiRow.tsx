'use client';

import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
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
import {
  REP_OVERVIEW_KPI_CAPTION,
  REP_OVERVIEW_KPI_EYEBROW,
  REP_OVERVIEW_KPI_PILL,
  REP_OVERVIEW_KPI_STAT,
  REP_OVERVIEW_METRIC_MUTED,
  REP_OVERVIEW_SCORE_DENOM,
  REP_OVERVIEW_SCORE_VALUE,
} from '@/features/home/repHomePageChrome';

/** Product default until org-level weekly practice targets exist. Count is always real. */
export const DEFAULT_WEEKLY_PRACTICE_GOAL = 5;

const REP_KPI_TILE = cn(
  'flex min-h-[7.5rem] flex-col justify-between gap-2.5 rounded-[14px] border border-[color:var(--line2)]',
  'bg-[color:var(--s2)] p-4 shadow-[0_1px_2px_rgba(15,23,42,0.06),0_4px_16px_rgba(15,23,42,0.04)]',
  'dark:border-[color:var(--line)] dark:bg-[color:var(--s3)]',
);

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

function KpiTile({
  title,
  children,
  delayMs = 0,
  loading = false,
}: {
  title: string;
  children: React.ReactNode;
  delayMs?: number;
  loading?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  if (loading) {
    return (
      <div className={cn(REP_KPI_TILE, 'animate-pulse')} aria-busy="true">
        <div className="h-3.5 w-28 rounded bg-[color:var(--s4)]" />
        <div className="h-8 w-24 rounded-lg bg-[color:var(--s4)]" />
        <div className="h-3 w-full rounded bg-[color:var(--s4)]" />
      </div>
    );
  }
  return (
    <motion.article
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { type: 'spring', stiffness: 420, damping: 28, mass: 0.85, delay: delayMs / 1000 }
      }
      className={REP_KPI_TILE}
    >
      <h3 className={REP_OVERVIEW_KPI_EYEBROW}>{title}</h3>
      {children}
    </motion.article>
  );
}

function PracticeScoreValue({ value, muted }: { value: number; muted?: boolean }) {
  return (
    <span className="inline-flex items-baseline gap-0">
      <span className={cn(REP_OVERVIEW_SCORE_VALUE, muted && REP_OVERVIEW_METRIC_MUTED)}>{value}</span>
      <span className={REP_OVERVIEW_SCORE_DENOM}>/100</span>
    </span>
  );
}

function DeltaPill({
  label,
  tone,
}: {
  label: string;
  tone: 'up' | 'down' | 'muted';
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2.5 py-1 ring-1 ring-inset',
        REP_OVERVIEW_KPI_PILL,
        tone === 'up' && 'bg-[color:var(--gt)] text-[color:var(--g)] ring-[color:var(--gb)]',
        tone === 'down' && 'bg-[color:var(--rt)] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_30%,transparent)]',
        tone === 'muted' && 'bg-[color:var(--s4)] text-[color:var(--t3)] ring-[color:var(--line2)]',
      )}
    >
      {label}
    </span>
  );
}

function BlueProgressBar({ value, className }: { value: number; className?: string }) {
  const pct = Math.min(100, Math.max(0, value));
  return (
    <div
      className={cn(
        'h-2 w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s4))]',
        className,
      )}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
    </div>
  );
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

  const weeklyPct = Math.min(100, Math.round((weeklyGoal.rawCount / weeklyGoal.goal) * 100));

  const practiceDeltaPill = (() => {
    if (practiceScore.avg == null) return <DeltaPill tone="muted" label="No data" />;
    if (practiceScore.delta == null || practiceScore.delta === 0) {
      return <DeltaPill tone="muted" label="No change" />;
    }
    if (practiceScore.delta > 0) {
      return <DeltaPill tone="up" label={`Up ${practiceScore.delta} points`} />;
    }
    return <DeltaPill tone="down" label={`Down ${Math.abs(practiceScore.delta)} points`} />;
  })();

  return (
    <div className={cn('grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4', className)}>
      <KpiTile title="Practice score" delayMs={0} loading={loading}>
        <div className="flex flex-wrap items-baseline gap-2">
          <PracticeScoreValue
            value={practiceScore.avg != null ? practiceScore.avg : 0}
            muted={practiceScore.avg == null}
          />
          {practiceDeltaPill}
        </div>
        <p className={REP_OVERVIEW_KPI_CAPTION}>
          {practiceScore.count > 0
            ? `Last ${practiceScore.count} scored session${practiceScore.count === 1 ? '' : 's'}`
            : 'No scored sessions yet'}
        </p>
      </KpiTile>

      <KpiTile title="Weekly practice goal" delayMs={40} loading={loading}>
        <p className={REP_OVERVIEW_KPI_STAT}>
          {weeklyGoal.rawCount} of {weeklyGoal.goal}
        </p>
        <div className="flex items-center gap-2">
          <BlueProgressBar value={weeklyPct} className="min-w-0 flex-1" />
          <span className={cn('shrink-0 text-[color:var(--blue)]', REP_OVERVIEW_KPI_PILL)}>{weeklyPct}%</span>
        </div>
        <p className={REP_OVERVIEW_KPI_CAPTION}>
          {weeklyGoal.remaining > 0
            ? `${weeklyGoal.remaining} session${weeklyGoal.remaining === 1 ? '' : 's'} remaining`
            : weeklyGoal.rawCount > 0
              ? 'Weekly goal met'
              : 'No practice this week yet'}
        </p>
      </KpiTile>

      <KpiTile title="Current focus" delayMs={80} loading={loading || (skillQuery.isPending && !skillQuery.isError)}>
        <p
          className={cn(
            REP_OVERVIEW_KPI_STAT,
            !focus && REP_OVERVIEW_METRIC_MUTED,
          )}
        >
          {focus ? focus.label : 'None yet'}
        </p>
        <span
          className={cn(
            'inline-flex w-fit rounded-full px-2.5 py-0.5 ring-1 ring-inset',
            REP_OVERVIEW_KPI_PILL,
            focus
              ? 'bg-[color:var(--at)] text-[color:var(--a)] ring-[color:var(--ab)]'
              : 'bg-[color:var(--s4)] text-[color:var(--t3)] ring-[color:var(--line2)]',
          )}
        >
          {focus ? `${focus.value}/100` : '0/100'}
        </span>
        <p className={REP_OVERVIEW_KPI_CAPTION}>
          {focus
            ? 'Recommended skill to practice'
            : skillQuery.isPending
              ? 'Loading skills…'
              : 'Practice to unlock skill focus'}
        </p>
      </KpiTile>

      <KpiTile title="Training progress" delayMs={120} loading={loading}>
        <p
          className={cn(
            REP_OVERVIEW_KPI_STAT,
            training.total <= 0 && REP_OVERVIEW_METRIC_MUTED,
          )}
        >
          {training.total > 0 ? `${training.done} of ${training.total}` : '0 of 0'}
        </p>
        <BlueProgressBar value={training.total > 0 ? training.pct : 0} />
        <p className={REP_OVERVIEW_KPI_CAPTION}>
          {training.total > 0 ? training.caption : 'No active course yet'}
        </p>
      </KpiTile>
    </div>
  );
}
