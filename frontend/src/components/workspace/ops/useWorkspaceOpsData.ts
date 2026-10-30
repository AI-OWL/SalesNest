'use client';

import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import {
  fetchCrmIntegrationsAnalytics,
  fetchVoiceLiveAnalytics,
  type EnhancedDashboardData,
  type HatchRepProgressRow,
  type VoiceLiveAnalyticsPayload,
} from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import { fetchBillingSubscription, type BillingSubscription } from '@/features/billing/api';
import { listUnifiedSessions, type UnifiedSession } from '@/features/call-capture/sessionsApi';
import { listDrops, newsPage, type Drop, type NewsItem } from '@/features/deal-feed/api';
import {
  buildTrainingProgressReps,
  groupTrainingProgressByStage,
  TEAM_TRAINING_PROGRESS_LABELS,
  TEAM_TRAINING_PROGRESS_STAGES,
  type TeamTrainingProgressStage,
  type TrainingProgressRep,
} from '@/features/team/teamTrainingProgress';
import { formatLastPracticed } from '@/features/team/useTeamRepMetrics';
import { aggregateModuleThroughput } from '@/features/hatch-admin/components/overview/hatchOverviewDerived';
import {
  analyticsRangeQueryKey,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { buildScoreBands, type VoiceScoreBand } from '@/lib/analytics/voiceAnalyticsDerived';
import { normalizePlanId } from '@/config/stripe-config';

export type { VoiceScoreBand };

const WEEK_RANGE: AnalyticsDateRange = { mode: 'preset', days: 7 };
const VOICE_STORAGE_PREFIX = 'sn:ops-voice:v1:';
const SECONDARY_IDLE_MS = 1_200;

function readVoiceCache(key: string): VoiceLiveAnalyticsPayload | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = sessionStorage.getItem(`${VOICE_STORAGE_PREFIX}${key}`);
    if (!raw) return undefined;
    return JSON.parse(raw) as VoiceLiveAnalyticsPayload;
  } catch {
    return undefined;
  }
}

function writeVoiceCache(key: string, data: VoiceLiveAnalyticsPayload) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(`${VOICE_STORAGE_PREFIX}${key}`, JSON.stringify(data));
  } catch {
    /* quota */
  }
}

export type OpsGapSource = 'Practice' | 'Call capture' | 'CRM';

export type OpsSkillGap = {
  id: string;
  label: string;
  repsAffected: number;
  source: OpsGapSource;
  avgScore: number | null;
  sampleCount: number;
};

export type OpsCourseCard = {
  id: string;
  title: string;
  repsAssigned: number;
  completionPct: number;
  passRate: number | null;
  href: string;
};

export type OpsModuleCallout = {
  id: string;
  title: string;
  passRate: number;
  href: string;
};

export type OpsPulseRow = {
  userId: string;
  name: string;
  stage: TeamTrainingProgressStage;
  stageLabel: string;
  lastPracticed: string;
  averageScore: number | null;
  /** Oldest → newest score samples for a 7-day sparkline; empty when unknown. */
  trend7d: number[];
};

export type OpsActivityItem = {
  id: string;
  type: string;
  title: string;
  body?: string;
  created_at: string;
  action_url?: string;
  is_read: boolean;
};

function meterPct(used: number, included: number | null | undefined): number | null {
  if (included == null || included <= 0) return null;
  return Math.min(100, Math.round((used / included) * 100));
}

function scoreTrendFromVolume(
  volume: { date: string; avg_score: number | null }[] | undefined,
): number[] {
  if (!volume?.length) return [];
  const last7 = volume.slice(-7);
  return last7
    .map((p) => (typeof p.avg_score === 'number' && Number.isFinite(p.avg_score) ? p.avg_score : null))
    .filter((n): n is number => n != null);
}

function practicedThisWeekCount(voice: VoiceLiveAnalyticsPayload | undefined): number {
  if (!voice) return 0;
  const fromSummary = voice.summary?.active_reps;
  if (typeof fromSummary === 'number' && fromSummary >= 0) return fromSummary;
  return (voice.per_rep ?? []).filter((r) => (r.session_count ?? 0) > 0).length;
}

/** Instant estimate from progress rows while voice-live is still in flight. */
function practicedFromProgress(reps: TrainingProgressRep[], days = 7): number {
  const cutoff = Date.now() - days * 86_400_000;
  return reps.filter((r) => {
    if (!r.lastActiveAt) return false;
    const t = new Date(r.lastActiveAt).getTime();
    return Number.isFinite(t) && t >= cutoff;
  }).length;
}

function priorScoreDelta(voice: VoiceLiveAnalyticsPayload | undefined): number | null {
  const series = voice?.score_trend_over_time ?? voice?.volume_over_time ?? [];
  const scored = series.filter((p) => typeof p.avg_score === 'number' && Number.isFinite(p.avg_score));
  if (scored.length < 2) return null;
  const mid = Math.floor(scored.length / 2);
  const first = scored.slice(0, mid);
  const second = scored.slice(mid);
  const avg = (rows: typeof scored) =>
    rows.reduce((s, r) => s + (r.avg_score as number), 0) / rows.length;
  if (!first.length || !second.length) return null;
  return Math.round(avg(second) - avg(first));
}

/** Derive training fallback cards from data already on the workspace (no network). */
export function buildOpsTrainingFallback(
  teamAnalytics: TeamAnalyticsLite,
  dashboard: EnhancedDashboardData,
): { courses: OpsCourseCard[]; lowPassModules: OpsModuleCallout[] } {
  return groupCoursesFromHeatmap(teamAnalytics, dashboard);
}

function groupCoursesFromHeatmap(
  teamAnalytics: TeamAnalyticsLite,
  dashboard: EnhancedDashboardData,
): { courses: OpsCourseCard[]; lowPassModules: OpsModuleCallout[] } {
  const heat = teamAnalytics?.heatmap;
  const modules = aggregateModuleThroughput(heat, { limit: Number.POSITIVE_INFINITY });
  const byCourse = new Map<
    string,
    {
      title: string;
      assigned: number;
      completed: number;
      passed: number;
      courseId: string | null;
    }
  >();

  for (const m of modules) {
    const key = m.courseId || m.courseTitle || m.moduleId;
    const cur = byCourse.get(key) ?? {
      title: m.courseTitle || dashboard.course_summary?.title?.trim() || 'Course',
      assigned: 0,
      completed: 0,
      passed: 0,
      courseId: m.courseId ?? null,
    };
    cur.assigned = Math.max(cur.assigned, m.assignedCount);
    cur.completed += m.completedCount;
    cur.passed += m.passedCount;
    if (m.courseTitle) cur.title = m.courseTitle;
    byCourse.set(key, cur);
  }

  const courses: OpsCourseCard[] = [...byCourse.entries()]
    .map(([key, c]) => {
      const completionPct =
        c.assigned > 0 ? Math.round((c.completed / Math.max(c.assigned, 1)) * 100) : 0;
      const passRate =
        c.completed > 0 ? Math.round((c.passed / c.completed) * 100) : null;
      const id = c.courseId || key;
      return {
        id,
        title: c.title,
        repsAssigned: c.assigned,
        completionPct: Math.min(100, completionPct),
        passRate,
        href: c.courseId ? `/library/courses/${c.courseId}` : '/library?tab=courses',
      };
    })
    .sort((a, b) => b.repsAssigned - a.repsAssigned)
    .slice(0, 5);

  const lowPassModules: OpsModuleCallout[] = modules
    .filter((m) => m.passRate != null && m.completedCount > 0)
    .map((m) => ({
      id: m.moduleId,
      title: m.title,
      passRate: m.passRate as number,
      href: m.courseId ? `/library/courses/${m.courseId}` : '/library?tab=courses',
    }))
    .sort((a, b) => a.passRate - b.passRate)
    .slice(0, 3);

  return { courses, lowPassModules };
}

function buildGaps(
  voice: VoiceLiveAnalyticsPayload | undefined,
  crmObjections: { text: string; scenario_exists: boolean }[] | undefined,
): OpsSkillGap[] {
  const gaps: OpsSkillGap[] = [];

  const skillCommand = voice?.coaching_command?.skill_command ?? [];
  if (skillCommand.length) {
    for (const s of skillCommand.slice(0, 8)) {
      gaps.push({
        id: `practice-${s.label}`,
        label: s.label,
        repsAffected: s.weak_rep_count || s.reps?.length || 0,
        source: 'Practice',
        avgScore: s.avg_score,
        sampleCount: s.sample_count,
      });
    }
  } else {
    for (const g of (voice?.skill_gaps ?? []).slice(0, 8)) {
      gaps.push({
        id: `practice-${g.label}`,
        label: g.label,
        repsAffected: g.sample_count > 0 ? Math.max(1, Math.round(g.sample_count / 2)) : 0,
        source: 'Practice',
        avgScore: g.avg_score,
        sampleCount: g.sample_count,
      });
    }
  }

  const unhandled = (crmObjections ?? []).filter((o) => !o.scenario_exists).slice(0, 8);
  for (const o of unhandled) {
    if (gaps.length >= 12) break;
    gaps.push({
      id: `crm-${o.text.slice(0, 40)}`,
      label: o.text,
      repsAffected: 0,
      source: 'CRM',
      avgScore: null,
      sampleCount: 0,
    });
  }

  return gaps.slice(0, 12);
}

export function useWorkspaceOpsData({
  dateRange,
  dashboard,
  cc,
  teamAnalytics,
  enrolledProgressReps,
  remoteEnabled = true,
}: {
  dateRange: AnalyticsDateRange;
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  /** When false, skip network (for panels that only need heatmap-derived cards). */
  remoteEnabled?: boolean;
}) {
  const getToken = useAuthStore((s) => s.getToken);
  const rangeKey = analyticsRangeQueryKey(dateRange);
  const weekKey = analyticsRangeQueryKey(WEEK_RANGE);
  const rangeIsWeek = rangeKey === weekKey;

  /** Phase 2: billing/CRM/flock/call-capture — after core voice or a short idle. */
  const [secondaryEnabled, setSecondaryEnabled] = useState(false);
  useEffect(() => {
    if (!remoteEnabled) {
      setSecondaryEnabled(false);
      return;
    }
    let cancelled = false;
    const arm = () => {
      if (!cancelled) setSecondaryEnabled(true);
    };
    const t = window.setTimeout(arm, SECONDARY_IDLE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [remoteEnabled]);

  const opsQueryOpts = {
    staleTime: 10 * 60_000,
    gcTime: 60 * 60_000,
    refetchOnMount: false as const,
    refetchOnWindowFocus: false as const,
    refetchOnReconnect: false as const,
    placeholderData: keepPreviousData,
  };

  const voiceRangeCached = useMemo(() => readVoiceCache(rangeKey), [rangeKey]);
  const voiceWeekCached = useMemo(
    () => (rangeIsWeek ? voiceRangeCached : readVoiceCache(weekKey)),
    [rangeIsWeek, voiceRangeCached, weekKey],
  );

  const voiceRangeQuery = useQuery({
    queryKey: ['workspace-ops', 'voice-range', rangeKey],
    queryFn: async () => {
      const res = await fetchVoiceLiveAnalytics(dateRange);
      if (res.error) throw new Error(res.error);
      writeVoiceCache(rangeKey, res.data!);
      return res.data!;
    },
    ...opsQueryOpts,
    initialData: voiceRangeCached,
    // Mark cached paint as stale so we refresh in the background.
    initialDataUpdatedAt: voiceRangeCached ? 0 : undefined,
    enabled: remoteEnabled,
  });

  // Skip a second voice-live call when the page range is already 7d.
  const voiceWeekQuery = useQuery({
    queryKey: ['workspace-ops', 'voice-week', weekKey],
    queryFn: async () => {
      const res = await fetchVoiceLiveAnalytics(WEEK_RANGE);
      if (res.error) throw new Error(res.error);
      writeVoiceCache(weekKey, res.data!);
      return res.data!;
    },
    ...opsQueryOpts,
    initialData: rangeIsWeek ? undefined : voiceWeekCached,
    initialDataUpdatedAt: !rangeIsWeek && voiceWeekCached ? 0 : undefined,
    enabled: remoteEnabled && !rangeIsWeek,
  });

  const voiceWeekData = rangeIsWeek ? voiceRangeQuery.data : voiceWeekQuery.data;

  // Once core voice has settled (success or error), pull in the rest sooner.
  useEffect(() => {
    if (!remoteEnabled) return;
    if (voiceRangeQuery.isFetched || voiceRangeQuery.isError) {
      setSecondaryEnabled(true);
    }
  }, [remoteEnabled, voiceRangeQuery.isFetched, voiceRangeQuery.isError]);

  const billingQuery = useQuery({
    queryKey: ['workspace-ops', 'billing'],
    queryFn: async () => {
      const res = await fetchBillingSubscription();
      if (res.error) throw new Error(res.error);
      return res.data!;
    },
    ...opsQueryOpts,
    enabled: secondaryEnabled,
  });

  const crmQuery = useQuery({
    queryKey: ['workspace-ops', 'crm', rangeKey],
    queryFn: async () => {
      const res = await fetchCrmIntegrationsAnalytics(dateRange);
      if (res.error) throw new Error(res.error);
      return res.data!;
    },
    ...opsQueryOpts,
    enabled: secondaryEnabled,
  });

  const callCaptureQuery = useQuery({
    queryKey: ['workspace-ops', 'call-capture'],
    queryFn: async () => {
      const token = await getToken();
      if (!token) {
        return { connected: false, pending: [] as UnifiedSession[], ready: [] as UnifiedSession[] };
      }
      // One call only — connections + pending-review were adding 30s stalls.
      // Let a real backend failure (e.g. a missing-table 500) reject the query instead
      // of swallowing it into a fake "not connected" shape — `callCaptureQuery.isError`
      // is how the card distinguishes "genuinely no sessions" from "couldn't load."
      const unified = await listUnifiedSessions({ token });
      const sessions = unified.sessions ?? [];
      const waiting = sessions.filter((s) => s.state === 'PENDING_REP_REVIEW');
      const ready = sessions.filter((s) => s.state === 'RELEASED_TO_ADMIN');
      return { connected: sessions.length > 0, pending: waiting, ready };
    },
    ...opsQueryOpts,
    enabled: secondaryEnabled,
  });

  const userId = useAuthStore((s) => s.user?.id ?? null);

  const flockQuery = useQuery({
    queryKey: ['workspace-ops', 'flock', userId],
    queryFn: async () => {
      const [feed, news, notifsRes] = await Promise.all([
        listDrops(undefined, undefined, 'floor').catch(() => ({ drops: [] as Drop[] })),
        newsPage('all', undefined, 20).catch(() => ({ items: [] as NewsItem[] })),
        api
          .get<{ notifications: OpsActivityItem[] }>('/api/notifications?page=1&limit=40&filter=all')
          .catch(() => ({ data: null, error: 'failed' as string | null })),
      ]);
      const drops = feed.drops ?? [];
      const newsItems = news.items ?? [];
      const notifications = notifsRes.data?.notifications ?? [];
      const mentionTypes = new Set([
        'flock.mention',
        'drop.tagged',
        'reply.on_your_drop',
        'flock.reply',
        'flock.comment',
        'flock.like',
        'flock.share',
      ]);
      const mentionDrops = userId
        ? drops.filter((d) => (d.mentions ?? []).some((m) => m.user_id === userId))
        : [];
      const mentionNotifications = notifications.filter((n) =>
        mentionTypes.has(String(n.type || '').toLowerCase()),
      );
      return {
        drops,
        news: newsItems,
        mentionDrops,
        mentionNotifications,
      };
    },
    ...opsQueryOpts,
    enabled: secondaryEnabled,
  });

  const progressReps = useMemo(
    () => buildTrainingProgressReps(enrolledProgressReps, cc),
    [enrolledProgressReps, cc],
  );
  const stageGroups = useMemo(() => groupTrainingProgressByStage(progressReps), [progressReps]);
  const totalReps = progressReps.length || dashboard.team_stats?.total_enrolled || 0;

  const voiceByRep = useMemo(() => {
    const map = new Map<string, VoiceLiveAnalyticsPayload['per_rep'][number]>();
    for (const r of voiceWeekData?.per_rep ?? []) {
      if (r.user_id) map.set(r.user_id, r);
    }
    return map;
  }, [voiceWeekData]);

  const pulseRows: OpsPulseRow[] = useMemo(() => {
    return [...progressReps]
      .sort((a, b) => {
        const ta = a.lastActiveAt ? new Date(a.lastActiveAt).getTime() : 0;
        const tb = b.lastActiveAt ? new Date(b.lastActiveAt).getTime() : 0;
        return tb - ta;
      })
      .slice(0, 40)
      .map((r) => {
        const voice = voiceByRep.get(r.userId);
        return {
          userId: r.userId,
          name: r.name,
          stage: r.stage,
          stageLabel: TEAM_TRAINING_PROGRESS_LABELS[r.stage],
          lastPracticed: formatLastPracticed(r.lastActiveAt) ?? 'No practice yet',
          averageScore: r.averageScore,
          trend7d: scoreTrendFromVolume(voice?.volume_over_time),
        };
      });
  }, [progressReps, voiceByRep]);

  const stageCounts = useMemo(
    () =>
      TEAM_TRAINING_PROGRESS_STAGES.map((stage) => ({
        stage,
        label: TEAM_TRAINING_PROGRESS_LABELS[stage],
        count: stageGroups[stage].length,
      })),
    [stageGroups],
  );

  const { courses, lowPassModules } = useMemo(
    () => groupCoursesFromHeatmap(teamAnalytics, dashboard),
    [teamAnalytics, dashboard],
  );

  const gaps = useMemo(
    () =>
      buildGaps(
        voiceRangeQuery.data,
        voiceWeekData?.coaching_command
          ? undefined
          : crmQuery.data?.field_intelligence?.objections,
      ),
    [voiceRangeQuery.data, voiceWeekData, crmQuery.data],
  );

  // Prefer CRM objections when practice gaps are thin
  const mergedGaps = useMemo(() => {
    if (gaps.length >= 3) return gaps;
    const crm = buildGaps(undefined, crmQuery.data?.field_intelligence?.objections);
    const seen = new Set(gaps.map((g) => g.label.toLowerCase()));
    const out = [...gaps];
    for (const g of crm) {
      if (out.length >= 3) break;
      if (seen.has(g.label.toLowerCase())) continue;
      out.push(g);
    }
    return out;
  }, [gaps, crmQuery.data]);

  const billing = billingQuery.data as BillingSubscription | undefined;
  const planId = billing ? normalizePlanId(billing.plan_type) : 'none';
  const planKnown =
    Boolean(billing) &&
    planId !== 'none' &&
    Boolean(billing?.plan_label?.trim()) &&
    !/^none$/i.test(billing?.plan_label?.trim() || '');

  const practicedThisWeek = voiceWeekData
    ? practicedThisWeekCount(voiceWeekData)
    : practicedFromProgress(progressReps, 7);
  const practicedDelta = null;

  const avgScore =
    voiceRangeQuery.data?.summary?.avg_score ?? voiceRangeQuery.data?.avg_session_score ?? null;
  const sessionCount =
    voiceRangeQuery.data?.summary?.scored_sessions ??
    voiceRangeQuery.data?.scored_sessions ??
    voiceRangeQuery.data?.summary?.practice_sessions ??
    voiceRangeQuery.data?.practice_sessions ??
    0;
  const scoreDelta = priorScoreDelta(voiceRangeQuery.data);

  const peopleOptions = useMemo(
    () =>
      (voiceRangeQuery.data?.per_rep ?? [])
        .filter((r) => r.user_id)
        .map((r) => ({
          id: r.user_id,
          name: (r.full_name || 'Rep').trim() || 'Rep',
          avgScore: r.avg_score,
          sessions: r.scored_sessions || r.session_count || 0,
          scoreBands: (r.score_bands ?? []).map((b) => {
            const total = (r.score_bands ?? []).reduce((n, x) => n + x.count, 0);
            return {
              label: b.label,
              count: b.count,
              pct: total > 0 ? Math.round((b.count / total) * 100) : 0,
            };
          }),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [voiceRangeQuery.data],
  );

  const scoreBands: VoiceScoreBand[] = useMemo(
    () => (voiceRangeQuery.data ? buildScoreBands(voiceRangeQuery.data) : []),
    [voiceRangeQuery.data],
  );

  const idleReps = Math.max(0, totalReps - practicedThisWeek);

  return {
    // Never block the whole ops strip on billing / secondary calls.
    loading:
      remoteEnabled &&
      !voiceRangeQuery.data &&
      voiceRangeQuery.isLoading &&
      !voiceRangeCached,
    totalReps,
    practicedThisWeek,
    practicedDelta,
    idleReps,
    avgScore,
    sessionCount,
    scoreDelta,
    scoreBands,
    peopleOptions,
    voicePerRep: voiceRangeQuery.data?.per_rep ?? [],
    stageCounts,
    pulseRows,
    progressReps,
    gaps: mergedGaps,
    courses,
    lowPassModules,
    callCapture: callCaptureQuery.data ?? { connected: false, pending: [], ready: [] },
    callCaptureLoading: callCaptureQuery.isLoading,
    callCaptureError: callCaptureQuery.isError,
    flock: flockQuery.data ?? {
      drops: [] as Drop[],
      news: [] as NewsItem[],
      mentionDrops: [] as Drop[],
      mentionNotifications: [] as OpsActivityItem[],
    },
    flockLoading: flockQuery.isLoading,
    plan: planKnown
      ? {
          label: billing!.plan_label.trim(),
          seatsUsed: billing!.seat_used,
          seatsTotal: billing!.seat_quantity,
          seatsPct: meterPct(billing!.seat_used, billing!.seat_quantity),
          voiceUsed: billing!.voice.used,
          voiceIncluded: billing!.voice.included,
          voicePct: meterPct(billing!.voice.used, billing!.voice.included),
          captureUsed: billing!.call_capture.used,
          captureIncluded: billing!.call_capture.included,
          capturePct: meterPct(billing!.call_capture.used, billing!.call_capture.included),
        }
      : null,
  };
}

export type WorkspaceOpsData = ReturnType<typeof useWorkspaceOpsData>;
export type { TrainingProgressRep, TeamTrainingProgressStage };
