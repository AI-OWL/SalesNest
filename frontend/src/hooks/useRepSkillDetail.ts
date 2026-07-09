'use client';

import { useEffect, useState } from 'react';
import {
  fetchRepSkillAnalytics,
  type RepCourseRecRow,
  type RepSkillSessionRow,
} from '@/features/hatch-admin/api';
import {
  analyticsRangeQueryKey,
  DEFAULT_ANALYTICS_DATE_RANGE,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';

export type RepSkillDetailSession = RepSkillSessionRow;
export type RepSkillDetailRec = RepCourseRecRow & { iconShell: string };

const REC_ICON_SHELLS = [
  WORKSPACE_KPI_ICON_SHELL.violet,
  WORKSPACE_KPI_ICON_SHELL.orange,
  WORKSPACE_KPI_ICON_SHELL.sky,
] as const;

export function useRepSkillDetail(
  repId: string | null,
  dateRange: AnalyticsDateRange = DEFAULT_ANALYTICS_DATE_RANGE,
) {
  const [sessions, setSessions] = useState<RepSkillDetailSession[]>([]);
  const [deltas, setDeltas] = useState<Record<string, number>>({});
  const [trend, setTrend] = useState(0);
  const [courseRecs, setCourseRecs] = useState<RepSkillDetailRec[]>([]);
  const [loading, setLoading] = useState(false);
  const rangeKey = analyticsRangeQueryKey(dateRange);

  useEffect(() => {
    if (!repId) {
      setSessions([]);
      setDeltas({});
      setTrend(0);
      setCourseRecs([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setSessions([]);
    setDeltas({});
    setTrend(0);
    setCourseRecs([]);
    setLoading(true);
    void (async () => {
      const res = await fetchRepSkillAnalytics(repId, dateRange);
      if (cancelled) return;
      if (res.error || !res.data) {
        setSessions([]);
        setDeltas({});
        setTrend(0);
        setCourseRecs([]);
      } else {
        setSessions(res.data.sessions ?? []);
        setDeltas(res.data.deltas ?? {});
        setTrend(res.data.trend ?? 0);
        setCourseRecs(
          (res.data.course_recs ?? []).map((r, i) => ({
            ...r,
            iconShell: REC_ICON_SHELLS[i] ?? REC_ICON_SHELLS[0],
          })),
        );
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [repId, rangeKey, dateRange]);

  return { sessions, deltas, trend, courseRecs, loading };
}
