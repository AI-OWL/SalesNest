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
  const [teamAnalytics, setTeamAnalytics] = useState<TeamAnalyticsLite>(null);
  const [teamAnalyticsReady, setTeamAnalyticsReady] = useState(false);
  const [enrolledProgressReps, setEnrolledProgressReps] = useState<HatchRepProgressRow[]>([]);
  const [workspaceDataVersion, setWorkspaceDataVersion] = useState(0);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const loadStartedRef = useRef(false);
  const softTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    if (state.enhancedDashboard || state.dashboard) {
      setLoadTimedOut(false);
      return;
    }
    if (loadStartedRef.current && state.initialized && !state.error && !state.dashboardLoading) {
      return;
    }

    loadStartedRef.current = true;
    setLoadTimedOut(false);

    void useHatchAdminStore.getState().fetchEnhancedDashboard();

    if (softTimeoutRef.current) clearTimeout(softTimeoutRef.current);
    softTimeoutRef.current = setTimeout(() => {
      const s = useHatchAdminStore.getState();
      if (s.enhancedDashboard || s.dashboard) {
        setLoadTimedOut(false);
        return;
      }
      // Stop blocking the UI; keep trying basic in background.
      setLoadTimedOut(true);
      if (!s.dashboard) {
        void s.fetchDashboard();
      }
    }, DASHBOARD_SOFT_TIMEOUT_MS);

    return () => {
      if (softTimeoutRef.current) {
        clearTimeout(softTimeoutRef.current);
        softTimeoutRef.current = null;
      }
    };
  }, [authReady, enhancedDashboard, dashboard, initialized, error, dashboardLoading]);

  useEffect(() => {
    if (enhancedDashboard || dashboard) setLoadTimedOut(false);
  }, [enhancedDashboard, dashboard]);

  const refetchWorkspaceData = useCallback(async () => {
    const [taRes, progRes] = await Promise.all([
      fetchTeamAnalytics(dateRange),
      fetchHatchAdminProgress(),
    ]);
    if (!taRes.error && taRes.data) setTeamAnalytics(taRes.data);
    if (!progRes.error && progRes.data) setEnrolledProgressReps(progRes.data.reps ?? []);
    setTeamAnalyticsReady(true);
    setWorkspaceDataVersion((v) => v + 1);
  }, [dateRange]);

  useEffect(() => {
    // Analytics needs a dashboard shell; soft-timeout alone is not enough to query.
    if (!enhancedDashboard && !dashboard) return;

    let cancelled = false;
    const run = async () => {
      await refetchWorkspaceData();
      if (cancelled) return;
    };
    void run();
    const intervalId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void refetchWorkspaceData();
    }, 60_000);
    const onEnrollmentsChanged = () => {
      void refetchWorkspaceData();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refetchWorkspaceData();
    };
    window.addEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, onEnrollmentsChanged);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, onEnrollmentsChanged);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enhancedDashboard, dashboard, refetchWorkspaceData]);

  const hasDashboard = Boolean(enhancedDashboard || dashboard);
  const showSkeleton =
    !hasDashboard &&
    !loadTimedOut &&
    (dashboardLoading || !authReady || (!initialized && !error));

  return {
    dashboard,
    enhancedDashboard,
    loading: showSkeleton,
    initialized,
    error:
      authReady && !hasDashboard && !showSkeleton
        ? error || (loadTimedOut ? 'Workspace is taking longer than usual to load.' : null)
        : null,
    fetchEnhancedDashboard: async () => {
      loadStartedRef.current = false;
      setLoadTimedOut(false);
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
    refetchWorkspaceData,
    workspaceDataVersion,
  };
}
