'use client';

import { useCallback, useEffect, useState, useRef } from 'react';
import { fetchHatchAdminProgress } from '@/features/hatch-admin/api';
import { api } from '@/lib/api/authFetch';

export type RepRowMetrics = {
  skillScore: number | null;
  sessionCount: number | null;
  lastActiveAt: string | null;
  progressPercent: number | null;
};

type LeaderboardRow = {
  user_id?: string;
  total_sessions?: number;
  average_score?: number;
};

import type { HatchRepProgressRow } from '@/features/hatch-admin/api';

function buildMetricsMap(
  progressReps: HatchRepProgressRow[],
  lbRows: LeaderboardRow[],
): Record<string, RepRowMetrics> {
  const map: Record<string, RepRowMetrics> = {};

  for (const row of progressReps ?? []) {
    if (!row.user_id) continue;
    map[row.user_id] = {
      skillScore:
        row.avg_score != null && row.avg_score > 0 ? Math.round(row.avg_score) : null,
      sessionCount: null,
      lastActiveAt: row.last_active_at ?? null,
      progressPercent: Math.round(row.progress_percent ?? 0),
    };
  }

  for (const entry of lbRows) {
    const uid = entry.user_id;
    if (!uid) continue;
    const existing = map[uid] ?? {
      skillScore: null,
      sessionCount: null,
      lastActiveAt: null,
      progressPercent: null,
    };
    map[uid] = {
      ...existing,
      sessionCount: entry.total_sessions ?? existing.sessionCount,
      skillScore:
        existing.skillScore ??
        (entry.average_score != null && entry.average_score > 0
          ? Math.round(entry.average_score)
          : null),
    };
  }

  return map;
}

export function useTeamRepMetrics(enabled: boolean) {
  const [metrics, setMetrics] = useState<Record<string, RepRowMetrics>>({});
  const [loading, setLoading] = useState(enabled);
  const [enrolledInHatch, setEnrolledInHatch] = useState(0);
  const hasLoadedRef = useRef(false);

  const load = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    // Only show the full-page loading gate on the first fetch — refetches must not
    // remount the roster (that caused the Team page to "tweak" / flicker).
    if (!hasLoadedRef.current) {
      setLoading(true);
    }
    const [progressRes, lbRes] = await Promise.all([
      fetchHatchAdminProgress(),
      api.get<LeaderboardRow[]>('/api/gamification/leaderboard/team?range=month'),
    ]);

    setEnrolledInHatch(progressRes.data?.total_enrolled ?? progressRes.data?.reps?.length ?? 0);
    const lbRows = Array.isArray(lbRes.data) ? lbRes.data : [];
    setMetrics(buildMetricsMap(progressRes.data?.reps ?? [], lbRows));
    hasLoadedRef.current = true;
    setLoading(false);
  }, [enabled]);

  useEffect(() => {
    void load();
  }, [load]);

  return { metrics, loading, enrolledInHatch, refetch: load };
}

export function formatLastActive(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    const diffMs = Date.now() - d.getTime();
    const days = Math.floor(diffMs / 86_400_000);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 14) return `${days}d ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '—';
  }
}

export function repNeedsCoaching(
  userId: string,
  metrics: Record<string, RepRowMetrics>,
  flaggedIds: Set<string>,
): boolean {
  if (flaggedIds.has(userId)) return true;
  const m = metrics[userId];
  if (!m) return false;
  if (m.skillScore != null && m.skillScore < 60) return true;
  if (m.sessionCount === 0 || m.sessionCount === null) return true;
  if (m.lastActiveAt) {
    const days = (Date.now() - new Date(m.lastActiveAt).getTime()) / 86_400_000;
    if (days > 14) return true;
  }
  return false;
}
