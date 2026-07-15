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

export function useHatchCommandCenterData() {
  const authReady = useAuthReadyForApi();
  const {
    dashboard,
    enhancedDashboard,
    loading,
    initialized,
    error,
    fetchDashboard,
    fetchEnhancedDashboard,
  } = useHatchAdminStore();
  const [industryLine, setIndustryLine] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>(DEFAULT_ANALYTICS_DATE_RANGE);
  const rangeDays = effectiveRangeDays(dateRange);
  const [teamAnalytics, setTeamAnalytics] = useState<TeamAnalyticsLite>(null);
  const [teamAnalyticsReady, setTeamAnalyticsReady] = useState(false);
  const [enrolledProgressReps, setEnrolledProgressReps] = useState<HatchRepProgressRow[]>([]);
  const [workspaceDataVersion, setWorkspaceDataVersion] = useState(0);
  const loadStartedRef = useRef(false);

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
    if (state.enhancedDashboard) return;
    if (loadStartedRef.current && state.initialized && !state.error) return;

    loadStartedRef.current = true;
    let cancelled = false;

    void (async () => {
      const current = useHatchAdminStore.getState();
      if (!current.dashboard) {
        await current.fetchDashboard();
      }
      if (cancelled) return;

      const mid = useHatchAdminStore.getState();
      if (!mid.enhancedDashboard) {
        await mid.fetchEnhancedDashboard();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, enhancedDashboard, initialized, error]);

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
    if (!initialized || (!enhancedDashboard && !dashboard)) return;
    let cancelled = false;
    const run = async () => {
      await refetchWorkspaceData();
      if (cancelled) return;
    };
    void run();
    const intervalId = window.setInterval(() => {
      void refetchWorkspaceData();
    }, 60_000);
    const onEnrollmentsChanged = () => {
      void refetchWorkspaceData();
    };
    window.addEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, onEnrollmentsChanged);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener(HATCH_ENROLLMENTS_CHANGED_EVENT, onEnrollmentsChanged);
    };
  }, [initialized, enhancedDashboard, dashboard, refetchWorkspaceData]);

  return {
    dashboard,
    enhancedDashboard,
    loading: loading || !authReady,
    initialized,
    error: authReady && !dashboard && !enhancedDashboard ? error : null,
    fetchEnhancedDashboard: async () => {
      loadStartedRef.current = false;
      const state = useHatchAdminStore.getState();
      if (!state.dashboard) await state.fetchDashboard();
      await state.fetchEnhancedDashboard();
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
