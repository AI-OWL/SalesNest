'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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

/** Soft ceiling — never leave Command Center on skeleton forever. */
const DASHBOARD_SOFT_TIMEOUT_MS = 8_000;
/** Revisit overview within this window reuses in-memory team analytics (no network). */
const WORKSPACE_CACHE_TTL_MS = 90_000;

type WorkspaceCache = {
  at: number;
  rangeKey: string;
  teamAnalytics: TeamAnalyticsLite;
  enrolledProgressReps: HatchRepProgressRow[];
};

let workspaceCache: WorkspaceCache | null = null;

function rangeKeyOf(range: AnalyticsDateRange): string {
  return JSON.stringify(range);
}

export function useHatchCommandCenterData() {
  const authReady = useAuthReadyForApi();
  const {
    dashboard,
    enhancedDashboard,
    dashboardLoading,
    initialized,
    error,
    fetchEnhancedDashboard,
  } = useHatchAdminStore();
  const [industryLine, setIndustryLine] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(DEFAULT_ANALYTICS_DATE_RANGE);
  const rangeDays = effectiveRangeDays(dateRange);
  const [teamAnalytics, setTeamAnalytics] = useState<TeamAnalyticsLite>(
    () =>
      workspaceCache && Date.now() - workspaceCache.at < WORKSPACE_CACHE_TTL_MS
        ? workspaceCache.teamAnalytics
        : null,
  );
  const [teamAnalyticsReady, setTeamAnalyticsReady] = useState(
    () =>
      Boolean(
        workspaceCache &&
          Date.now() - workspaceCache.at < WORKSPACE_CACHE_TTL_MS &&
          workspaceCache.teamAnalytics != null,
      ),
  );
  const [enrolledProgressReps, setEnrolledProgressReps] = useState<HatchRepProgressRow[]>(
    () =>
      workspaceCache && Date.now() - workspaceCache.at < WORKSPACE_CACHE_TTL_MS
        ? workspaceCache.enrolledProgressReps
        : [],
  );
  const [workspaceDataVersion, setWorkspaceDataVersion] = useState(0);
  const loadStartedRef = useRef(false);
  const softTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    void (async () => {
      const res = await authFetch<{
        industry_id: string;
        industry_label?: string | null;
      }>('/api/user/industry-context');
      if (cancelled || res.error || !res.data) return;
      const match = INDUSTRY_CONTEXTS.find((c) => c.id === res.data!.industry_id);
      const label = res.data.industry_label?.trim();
      setIndustryLine(label && label.length > 0 ? label : match?.label ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [authReady]);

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
      setWorkspaceDataVersion((v) => v + 1);
    },
    [],
  );

  const refetchWorkspaceData = useCallback(
    async (opts?: { force?: boolean }) => {
      const key = rangeKeyOf(dateRange);
      if (
        !opts?.force &&
        workspaceCache &&
        workspaceCache.rangeKey === key &&
        Date.now() - workspaceCache.at < WORKSPACE_CACHE_TTL_MS
      ) {
        setTeamAnalytics(workspaceCache.teamAnalytics);
        setEnrolledProgressReps(workspaceCache.enrolledProgressReps);
        setTeamAnalyticsReady(true);
        return;
      }

      if (inFlightRef.current) {
        await inFlightRef.current;
        return;
      }

      const run = (async () => {
        const [taRes, progRes] = await Promise.all([
          fetchTeamAnalytics(dateRange),
          fetchHatchAdminProgress(),
        ]);
        const ta = !taRes.error && taRes.data ? taRes.data : null;
        const reps =
          !progRes.error && progRes.data ? (progRes.data.reps ?? []) : enrolledProgressReps;
        if (ta) {
          applyWorkspacePayload(ta, reps, key);
        } else {
          setTeamAnalyticsReady(true);
        }
      })();

      inFlightRef.current = run.finally(() => {
        inFlightRef.current = null;
      });
      await inFlightRef.current;
    },
    [applyWorkspacePayload, dateRange, enrolledProgressReps],
  );

  useEffect(() => {
    // Analytics needs a dashboard shell; soft-timeout alone is not enough to query.
    if (!enhancedDashboard && !dashboard) return;

    let cancelled = false;
    void (async () => {
      await refetchWorkspaceData();
      if (cancelled) return;
    })();

    // Quiet background refresh — only when tab is visible and cache is stale.
    const intervalId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const key = rangeKeyOf(dateRange);
      if (
        workspaceCache &&
        workspaceCache.rangeKey === key &&
        Date.now() - workspaceCache.at < WORKSPACE_CACHE_TTL_MS
      ) {
        return;
      }
      void refetchWorkspaceData();
    }, WORKSPACE_CACHE_TTL_MS);

    const onEnrollmentsChanged = () => {
      void refetchWorkspaceData({ force: true });
    };
    window.addEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, onEnrollmentsChanged);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, onEnrollmentsChanged);
    };
  }, [enhancedDashboard, dashboard, refetchWorkspaceData, dateRange]);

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
