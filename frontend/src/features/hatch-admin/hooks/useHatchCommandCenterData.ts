'use client';

import { useEffect, useState } from 'react';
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
  const { enhancedDashboard, loading, initialized, error, fetchEnhancedDashboard } = useHatchAdminStore();
  const [industryLine, setIndustryLine] = useState<string | null>(null);
  const [rangeDays, setRangeDays] = useState(30);
  const [teamAnalytics, setTeamAnalytics] = useState<TeamAnalyticsLite>(null);
  const [enrolledProgressReps, setEnrolledProgressReps] = useState<HatchRepProgressRow[]>([]);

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
      void fetchEnhancedDashboard();
    }
  }, [initialized, fetchEnhancedDashboard]);

  useEffect(() => {
    if (!initialized || !enhancedDashboard) return;
    let cancelled = false;
    void (async () => {
      const [taRes, progRes] = await Promise.all([
        fetchTeamAnalytics(rangeDays),
        fetchHatchAdminProgress(),
      ]);
      if (cancelled) return;
      if (!taRes.error && taRes.data) setTeamAnalytics(taRes.data);
      if (!progRes.error && progRes.data) setEnrolledProgressReps(progRes.data.reps ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [initialized, enhancedDashboard, rangeDays]);

  return {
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
  };
}
