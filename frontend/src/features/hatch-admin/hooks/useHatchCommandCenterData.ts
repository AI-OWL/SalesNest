'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { authFetch } from '@/lib/api/authFetch';
import { useAuthReadyForApi } from '@/lib/auth/useAuthReadyForApi';
import {
  DEFAULT_ANALYTICS_DATE_RANGE,
  effectiveRangeDays,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { INDUSTRY_CONTEXTS } from '@/store/industryContextStore';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import {
  fetchHatchAdminProgress,
  fetchTeamAnalytics,
  type HatchRepProgressRow,
} from '@/features/hatch-admin/api';
import { HATCH_ENROLLMENTS_CHANGED_EVENT } from '@/features/home/repHomeEnrollmentInvalidation';
import type { TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import { queryStale } from '@/lib/reactQuery/queryDefaults';

/** Soft ceiling — never leave Command Center on skeleton forever. */
const DASHBOARD_SOFT_TIMEOUT_MS = 8_000;
/** Keep overview aggregates warm across navigations (no remount refetch). */
const WORKSPACE_CACHE_TTL_MS = 30 * 60_000;
/** After this, refresh in the background but keep painting last-good instantly. */
const WORKSPACE_BACKGROUND_REFRESH_MS = queryStale.dashboard;

type WorkspaceCache = {
  at: number;
  rangeKey: string;
  teamAnalytics: TeamAnalyticsLite;
  enrolledProgressReps: HatchRepProgressRow[];
};

let workspaceCache: WorkspaceCache | null = null;
/** Last successful paint payload — used across remounts even if TTL expired (SWR). */
let lastGoodWorkspace: WorkspaceCache | null = null;
let workspaceSideInflight: Promise<void> | null = null;

function rangeKeyOf(range: AnalyticsDateRange): string {
  return JSON.stringify(range);
}

function kpiSnapshotNonEmpty(ta: TeamAnalyticsLite): boolean {
  const k = ta?.workspace_kpis;
  if (!k) return false;
  return (
    (k.enrolled ?? 0) > 0 ||
    (k.avg_completion ?? 0) > 0 ||
    (k.sessions ?? 0) > 0 ||
    (k.graduated ?? 0) > 0 ||
    (ta.heatmap?.length ?? 0) > 0
  );
}

function paintCache(key?: string): WorkspaceCache | null {
  if (key && workspaceCache && workspaceCache.rangeKey === key) return workspaceCache;
  if (key && lastGoodWorkspace && lastGoodWorkspace.rangeKey === key) return lastGoodWorkspace;
  if (workspaceCache) return workspaceCache;
  return lastGoodWorkspace;
}

function cacheFresh(key: string): boolean {
  return Boolean(
    workspaceCache &&
      workspaceCache.rangeKey === key &&
      Date.now() - workspaceCache.at < WORKSPACE_CACHE_TTL_MS,
  );
}

function cacheNeedsBackgroundRefresh(key: string): boolean {
  const hit = paintCache(key);
  if (!hit) return true;
  return Date.now() - hit.at >= WORKSPACE_BACKGROUND_REFRESH_MS;
}

async function loadWorkspaceSideData(
  range: AnalyticsDateRange,
  opts?: { force?: boolean },
): Promise<void> {
  const key = rangeKeyOf(range);
  if (!opts?.force && cacheFresh(key)) return;
  if (workspaceSideInflight) {
    await workspaceSideInflight;
    if (!opts?.force && cacheFresh(key)) return;
  }
  workspaceSideInflight = (async () => {
    const [taRes, progRes] = await Promise.all([
      fetchTeamAnalytics(range),
      fetchHatchAdminProgress(),
    ]);
    const ta = !taRes.error && taRes.data ? taRes.data : null;
    const reps = !progRes.error && progRes.data ? (progRes.data.reps ?? []) : [];
    if (!ta) return;

    // Do not clobber a rich cached snapshot with an empty race response.
    const prev = paintCache(key);
    if (
      !opts?.force &&
      prev &&
      kpiSnapshotNonEmpty(prev.teamAnalytics) &&
      !kpiSnapshotNonEmpty(ta)
    ) {
      // Still refresh the timestamp so we do not hammer the API, but keep last-good.
      if (workspaceCache && workspaceCache.rangeKey === key) {
        workspaceCache = { ...workspaceCache, at: Date.now() };
      }
      return;
    }

    const nextReps =
      !opts?.force && prev && prev.enrolledProgressReps.length > 0 && reps.length === 0
        ? prev.enrolledProgressReps
        : reps;

    workspaceCache = {
      at: Date.now(),
      rangeKey: key,
      teamAnalytics: ta,
      enrolledProgressReps: nextReps,
    };
    lastGoodWorkspace = workspaceCache;
  })().finally(() => {
    workspaceSideInflight = null;
  });
  await workspaceSideInflight;
}

/** Warm team analytics + progress so overview paints without a second round-trip. */
export async function warmWorkspaceSideData(
  range: AnalyticsDateRange = DEFAULT_ANALYTICS_DATE_RANGE,
): Promise<void> {
  await loadWorkspaceSideData(range);
}

export function useHatchCommandCenterData() {
  const authReady = useAuthReadyForApi();
  const {
    dashboard,
    enhancedDashboard,
    dashboardLoading,
    initialized,
    error,
  } = useHatchAdminStore();
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(DEFAULT_ANALYTICS_DATE_RANGE);
  const rangeDays = effectiveRangeDays(dateRange);
  const [teamAnalytics, setTeamAnalytics] = useState<TeamAnalyticsLite>(() => {
    const cached = paintCache(rangeKeyOf(DEFAULT_ANALYTICS_DATE_RANGE));
    return cached?.teamAnalytics ?? null;
  });
  const [teamAnalyticsReady, setTeamAnalyticsReady] = useState(() =>
    Boolean(paintCache(rangeKeyOf(DEFAULT_ANALYTICS_DATE_RANGE))?.teamAnalytics),
  );
  const [enrolledProgressReps, setEnrolledProgressReps] = useState<HatchRepProgressRow[]>(() => {
    const cached = paintCache(rangeKeyOf(DEFAULT_ANALYTICS_DATE_RANGE));
    return cached?.enrolledProgressReps ?? [];
  });
  const [workspaceDataVersion, setWorkspaceDataVersion] = useState(0);
  const loadStartedRef = useRef(false);
  const softTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const industryQuery = useQuery({
    queryKey: ['user', 'industry-context'],
    queryFn: async () => {
      const res = await authFetch<{
        industry_id: string;
        industry_label?: string | null;
      }>('/api/user/industry-context');
      if (res.error || !res.data) throw new Error(res.error || 'industry-context failed');
      return res.data;
    },
    enabled: authReady,
    staleTime: queryStale.reference,
    gcTime: 60 * 60_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const industryLine = (() => {
    const data = industryQuery.data;
    if (!data) return null;
    const match = INDUSTRY_CONTEXTS.find((c) => c.id === data.industry_id);
    const label = data.industry_label?.trim();
    return label && label.length > 0 ? label : match?.label ?? null;
  })();

  // Start enhanced dashboard as soon as auth is ready (do not wait for analytics).
  useEffect(() => {
    if (!authReady) {
      loadStartedRef.current = false;
      return;
    }

    const state = useHatchAdminStore.getState();
    if (state.enhancedDashboard || state.dashboard) return;
    if (loadStartedRef.current && state.initialized && !state.error && !state.dashboardLoading) {
      return;
    }

    loadStartedRef.current = true;
    void useHatchAdminStore.getState().fetchEnhancedDashboard();

    if (softTimeoutRef.current) clearTimeout(softTimeoutRef.current);
    softTimeoutRef.current = setTimeout(() => {
      const s = useHatchAdminStore.getState();
      if (s.enhancedDashboard || s.dashboard || s.dashboardLoading) return;
      void s.fetchDashboard();
    }, DASHBOARD_SOFT_TIMEOUT_MS);

    return () => {
      if (softTimeoutRef.current) {
        clearTimeout(softTimeoutRef.current);
        softTimeoutRef.current = null;
      }
    };
  }, [authReady, enhancedDashboard, dashboard, initialized, error, dashboardLoading]);

  const applyWorkspacePayload = useCallback(
    (ta: TeamAnalyticsLite, reps: HatchRepProgressRow[], key: string) => {
      setTeamAnalytics(ta);
      setEnrolledProgressReps(reps);
      setTeamAnalyticsReady(true);
      workspaceCache = {
        at: Date.now(),
        rangeKey: key,
        teamAnalytics: ta,
        enrolledProgressReps: reps,
      };
      lastGoodWorkspace = workspaceCache;
      setWorkspaceDataVersion((v) => v + 1);
    },
    [],
  );

  const refetchWorkspaceData = useCallback(
    async (opts?: { force?: boolean }) => {
      const key = rangeKeyOf(dateRange);
      if (!opts?.force && cacheFresh(key)) {
        setTeamAnalytics(workspaceCache!.teamAnalytics);
        setEnrolledProgressReps(workspaceCache!.enrolledProgressReps);
        setTeamAnalyticsReady(true);
        return;
      }

      if (inFlightRef.current) {
        await inFlightRef.current;
        if (cacheFresh(key)) {
          setTeamAnalytics(workspaceCache!.teamAnalytics);
          setEnrolledProgressReps(workspaceCache!.enrolledProgressReps);
          setTeamAnalyticsReady(true);
        }
        return;
      }

      const run = (async () => {
        await loadWorkspaceSideData(dateRange, { force: opts?.force });
        const painted = paintCache(key);
        if (painted) {
          applyWorkspacePayload(
            painted.teamAnalytics,
            painted.enrolledProgressReps,
            painted.rangeKey,
          );
        } else {
          setTeamAnalyticsReady(true);
        }
      })();

      inFlightRef.current = run.finally(() => {
        inFlightRef.current = null;
      });
      await inFlightRef.current;
    },
    [applyWorkspacePayload, dateRange],
  );

  // Fire team analytics in parallel with dashboard — do not wait for enhanced payload.
  useEffect(() => {
    if (!authReady) return;

    const key = rangeKeyOf(dateRange);
    // Paint immediately from any last-good snapshot (even if TTL expired).
    const stale = paintCache(key);
    if (stale) {
      setTeamAnalytics(stale.teamAnalytics);
      setEnrolledProgressReps(stale.enrolledProgressReps);
      setTeamAnalyticsReady(true);
    }
    // Soft revisit: keep last-good on screen; refresh only when warm window elapsed.
    if (!cacheFresh(key) && (!stale || cacheNeedsBackgroundRefresh(key))) {
      void refetchWorkspaceData();
    }

    const onEnrollmentsChanged = () => {
      void refetchWorkspaceData({ force: true });
    };
    window.addEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, onEnrollmentsChanged);
    return () => {
      window.removeEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, onEnrollmentsChanged);
    };
  }, [authReady, dateRange, refetchWorkspaceData]);

  const hasDashboard = Boolean(enhancedDashboard || dashboard);
  const showSkeleton =
    !hasDashboard && (dashboardLoading || !authReady || (!initialized && !error));

  return {
    dashboard,
    enhancedDashboard,
    loading: showSkeleton,
    initialized,
    error: authReady && !hasDashboard && !showSkeleton ? error : null,
    fetchEnhancedDashboard: async () => {
      loadStartedRef.current = false;
      await useHatchAdminStore.getState().fetchEnhancedDashboard({ force: true });
    },
    industryLine,
    dateRange,
    setDateRange,
    rangeDays,
    setRangeDays: (days: number) => {
      if (days <= 1) setDateRange({ mode: 'preset', days: 1 });
      else if (days <= 7) setDateRange({ mode: 'preset', days: 7 });
      else setDateRange({ mode: 'preset', days: 30 });
    },
    teamAnalytics,
    teamAnalyticsReady,
    enrolledProgressReps,
    refetchWorkspaceData: () => refetchWorkspaceData({ force: true }),
    workspaceDataVersion,
  };
}
