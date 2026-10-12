'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronRight,
  Zap,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { authFetch } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import type { WeeklyIntelligenceReport } from '@/components/analytics/WeeklyIntelligencePanel';
import type { SkillRadarData } from '@/components/analytics/SkillRadar';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { analyticsRangeLabel } from '@/lib/analytics/analyticsDateRange';
import { repAnalyticsQueryKey, repAnalyticsUrl } from './repAnalyticsFetch';
import { REP_HOME_PROGRAMS_PATH } from '@/features/home/repHomeProgramsConstants';
import {
  courseMapProgressToOverview,
  getProgress,
} from '@/features/hatch-learning/api';
import { resolveLearnerLessonProgressDisplay } from '@/features/home/repHomeLessonProgress';
import { AnalyticsNumberBreakdown } from '@/components/analytics/AnalyticsNumberBreakdown';
import { repSegmentColor } from '@/components/analytics/analyticsAccent';
import type { NumberBreakdown } from '@/components/analytics/numberBreakdown';
import { wording } from '@/lib/wording/wording';
import { RepCallQualityBoard } from './RepDetailedMetrics';
import { RepSkillMovement } from './RepPracticeInsights';
import { RepLiveCoachStrip } from './RepLiveCoachStrip';
import type { CallProfileData } from './RepVoiceAnalytics';
import {
  RepCourseAnalytics,
  type CourseAnalyticsSummary,
  type ConsistencyHeatmapData,
  type ModuleScoreItem,
} from './RepCourseAnalytics';
import {
  RepAnalyticsCardHeader,
  RepAnalyticsEmptyState,
  repAnalyticsCardSurface,
  scoreTextTone,
} from './RepAnalyticsCards';
import { REP_ANALYTICS_CARD_PAD } from './repAnalyticsUi';

// ─── Types ────────────────────────────────────────────────────────────────────

const SURFACE = repAnalyticsCardSurface;

const HEAT_LEVELS = [
  'bg-[color:var(--s4)]',
  'bg-[color:color-mix(in_oklab,var(--blue)_28%,var(--s4))]',
  'bg-[color:color-mix(in_oklab,var(--blue)_48%,var(--s4))]',
  'bg-[color:color-mix(in_oklab,var(--blue)_70%,var(--s4))]',
  'bg-[color:var(--blue)]',
];

export function ConsistencyHeatmapCard({
  data,
  loading,
  rangeLabel,
}: {
  data: ConsistencyHeatmapData | null;
  loading: boolean;
  rangeLabel?: string;
}) {
  const [hovered, setHovered] = useState<{ date: string; count: number } | null>(null);

  const cells = useMemo(() => {
    if (!data?.counts?.length) return [];
    const out: { count: number; date: string; wi: number; di: number }[] = [];
    for (let i = 0; i < data.counts.length; i += 7) {
      const wi = i / 7;
      for (let di = 0; di < 7; di++) {
        const idx = i + di;
        if (idx >= data.counts.length) break;
        out.push({
          count: data.counts[idx] ?? 0,
          date: data.dates[idx] ?? '',
          wi,
          di,
        });
      }
    }
    return out;
  }, [data]);

  const weeks = useMemo(() => {
    const map = new Map<number, typeof cells>();
    for (const c of cells) {
      const row = map.get(c.wi) ?? [];
      row.push(c);
      map.set(c.wi, row);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => row);
  }, [cells]);

  const totalSessions = data?.counts?.reduce((a, b) => a + b, 0) ?? 0;
  const activeDays = data?.counts?.filter((c) => c > 0).length ?? 0;

  if (loading) {
    return (
      <div className={cn(SURFACE, REP_ANALYTICS_CARD_PAD)}>
        <Skeleton className="mb-4 h-10 w-48 rounded bg-[color:var(--s2)]" />
        <Skeleton className="h-24 w-full rounded bg-[color:var(--s2)]" />
      </div>
    );
  }

  return (
    <div className={cn(SURFACE, REP_ANALYTICS_CARD_PAD)}>
      <RepAnalyticsCardHeader
        icon={Zap}
        iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
        title="Rep streak map"
        subtitle={
          rangeLabel
            ? `Days you practiced in ${rangeLabel.toLowerCase()}. Darker blue means a busier day.`
            : 'Days you practiced in your selected range. Darker blue means a busier day.'
        }
      />
      {weeks.length > 0 ? (
        <div className="space-y-3">
          {hovered ? (
            <p className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-3 py-2 text-sn-xs text-[color:var(--t1)]">
              <span className="font-semibold">
                {hovered.date
                  ? new Date(`${hovered.date}T12:00:00`).toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })
                  : 'Unknown day'}
              </span>
              {' · '}
              {hovered.count === 0
                ? 'No sessions'
                : `${hovered.count} session${hovered.count === 1 ? '' : 's'}`}
            </p>
          ) : (
            <p className="text-sn-xs text-[color:var(--t2)]">Hover any square for the day and session count.</p>
          )}
          <div className="flex gap-[3px] overflow-x-auto pb-1">
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-[3px]">
                {week.map((cell) => (
                  <button
                    key={`${wi}-${cell.di}`}
                    type="button"
                    className={cn(
                      'size-[11px] shrink-0 rounded-[2px] transition-transform hover:scale-125 focus:scale-125 focus:outline-none focus:ring-1 focus:ring-[color:var(--blue)]',
                      HEAT_LEVELS[Math.min(cell.count, 4)],
                    )}
                    onMouseEnter={() => setHovered({ date: cell.date, count: cell.count })}
                    onFocus={() => setHovered({ date: cell.date, count: cell.count })}
                    aria-label={`${cell.date}: ${cell.count} sessions`}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sn-xs text-[color:var(--t2)]">
            <span>
              <span className="font-semibold text-[color:var(--t1)]">{totalSessions}</span> sessions ·{' '}
              <span className="font-semibold text-[color:var(--t1)]">{activeDays}</span> active days
            </span>
            <div className="flex items-center gap-1">
              <span>Less</span>
              {HEAT_LEVELS.map((cls, i) => (
                <div key={i} className={cn('size-[9px] rounded-[2px]', cls)} />
              ))}
              <span>More</span>
            </div>
          </div>
        </div>
      ) : (
        <RepAnalyticsEmptyState message="No practice days yet." />
      )}
    </div>
  );
}

// ─── Module breakdown ─────────────────────────────────────────────────────────

export function ModuleBreakdownCard({
  modules,
  loading,
}: {
  modules: ModuleScoreItem[] | null;
  loading: boolean;
}) {
  const [openModule, setOpenModule] = useState<ModuleScoreItem | null>(null);
  if (loading) {
    return (
      <div className={cn(SURFACE, REP_ANALYTICS_CARD_PAD)}>
        <Skeleton className="mb-4 h-10 w-48 rounded bg-[color:var(--s2)]" />
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg bg-[color:var(--s2)]" />
          ))}
        </div>
      </div>
    );
  }

  const listed = modules ?? [];
  const scored = listed.filter((m) => {
    const hasBreakdown =
      m.breakdown.quiz_score != null ||
      m.breakdown.activity_score != null ||
      m.breakdown.voice_score != null;
    return hasBreakdown && m.score != null;
  });
  const rest = listed.filter((m) => !scored.includes(m) && m.status !== 'not_started');
  const shown = [...scored, ...rest].slice(0, 3);

  const panel = openModule ? moduleBreakdownPanel(openModule) : null;

  return (
    <div className={cn(SURFACE, REP_ANALYTICS_CARD_PAD)}>
      <RepAnalyticsCardHeader
        icon={BookOpen}
        iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
        title="Module scoreboard"
        subtitle="Quiz, activity, and voice marks per Hatch module. Open a module for the breakdown."
      />
      {shown.length > 0 ? (
        <div className="space-y-3">
          {shown.map((mod) => {
            const hasBreakdown =
              mod.breakdown.quiz_score != null ||
              mod.breakdown.activity_score != null ||
              mod.breakdown.voice_score != null;
            return (
              <button
                key={mod.label}
                type="button"
                onClick={() => { if (mod.score != null) setOpenModule(mod); }}
                className={cn(
                  'w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-3 text-left',
                  mod.score != null && 'transition-colors hover:border-[color:var(--t3)]',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-sn-sm font-semibold text-[color:var(--t1)]">{mod.label}</p>
                  <span className={cn('shrink-0 text-sn-sm font-bold tabular-nums', mod.score != null ? scoreTextTone(mod.score) : 'text-[color:var(--t3)]')}>
                    {mod.score ?? '—'}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {mod.breakdown.quiz_score != null ? (
                    <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]">
                      Quiz {mod.breakdown.quiz_score}
                    </span>
                  ) : null}
                  {mod.breakdown.activity_score != null ? (
                    <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]">
                      Activity {mod.breakdown.activity_score}
                    </span>
                  ) : null}
                  {mod.breakdown.voice_score != null ? (
                    <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]">
                      Voice {mod.breakdown.voice_score}
                    </span>
                  ) : null}
                  {!hasBreakdown ? (
                    <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]">
                      {mod.status === 'completed' ? 'Completed · no assessment score' : 'In progress'}
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
          <Link
            href={REP_HOME_PROGRAMS_PATH}
            className="inline-flex items-center gap-1 text-sn-xs font-semibold text-[color:var(--t1)] hover:underline"
          >
            Open course
            <ChevronRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      ) : (
        <RepAnalyticsEmptyState message="No course scores yet." />
      )}
      <AnalyticsNumberBreakdown open={panel != null} onClose={() => setOpenModule(null)} panel={panel} />
    </div>
  );
}

function moduleBreakdownPanel(mod: ModuleScoreItem): NumberBreakdown | null {
  if (mod.score == null) return null;
  const parts = [
    mod.breakdown.quiz_score != null ? { label: 'Quiz', value: mod.breakdown.quiz_score } : null,
    mod.breakdown.activity_score != null ? { label: 'Activity', value: mod.breakdown.activity_score } : null,
    mod.breakdown.voice_score != null ? { label: 'Voice', value: mod.breakdown.voice_score } : null,
  ].filter((part): part is { label: string; value: number } => part != null);
  const low = [...parts].sort((a, b) => a.value - b.value)[0];
  return {
    title: mod.label,
    accent: mod.score < 75 ? 'amber' : 'emerald',
    headline: `${Math.round(mod.score)}/100 ready for ${mod.label}`,
    comparison: low ? `${low.label} is the low mark at ${low.value}` : `Completed ${mod.label}`,
    outlook: [],
    outlookUnit: '',
    people: [{ id: mod.label, name: 'You', detail: `${Math.round(mod.score)}/100 on ${mod.label}` }],
    actions: [{ label: wording.rep.actions.assignedTraining, href: REP_HOME_PROGRAMS_PATH }],
    bottleneck: low && low.value < 75 ? `${low.label} on ${mod.label} is ${low.value}/100` : null,
    impact: mod.score < 75 ? `You are under 75 on ${mod.label}` : `You are at ${Math.round(mod.score)}/100 on ${mod.label}`,
    segments: parts.map((part, index) => ({
      label: part.label,
      value: part.value,
      max: 100,
      detail: `${part.value}/100`,
      color: repSegmentColor(index),
    })),
  };
}

// ─── Container with data fetching ─────────────────────────────────────────────

export function RepDeepAnalytics({
  userId,
  enabled,
  dateRange,
  view,
}: {
  userId: string | undefined;
  enabled: boolean;
  dateRange: AnalyticsDateRange;
  view: 'coach' | 'skills' | 'practice' | 'courses';
}) {
  const callsEnabled = Boolean(userId && enabled && view !== 'courses');
  const coursesEnabled = Boolean(userId && enabled && (view === 'courses' || view === 'practice'));

  const { data: callProfile } = useQuery({
    queryKey: repAnalyticsQueryKey('call-profile', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<CallProfileData>(repAnalyticsUrl('/api/analytics/call-profile', dateRange));
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: callsEnabled && view === 'coach',
    staleTime: 60_000,
  });

  const { data: heatmap, isLoading: heatmapPending } = useQuery({
    queryKey: repAnalyticsQueryKey('consistency-heatmap', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<ConsistencyHeatmapData>(
        repAnalyticsUrl('/api/analytics/consistency-heatmap', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: coursesEnabled,
    staleTime: 60_000,
  });

  const { data: courseAnalytics, isLoading: modulesPending } = useQuery({
    queryKey: ['module-scores', userId],
    queryFn: async () => {
      const r = await authFetch<CourseAnalyticsSummary & { modules: ModuleScoreItem[] }>(
        '/api/analytics/module-scores',
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: coursesEnabled,
    staleTime: 60_000,
  });
  const moduleScores = courseAnalytics?.modules ?? null;
  const { data: courseMapProgress, isLoading: courseProgressPending } = useQuery({
    queryKey: ['course-analytics-progress', userId, courseAnalytics?.enrollment_id],
    queryFn: async () => {
      const result = await getProgress({
        enrollmentId: courseAnalytics?.enrollment_id,
        view: 'course_map',
      });
      if (result.error || !result.data) return null;
      return courseMapProgressToOverview(result.data);
    },
    enabled: coursesEnabled && Boolean(courseAnalytics?.enrollment_id),
    staleTime: 60_000,
  });
  const courseSummary = useMemo(() => {
    if (!courseAnalytics) return null;
    if (!courseMapProgress || !courseAnalytics.course_id) return courseAnalytics;
    const lessonProgress = resolveLearnerLessonProgressDisplay({
      courseId: courseAnalytics.course_id,
      outlineModules: [],
      progressModules: courseMapProgress.modules,
      enrollmentStatus: courseMapProgress.status,
      completedAt: courseMapProgress.completed_at,
    });
    return {
      ...courseAnalytics,
      completed_modules: lessonProgress.completedModules,
      total_modules: lessonProgress.totalModules,
      progress_percent: lessonProgress.pct,
    };
  }, [courseAnalytics, courseMapProgress]);

  const { data: weeklyReport } = useQuery({
    queryKey: repAnalyticsQueryKey('weekly-intelligence', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<WeeklyIntelligenceReport>(
        repAnalyticsUrl('/api/analytics/weekly-intelligence', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: callsEnabled,
    staleTime: 5 * 60_000,
  });

  const { data: skillRadar } = useQuery({
    queryKey: repAnalyticsQueryKey('skill-radar', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>(repAnalyticsUrl('/api/analytics/skill-radar', dateRange));
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: callsEnabled,
    staleTime: 60_000,
  });

  const { data: frictionData } = useQuery({
    queryKey: repAnalyticsQueryKey('friction-objections', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ objections: { text: string; severity: string; frequency: number }[] }>(
        repAnalyticsUrl('/api/analytics/friction-objections', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data.objections ?? [];
    },
    enabled: callsEnabled && view === 'coach',
    staleTime: 60_000,
  });

  const { data: goldenData } = useQuery({
    queryKey: repAnalyticsQueryKey('golden-patterns', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ patterns: { title: string }[] }>(
        repAnalyticsUrl('/api/analytics/golden-patterns', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data.patterns ?? [];
    },
    enabled: callsEnabled && view === 'coach',
    staleTime: 60_000,
  });

  const rangeLabel = analyticsRangeLabel(dateRange);

  if (view === 'coach') {
    return (
      <section className="space-y-4">
        <RepLiveCoachStrip
          input={{
            skillRadar,
            weekly: weeklyReport,
            callProfile,
            objections: frictionData,
            strengths: goldenData,
          }}
        />
      </section>
    );
  }

  if (view === 'courses') {
    return (
      <div className="space-y-4">
        <RepCourseAnalytics
          modules={moduleScores}
          summary={courseSummary}
          loading={modulesPending || courseProgressPending}
        />
        <div>
          <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            Learning activity
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[color:var(--t1)]">
            Progress you can act on
          </h2>
        </div>
        <section aria-label="Consistency and modules" className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
          <ModuleBreakdownCard modules={moduleScores ?? null} loading={modulesPending} />
          <ConsistencyHeatmapCard data={heatmap ?? null} loading={heatmapPending} rangeLabel={rangeLabel} />
        </section>
      </div>
    );
  }

  if (view === 'skills') {
    return (
      <section aria-label="Skill movement and timing" className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
        <RepSkillMovement trends={weeklyReport?.skill_trends} />
        <RepCallQualityBoard weekly={weeklyReport} />
      </section>
    );
  }

  return (
    <section aria-label="Consistency and modules" className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
      <ConsistencyHeatmapCard data={heatmap ?? null} loading={heatmapPending} rangeLabel={rangeLabel} />
      <ModuleBreakdownCard modules={moduleScores ?? null} loading={modulesPending} />
    </section>
  );
}
