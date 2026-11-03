'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { authFetch } from '@/lib/api/authFetch';
import type { WeeklyIntelligenceReport } from '@/components/analytics/WeeklyIntelligencePanel';
import type { SkillRadarData } from '@/components/analytics/SkillRadar';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { repAnalyticsQueryKey, repAnalyticsUrl } from './repAnalyticsFetch';
import {
  courseMapProgressToOverview,
  getProgress,
} from '@/features/hatch-learning/api';
import { resolveLearnerLessonProgressDisplay } from '@/features/home/repHomeLessonProgress';
import { RepCallQualityBoard } from './RepDetailedMetrics';
import { RepSkillMovement } from './RepPracticeInsights';
import { RepLiveCoachStrip } from './RepLiveCoachStrip';
import type { CallProfileData } from './RepVoiceAnalytics';
import { RepVoiceDeliveryPractice } from './RepVoiceDeliveryPractice';
import {
  RepCourseAnalytics,
  type CourseAnalyticsSummary,
  type ConsistencyHeatmapData,
  type ModuleScoreItem,
} from './RepCourseAnalytics';
import type { CourseInsights } from './RepCourseInsightPanels';

export function RepDeepAnalytics({
  userId,
  enabled,
  dateRange,
  view,
  enrollmentId,
  enrollmentsReady,
  hasEnrollments,
}: {
  userId: string | undefined;
  enabled: boolean;
  dateRange: AnalyticsDateRange;
  view: 'coach' | 'skills' | 'practice' | 'courses';
  enrollmentId?: string | null;
  enrollmentsReady?: boolean;
  hasEnrollments?: boolean;
}) {
  const callsEnabled = Boolean(userId && enabled && view !== 'courses');
  const coursesEnabled = Boolean(userId && enabled && (view === 'courses' || view === 'practice'));
  const selectedEnrollmentId = enrollmentId ?? null;
  const scoresEnabled =
    coursesEnabled &&
    (Boolean(selectedEnrollmentId) || (enrollmentsReady === true && hasEnrollments !== true));

  const { data: callProfile, isPending: callProfilePending } = useQuery({
    queryKey: repAnalyticsQueryKey('call-profile', userId, dateRange),
    queryFn: async () => {
      const r = await authFetch<CallProfileData>(repAnalyticsUrl('/api/analytics/call-profile', dateRange));
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: callsEnabled && view === 'coach',
    staleTime: 60_000,
  });

  const { data: heatmap } = useQuery({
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

  const {
    data: courseAnalytics,
    isLoading: modulesPending,
    isError: modulesError,
    refetch: refetchModules,
  } = useQuery({
    queryKey: ['module-scores', userId, 'v2', selectedEnrollmentId],
    queryFn: async () => {
      const qs = selectedEnrollmentId
        ? `?enrollment_id=${encodeURIComponent(selectedEnrollmentId)}`
        : '';
      const r = await authFetch<CourseAnalyticsSummary & { modules: ModuleScoreItem[] }>(
        `/api/analytics/module-scores${qs}`,
      );
      if (r.error) throw new Error(r.error);
      return r.data ?? null;
    },
    enabled: scoresEnabled,
    staleTime: 15_000,
  });
  const { data: courseInsights } = useQuery({
    queryKey: ['course-insights', userId, selectedEnrollmentId, dateRange],
    queryFn: async () => {
      const path = selectedEnrollmentId
        ? `/api/analytics/course-insights?enrollment_id=${encodeURIComponent(selectedEnrollmentId)}`
        : '/api/analytics/course-insights';
      const r = await authFetch<CourseInsights>(repAnalyticsUrl(path, dateRange));
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled: scoresEnabled && view === 'courses',
    staleTime: 15_000,
  });
  const moduleScores = courseAnalytics?.modules ?? null;
  const { data: courseMapProgress } = useQuery({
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
    if (lessonProgress.totalModules <= 0) return courseAnalytics;
    return {
      ...courseAnalytics,
      completed_modules: lessonProgress.completedModules,
      total_modules: lessonProgress.totalModules,
      progress_percent: lessonProgress.modulePct,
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

  if (view === 'coach') {
    return (
      <section className="space-y-6">
        <RepLiveCoachStrip
          input={{
            skillRadar,
            weekly: weeklyReport,
            callProfile,
            objections: frictionData,
            strengths: goldenData,
          }}
        />
        <RepVoiceDeliveryPractice profile={callProfile} loading={callProfilePending} />
      </section>
    );
  }

  if (view === 'courses') {
    return (
      <RepCourseAnalytics
        modules={moduleScores}
        summary={courseSummary}
        heatmap={heatmap}
        progressModules={courseMapProgress?.modules}
        insights={courseInsights}
        loading={modulesPending || (view === 'courses' && !scoresEnabled)}
        error={modulesError}
        hasEnrollments={hasEnrollments}
        onRetry={() => {
          void refetchModules();
        }}
      />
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

  return null;
}
