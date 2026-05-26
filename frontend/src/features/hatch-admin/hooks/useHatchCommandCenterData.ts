'use client';

import { useCallback, useEffect, useState } from 'react';
import { authFetch } from '@/lib/api/authFetch';
import { INDUSTRY_CONTEXTS } from '@/store/industryContextStore';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import {
  fetchHatchAdminProgress,
  fetchTeamAnalytics,
  type HatchRepProgressRow,
} from '@/features/hatch-admin/api';
import type { TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';

export function useHatchCommandCenterData() {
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
  const [rangeDays, setRangeDays] = useState(30);
  const [teamAnalytics, setTeamAnalytics] = useState<TeamAnalyticsLite>(null);
  const [enrolledProgressReps, setEnrolledProgressReps] = useState<HatchRepProgressRow[]>([]);
  const [workspaceDataVersion, setWorkspaceDataVersion] = useState(0);

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    if (!initialized) {
      void authFetch('/api/hatch/admin/new-hire-program/ensure', { method: 'POST' }).catch(
        () => undefined,
      );
      void fetchEnhancedDashboard();
      // Fallback to lightweight dashboard payload if enhanced endpoint is slow.
      const t = window.setTimeout(() => {
        const s = useHatchAdminStore.getState();
        if (!s.enhancedDashboard && !s.dashboard) {
          void s.fetchDashboard();
        }
      }, 2500);
      return () => window.clearTimeout(t);
    }
  }, [initialized, fetchDashboard, fetchEnhancedDashboard]);

  const refetchWorkspaceData = useCallback(async () => {
    const [taRes, progRes] = await Promise.all([fetchTeamAnalytics(rangeDays), fetchHatchAdminProgress()]);
    if (!taRes.error && taRes.data) setTeamAnalytics(taRes.data);
    if (!progRes.error && progRes.data) setEnrolledProgressReps(progRes.data.reps ?? []);
    setWorkspaceDataVersion((v) => v + 1);
  }, [rangeDays]);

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
    loading,
    initialized,
    error,
    fetchEnhancedDashboard,
    industryLine,
    rangeDays,
    setRangeDays,
    teamAnalytics,
    enrolledProgressReps,
    refetchWorkspaceData,
    workspaceDataVersion,
  };
}
