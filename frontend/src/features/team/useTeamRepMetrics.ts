'use client';

import { useCallback, useEffect, useState, useRef } from 'react';
import { fetchHatchAdminProgress } from '@/features/hatch-admin/api';
import { api } from '@/lib/api/authFetch';
import {
  TEAM_INACTIVE_DAYS,
  attentionBucketsFromStatus,
  getRepStatus,
  type RepStatus,
} from '@/features/team/getRepStatus';

export type RepRowMetrics = {
  /** Average assessed score 0 to 100 (Hatch milestone/quiz avg, else leaderboard avg). */
  averageScore: number | null;
  sessionCount: number | null;
  lastActiveAt: string | null;
  /**
   * Modules completed / modules on the preferred enrollment course (0 to 100).
   * Already returned by GET /api/hatch/admin/progress as progress_percent.
   */
  progressPercent: number | null;
  completedModules: number | null;
  totalModules: number | null;
  /** Preferred enrollment course id (same row as progressPercent). */
  courseId: string | null;
  /** Earliest known assignment/enrollment date for overdue / grace checks. */
  enrolledAt: string | null;
  /** Best-known Hatch enrollment status across courses for this person. */
  enrollmentStatus: string | null;
  /**
   * Graduation timestamp from Hatch enrollment (read-only provenance).
   * Prefer the latest non-null value among graduated course rows.
   */
  graduatedAt: string | null;
  /**
   * @deprecated Prefer averageScore , kept so older call sites keep compiling.
   */
  skillScore: number | null;
};

export type RepAttentionFlags = {
  /** Has a measured average score below the coaching threshold (Needs coaching). */
  lowSkill: boolean;
  /** Inactive (or Overdue when due_date is available). */
  inactive14d: boolean;
  /** Row/banner attention state , not the same as "no sessions yet". */
  needsAttention: boolean;
  status: RepStatus;
};

export type TrainingProgressDisplay = {
  percent: number;
  label: string;
  /** Certified/graduated but module completion data is not 100% , show actual %. */
  disagreesWithCertified: boolean;
};

type LeaderboardRow = {
  user_id?: string;
  total_sessions?: number;
  average_score?: number;
};

import type { HatchRepProgressRow } from '@/features/hatch-admin/api';

const ENROLLMENT_RANK: Record<string, number> = {
  enrolled: 1,
  in_progress: 2,
  completed: 3,
  graduated: 4,
};

function preferEnrollmentStatus(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  const ra = ENROLLMENT_RANK[a.toLowerCase()] ?? 0;
  const rb = ENROLLMENT_RANK[b.toLowerCase()] ?? 0;
  return rb >= ra ? b : a;
}

/** Keep the latest graduated_at when merging multi-course progress rows. */
function preferGraduatedAt(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  try {
    return new Date(b).getTime() >= new Date(a).getTime() ? b : a;
  } catch {
    return a;
  }
}

function enrollmentRank(status: string | null | undefined): number {
  return ENROLLMENT_RANK[(status ?? '').toLowerCase()] ?? 0;
}

/**
 * Builds per-person metrics keyed by user_id.
 * count: unique members (people) , if a member has multiple enrollments, later rows
 * overwrite earlier ones for the same user_id (not an enrollment tally).
 */
function buildMetricsMap(
  progressReps: HatchRepProgressRow[],
  lbRows: LeaderboardRow[],
): Record<string, RepRowMetrics> {
  const map: Record<string, RepRowMetrics> = {};

  for (const row of progressReps ?? []) {
    if (!row.user_id) continue;
    const existing = map[row.user_id];
    const enrolledAt = row.enrolled_at ?? null;
    // Keep the earliest enrollment when a person has multiple course assignments
    const earliestEnrolled =
      existing?.enrolledAt && enrolledAt
        ? new Date(existing.enrolledAt) <= new Date(enrolledAt)
          ? existing.enrolledAt
          : enrolledAt
        : enrolledAt ?? existing?.enrolledAt ?? null;

    const avgFromHatch =
      row.avg_score != null && row.avg_score > 0 ? Math.round(row.avg_score) : null;

    const rowGraduatedAt =
      (row.enrollment_status ?? '').toLowerCase() === 'graduated'
        ? row.graduated_at ?? null
        : null;

    const nextStatus = preferEnrollmentStatus(
      existing?.enrollmentStatus ?? null,
      row.enrollment_status ?? null,
    );
    const rowPct = Math.round(row.progress_percent ?? 0);
    const rowCompleted = row.completed_modules ?? 0;
    const rowTotal = row.total_modules ?? 0;
    // Prefer progress from the enrollment that wins status rank; on ties, prefer higher %.
    const useThisProgress =
      !existing ||
      enrollmentRank(row.enrollment_status) > enrollmentRank(existing.enrollmentStatus) ||
      (enrollmentRank(row.enrollment_status) === enrollmentRank(existing.enrollmentStatus) &&
        rowPct >= (existing.progressPercent ?? 0));

    map[row.user_id] = {
      averageScore: avgFromHatch ?? existing?.averageScore ?? null,
      skillScore: avgFromHatch ?? existing?.skillScore ?? null,
      sessionCount: existing?.sessionCount ?? null,
      lastActiveAt: row.last_active_at ?? existing?.lastActiveAt ?? null,
      progressPercent: useThisProgress ? rowPct : existing?.progressPercent ?? null,
      completedModules: useThisProgress ? rowCompleted : existing?.completedModules ?? null,
      totalModules: useThisProgress ? rowTotal : existing?.totalModules ?? null,
      courseId: useThisProgress
        ? row.course_id ?? null
        : existing?.courseId ?? row.course_id ?? null,
      enrolledAt: earliestEnrolled,
      enrollmentStatus: nextStatus,
      graduatedAt: preferGraduatedAt(existing?.graduatedAt ?? null, rowGraduatedAt),
    };
  }

  for (const entry of lbRows) {
    const uid = entry.user_id;
    if (!uid) continue;
    const existing = map[uid] ?? {
      averageScore: null,
      skillScore: null,
      sessionCount: null,
      lastActiveAt: null,
      progressPercent: null,
      completedModules: null,
      totalModules: null,
      courseId: null,
      enrolledAt: null,
      enrollmentStatus: null,
      graduatedAt: null,
    };
    const lbAvg =
      entry.average_score != null && entry.average_score > 0
        ? Math.round(entry.average_score)
        : null;
    const averageScore = existing.averageScore ?? lbAvg;
    map[uid] = {
      ...existing,
      // Leaderboard total_sessions is all-time practice sessions (range query param is unused by API).
      // FLAG: no 30-day rolling session count is available from this endpoint.
      sessionCount: entry.total_sessions ?? existing.sessionCount,
      averageScore,
      skillScore: averageScore,
    };
  }

  return map;
}

export function useTeamRepMetrics(enabled: boolean) {
  const [metrics, setMetrics] = useState<Record<string, RepRowMetrics>>({});
  const [loading, setLoading] = useState(enabled);
  // count: enrollments (member→program assignments), not unique members , 
  // mirrors API `total_enrolled` from GET /api/hatch/admin/progress
  // (`_count_total_enrolled` / `_build_all_reps_from_bundle` in monitoring_service.py).
  const [hatchEnrollmentCount, setHatchEnrollmentCount] = useState(0);
  const hasLoadedRef = useRef(false);

  const load = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    // Only show the full-page loading gate on the first fetch , refetches must not
    // remount the roster (that caused the Team page to "tweak" / flicker).
    if (!hasLoadedRef.current) {
      setLoading(true);
    }
    const [progressRes, lbRes] = await Promise.all([
      fetchHatchAdminProgress(),
      api.get<LeaderboardRow[]>('/api/gamification/leaderboard/team?range=month'),
    ]);

    // Prefer total_enrolled (enrollment records). Fallback to reps.length is the same
    // unit: one row per enrollment, not unique people.
    setHatchEnrollmentCount(
      progressRes.data?.total_enrolled ?? progressRes.data?.reps?.length ?? 0,
    );
    const lbRows = Array.isArray(lbRes.data) ? lbRes.data : [];
    setMetrics(buildMetricsMap(progressRes.data?.reps ?? [], lbRows));
    hasLoadedRef.current = true;
    setLoading(false);
  }, [enabled]);

  useEffect(() => {
    void load();
  }, [load]);

  return { metrics, loading, hatchEnrollmentCount, refetch: load };
}

/**
 * Training progress display for the Team roster.
 * Uses hatch admin progress_percent / completed_modules / total_modules , no new query.
 * Certified → 100% only when module completion data agrees; otherwise show actual %.
 */
export function resolveTrainingProgressDisplay(input: {
  status: RepStatus;
  progressPercent: number | null;
  completedModules: number | null;
  totalModules: number | null;
}): TrainingProgressDisplay {
  const completed = input.completedModules ?? 0;
  const total = input.totalModules ?? 0;
  const raw =
    input.progressPercent != null
      ? Math.max(0, Math.min(100, Math.round(input.progressPercent)))
      : total > 0
        ? Math.round((completed / total) * 100)
        : 0;

  if (input.status === 'not_started' || input.status === 'getting_started') {
    if (completed === 0) {
      return { percent: 0, label: '0%', disagreesWithCertified: false };
    }
  }

  if (input.status === 'certified') {
    const modulesComplete = total > 0 && completed >= total;
    if (modulesComplete || raw >= 100) {
      return { percent: 100, label: '100%', disagreesWithCertified: false };
    }
    // Graduated status but module math is not complete , do not invent 100%
    return { percent: raw, label: `${raw}%`, disagreesWithCertified: true };
  }

  return { percent: raw, label: `${raw}%`, disagreesWithCertified: false };
}

/** Humanized "Last practiced …" , returns null when there is no activity timestamp. */
export function formatLastPracticed(iso: string | null | undefined): string | null {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    const diffMs = Date.now() - d.getTime();
    const days = Math.floor(diffMs / 86_400_000);
    if (days <= 0) return 'Last practiced today';
    if (days === 1) return 'Last practiced yesterday';
    if (days < TEAM_INACTIVE_DAYS) return `Last practiced ${days} days ago`;
    return `Last practiced ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  } catch {
    return null;
  }
}

/** Format graduated_at for Team provenance copy (e.g. "Apr 18, 2026"). */
export function formatGraduatedAt(iso: string | null | undefined): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return null;
  }
}

/** @deprecated Prefer formatLastPracticed , kept for older call sites. */
export function formatLastActive(iso: string | null | undefined): string {
  return formatLastPracticed(iso) ?? 'No practice yet';
}

/**
 * Attention flags derived from getRepStatus so table + banner share one decision tree.
 */
export function getRepAttentionFlags(
  userId: string,
  metrics: Record<string, RepRowMetrics>,
  flaggedIds: Set<string>,
  joinedAt?: string | null,
): RepAttentionFlags {
  const m = metrics[userId];
  const result = getRepStatus({
    sessionCount: m?.sessionCount ?? null,
    averageScore: m?.averageScore ?? m?.skillScore ?? null,
    lastActiveAt: m?.lastActiveAt ?? null,
    enrolledAt: m?.enrolledAt ?? null,
    joinedAt,
    enrollmentStatus: m?.enrollmentStatus ?? null,
    // dueDate intentionally omitted , not on team progress payload / enrollment model
  });
  const buckets = attentionBucketsFromStatus(result.status);
  return {
    ...buckets,
    needsAttention: result.needsAttention || flaggedIds.has(userId),
    status: result.status,
  };
}

/** @deprecated Prefer getRepAttentionFlags , kept for call-site compatibility. */
export function repNeedsCoaching(
  userId: string,
  metrics: Record<string, RepRowMetrics>,
  flaggedIds: Set<string>,
  joinedAt?: string | null,
): boolean {
  return getRepAttentionFlags(userId, metrics, flaggedIds, joinedAt).needsAttention;
}

/** Detail copy for the attention banner , pluralizes from live X/Y counts. */
export function formatAttentionDetailLine(lowSkillCount: number, inactiveCount: number): string {
  const parts: string[] = [];
  if (lowSkillCount > 0) {
    parts.push(
      lowSkillCount === 1
        ? '1 has a low skill score'
        : `${lowSkillCount} have low skill scores`,
    );
  }
  if (inactiveCount > 0) {
    parts.push(
      inactiveCount === 1
        ? '1 has been inactive for 14+ days'
        : `${inactiveCount} have been inactive for 14+ days`,
    );
  }
  if (parts.length === 0) return '';
  if (parts.length === 1) return `${parts[0]}.`;
  return `${parts[0]} and ${parts[1]}.`;
}
