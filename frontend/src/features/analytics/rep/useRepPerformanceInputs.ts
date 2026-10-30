'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { authFetch } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import type { GamificationSummary } from '@/features/gamification/api';
import type { SkillRadarData } from '@/components/analytics/SkillRadar';
import { normalizeSessionsPayload } from '@/features/training/fetchTrainingSessionsList';
import { plainSkillLabel, RADAR_SKILL_KEYS } from '@/features/analytics/rep/repAnalyticsCopy';
import { repAnalyticsQueryKey, repAnalyticsUrl } from '@/features/analytics/rep/repAnalyticsFetch';
import type { RepAnalyticsPanelInput } from '@/features/analytics/rep/repKpiPanels';
import {
  analyticsPriorRangeBounds,
  analyticsRangeBounds,
  analyticsRangeComparisonLead,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import {
  DAY_MS,
  buildPeriodScoreDelta,
  buildPracticeVolume,
  buildScoreTrendSeries,
  computeTotalMinutes,
  isCompletedSimulation,
  sessionScore,
  sessionsInRange,
  sessionTimeMs,
} from '@/features/analytics/rep/repSessionMetrics';

/** Same queries and math as the rep Analytics page, so both screens show identical numbers. */
export function useRepPerformanceInputs(dateRange: AnalyticsDateRange) {
  const { user, profile, initialized } = useAuthStore();
  const enabled = Boolean(user?.id && initialized);

  const { data: gamification = null } = useQuery({
    queryKey: ['gamification-me', user?.id],
    queryFn: async () => {
      const r = await authFetch<GamificationSummary>('/api/gamification/me');
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled,
    staleTime: 60_000,
    retry: 1,
  });

  const { data: allSessions = [], isPending: sessionsPending, isError: sessionsFailed } = useQuery({
    queryKey: ['analytics-training-sessions', user?.id],
    queryFn: async () => {
      const res = await authFetch<unknown>('/api/training/sessions?limit=200', { timeoutMs: 60_000 });
      if (res.error || res.data == null) throw new Error(res.error || 'Failed to load sessions');
      return normalizeSessionsPayload(res.data);
    },
    enabled,
    staleTime: 60_000,
    retry: 2,
  });

  const { data: skillRadarData } = useQuery({
    queryKey: repAnalyticsQueryKey('skill-radar', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>(repAnalyticsUrl('/api/analytics/skill-radar', dateRange));
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled,
    staleTime: 60_000,
  });

  const { data: trainingTimeData } = useQuery({
    queryKey: repAnalyticsQueryKey('training-time', user?.id, dateRange),
    queryFn: async () => {
      const r = await authFetch<{ total_minutes: number }>(
        repAnalyticsUrl('/api/analytics/total-training-time', dateRange),
      );
      if (r.error || !r.data) return null;
      return r.data;
    },
    enabled,
    staleTime: 60_000,
  });

  return useMemo(() => {
    const isAllTime = dateRange.mode === 'all';
    const bounds = analyticsRangeBounds(dateRange);
    const prior = analyticsPriorRangeBounds(dateRange);
    const comparisonLead = analyticsRangeComparisonLead(dateRange);

    const periodSessions = sessionsInRange(allSessions, bounds.startMs, bounds.endMs);
    const priorSessions = sessionsInRange(allSessions, prior.startMs, prior.endMs);
    const scored = periodSessions.map(sessionScore).filter((s): s is number => s !== null);
    const avgScore = scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;
    const scoreDelta = buildPeriodScoreDelta(allSessions, dateRange);
    const volume = buildPracticeVolume(allSessions, dateRange);
    const scoreTrend = buildScoreTrendSeries(allSessions, dateRange);

    const periodMinutes = trainingTimeData?.total_minutes ?? computeTotalMinutes(periodSessions);
    const priorMinutes = computeTotalMinutes(priorSessions);
    const minD = periodMinutes - priorMinutes;
    const minutesLabel =
      periodMinutes > 0
        ? periodMinutes >= 60
          ? `${Math.floor(periodMinutes / 60)}h ${periodMinutes % 60}m`
          : `${periodMinutes}m`
        : '0m';
    const minutesDeltaLabel = isAllTime
      ? 'Lifetime practice time'
      : minD === 0
        ? 'Same as prior period'
        : minD > 0
          ? `+${minD}m vs ${comparisonLead}`
          : `${minD}m vs ${comparisonLead}`;

    const times = allSessions.map(sessionTimeMs).filter((t): t is number => t != null);
    const daysSincePractice = times.length
      ? Math.max(0, Math.floor((Date.now() - Math.max(...times)) / DAY_MS))
      : null;

    const current = skillRadarData?.current;
    const skills = current
      ? RADAR_SKILL_KEYS.map((key) => ({
          label: plainSkillLabel(key),
          score: Number((current as unknown as Record<string, number>)[key] ?? 0),
        })).filter((row) => row.score > 0)
      : [];

    const repName =
      typeof profile?.full_name === 'string' && profile.full_name.trim() ? profile.full_name.trim() : 'You';

    const input: RepAnalyticsPanelInput = {
      repId: user?.id ?? 'self',
      repName,
      calls: periodSessions.filter(isCompletedSimulation).length,
      priorCalls: isAllTime ? null : priorSessions.filter(isCompletedSimulation).length,
      avgScore,
      priorAvgScore: isAllTime ? null : scoreDelta.lastAvg,
      minutes: periodMinutes,
      minutesLabel,
      minutesDeltaLabel,
      minutesDelta: isAllTime ? null : minD,
      rank: gamification?.rank ?? null,
      isAllTime,
      daysSincePractice,
      skills,
      volume: volume.map((p) => ({ label: p.label, value: p.count })),
      scores: scoreTrend.map((p) => ({ label: p.label, value: p.roll })),
    };

    const allTimeScores = buildScoreTrendSeries(allSessions, { mode: 'all' }).map((p) => ({
      label: p.label,
      value: p.roll,
    }));

    return {
      input,
      allTimeScores,
      gamification,
      sessionsPending,
      sessionsFailed,
      chartSessions: periodSessions.map((row) => ({ timeMs: sessionTimeMs(row), score: sessionScore(row) })),
    };
  }, [
    allSessions,
    dateRange,
    gamification,
    profile?.full_name,
    sessionsFailed,
    sessionsPending,
    skillRadarData,
    trainingTimeData,
    user?.id,
  ]);
}
