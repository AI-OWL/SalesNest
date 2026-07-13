'use client';

import { useCallback, useEffect, useState } from 'react';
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
    if (!authReady) return;
    if (!initialized) {
      void fetchEnhancedDashboard();
      const t = window.setTimeout(() => {
        const s = useHatchAdminStore.getState();
        if (!s.enhancedDashboard && !s.dashboard) {
          void s.fetchDashboard();
        }
      }, 2500);
      return () => window.clearTimeout(t);
    }
  }, [authReady, initialized, fetchDashboard, fetchEnhancedDashboard]);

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
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [initialized, enhancedDashboard, dashboard, refetchWorkspaceData]);

  return {
    dashboard,
    enhancedDashboard,
    loading: loading || !authReady,
    initialized,
    error: authReady ? error : null,
    fetchEnhancedDashboard,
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
