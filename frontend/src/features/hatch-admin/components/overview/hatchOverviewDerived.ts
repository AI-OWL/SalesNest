import type { TeamStats } from '@/features/hatch-admin/api';
import type { ModuleThroughputRow } from './hatchOverviewTypes';
import {
  getModulePerformanceStatus,
  MODULE_PASS_SCORE_THRESHOLD,
  modulePassRatePct,
} from '@/features/team/getModulePerformanceStatus';
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay';

type HeatCell = {
  module_id: string;
  module_title: string;
  user_id: string;
  rep_name: string;
  score: number | null;
  status: string;
  format?: ModuleThroughputRow['format'];
  workspace_health_status?: 'on_track' | 'at_risk' | 'behind' | null;
  course_id?: string | null;
  course_title?: string | null;
  order_index?: number | null;
};

/**
 * Aggregate heatmap cells into module performance rows.
 *
 * FLAG — unattempted vs attempted-and-failed:
 * Backend heatmap emits `passed` | `in_progress` | `not_started` only.
 * `completed` progress always maps to `passed` — there is no native `failed` status.
 * We treat a completed attempt with score &lt; {@link MODULE_PASS_SCORE_THRESHOLD} as
 * failed-for-pass-rate (counts in completed denominator, not in passed numerator).
 * In-progress is attempted-but-incomplete and is excluded from pass-rate denominator.
 */
export function aggregateModuleThroughput(
  heatmap: HeatCell[] | undefined,
  opts?: { limit?: number },
): ModuleThroughputRow[] {
  if (!heatmap?.length) return [];

  const byModule = new Map<
    string,
    {
      title: string;
      format?: ModuleThroughputRow['format'];
      orderIndex: number;
      courseId: string | null;
      courseTitle: string;
      passed: number;
      completed: number;
      inProgress: number;
      notStarted: number;
      scoreSum: number;
      scoreN: number;
    }
  >();

  let seenOrder = 0;
  for (const cell of heatmap) {
    const id = String(cell.module_id || '');
    if (!id) continue;
    const title = formatLibraryCourseTitle(String(cell.module_title || 'Module').trim() || 'Module');
    const cur = byModule.get(id) ?? {
      title,
      format: cell.format,
      orderIndex:
        typeof cell.order_index === 'number' && Number.isFinite(cell.order_index)
          ? cell.order_index
          : seenOrder++,
      courseId: cell.course_id ?? null,
      courseTitle: formatLibraryCourseTitle((cell.course_title || '').trim() || 'Program'),
      passed: 0,
      completed: 0,
      inProgress: 0,
      notStarted: 0,
      scoreSum: 0,
      scoreN: 0,
    };
    cur.title = title;
    if (cell.format && !cur.format) cur.format = cell.format;
    if (cell.course_id && !cur.courseId) cur.courseId = cell.course_id;
    if (cell.course_title?.trim()) cur.courseTitle = formatLibraryCourseTitle(cell.course_title.trim());
    if (typeof cell.order_index === 'number' && Number.isFinite(cell.order_index)) {
      cur.orderIndex = cell.order_index;
    }

    const st = String(cell.status || '').toLowerCase();
    const score =
      typeof cell.score === 'number' && Number.isFinite(cell.score) ? cell.score : null;

    if (st === 'passed') {
      // Backend: completed module → always "passed". Score decides pass-rate numerator.
      cur.completed += 1;
      if (score != null) {
        cur.scoreSum += score;
        cur.scoreN += 1;
        if (score >= MODULE_PASS_SCORE_THRESHOLD) cur.passed += 1;
      }
      // Completed without a measured score — counts as completed, not as passed.
    } else if (st === 'in_progress' || st === 'failed') {
      // `failed` reserved if the API ever emits it; today it does not.
      // In-progress = attempted but incomplete — excluded from pass-rate denominator.
      cur.inProgress += 1;
    } else {
      cur.notStarted += 1;
    }

    byModule.set(id, cur);
  }

  const rows: ModuleThroughputRow[] = [...byModule.entries()].map(([moduleId, v]) => {
    const assigned = v.completed + v.inProgress + v.notStarted;
    const avgScore = v.scoreN > 0 ? Math.round(v.scoreSum / v.scoreN) : null;
    // Pass rate: passed ÷ completed valid attempts — never ÷ assigned (excludes unattempted)
    const passRate = modulePassRatePct(v.passed, v.completed);

    const status = getModulePerformanceStatus({
      assignedCount: assigned,
      completedCount: v.completed,
      passedCount: v.passed,
      inProgressCount: v.inProgress,
      avgScore,
    });

    return {
      moduleId,
      title: v.title,
      passRate,
      avgScore,
      assignedCount: assigned,
      completedCount: v.completed,
      passedCount: v.passed,
      inProgressCount: v.inProgress,
      notStartedCount: v.notStarted,
      /** @deprecated use assignedCount — kept for older overview cards */
      repCount: assigned,
      format: v.format,
      status,
      orderIndex: v.orderIndex,
      courseId: v.courseId,
      courseTitle: v.courseTitle,
      /**
       * Requirement label: heatmap has no due date / sessions-required field.
       * "Rolling" was a hardcoded mask — surface "Ongoing" until real due/requirement data exists.
       */
      requirementLabel: 'Ongoing',
    };
  });

  rows.sort((a, b) => {
    const c = (a.courseTitle || '').localeCompare(b.courseTitle || '');
    if (c !== 0) return c;
    return (a.orderIndex ?? 0) - (b.orderIndex ?? 0);
  });
  const limit = opts?.limit ?? 10;
  if (!Number.isFinite(limit) || limit < 0) return rows;
  return rows.slice(0, limit);
}

export function cohortSegments(stats: TeamStats): { key: string; label: string; value: number; tone: string }[] {
  const total = Math.max(0, stats.total_enrolled);
  return [
    { key: 'progress', label: 'In progress', value: stats.in_progress, tone: 'bg-nestAccent' },
    { key: 'done', label: 'Completed', value: stats.completed, tone: 'bg-nestGreen' },
    { key: 'grad', label: 'Graduated', value: stats.graduated, tone: 'bg-emerald-600' },
  ].filter((s) => s.value > 0 || total === 0);
}
