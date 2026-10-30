import type { EnhancedDashboardData, HatchTeamHeatmapCell } from '@/features/hatch-admin/api';
import { aggregateModuleThroughput } from '@/features/hatch-admin/components/overview/hatchOverviewDerived';
import type { ModuleThroughputRow } from '@/features/hatch-admin/components/overview/hatchOverviewTypes';
import { type CommandCenterResponse, type TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import type { ModulePerformanceRow, RepPerformanceRow } from '@/components/ui/server-management-table';
import {
  getModulePerformanceStatus,
  MODULE_PASS_SCORE_THRESHOLD,
  modulePassRatePct,
} from '@/features/team/getModulePerformanceStatus';
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay';

const FORMAT_FALLBACK: ModulePerformanceRow['format'][] = ['live_sim', 'async', 'quiz', 'milestone', 'live_sim'];

function throughputToModuleRows(throughput: ModuleThroughputRow[], fallbackTitle: string): ModulePerformanceRow[] {
  return throughput.map((r, i) => {
    const code = r.moduleId.length > 14 ? `${r.moduleId.slice(0, 12)}…` : r.moduleId;
    const assigned = r.assignedCount;
    const courseTitle = formatLibraryCourseTitle(r.courseTitle?.trim() || fallbackTitle);
    return {
      id: r.moduleId,
      number: String((r.orderIndex ?? i) + 1).padStart(2, '0'),
      moduleTitle: formatLibraryCourseTitle(r.title),
      format: r.format ?? FORMAT_FALLBACK[i % FORMAT_FALLBACK.length]!,
      track: courseTitle,
      courseId: r.courseId ?? null,
      assignedCount: assigned,
      completedCount: r.completedCount,
      passedCount: r.passedCount,
      inProgressCount: r.inProgressCount,
      participationPrimary: `${assigned} rep${assigned === 1 ? '' : 's'} assigned`,
      participationSecondary: `${r.completedCount} completed · ${r.passedCount} passed`,
      moduleCode: code,
      requirementLabel: r.requirementLabel || 'Ongoing',
      avgScore: r.avgScore,
      passRate: r.passRate,
      status: r.status,
    };
  });
}

export function buildModulePerformanceRows(
  teamAnalytics: TeamAnalyticsLite,
  dashboard: EnhancedDashboardData,
  _cc: CommandCenterResponse,
): ModulePerformanceRow[] | undefined {
  const courseTitle = dashboard.course_summary?.title?.trim() || 'Active program';
  const heat = teamAnalytics?.heatmap;
  if (heat?.length) {
    // No row cap here — the table has its own pagination, and capping at a fixed
    // count cut course groups off mid-list once a team had more than ~10 modules.
    const t = aggregateModuleThroughput(heat, { limit: Number.POSITIVE_INFINITY });
    if (t.length) return throughputToModuleRows(t, courseTitle);
  }
  return undefined;
}

/** Full heatmap rollup for Courses analytics (no 10-row dashboard cap). */
export function modulePerformanceRowsFromHeatmap(
  heatmap: HatchTeamHeatmapCell[] | undefined,
  courseTitle = 'Program',
): ModulePerformanceRow[] {
  if (!heatmap?.length) return [];
  const t = aggregateModuleThroughput(heatmap, { limit: Number.POSITIVE_INFINITY });
  return throughputToModuleRows(t, courseTitle);
}

/**
 * Aggregate the same heatmap cells per rep instead of per module, for the
 * "By rep" view of the Module performance table.
 *
 * Cell-level `started_at`/`completed_at` aren't in the heatmap, so this view shows
 * counts, score, and pass rate only — the per-module timeframe comes from a
 * lazy `fetchRepDetailedProgress` call when a rep row is opened (see RepDetailBody).
 */
export function buildRepPerformanceRows(heatmap: HatchTeamHeatmapCell[] | undefined): RepPerformanceRow[] {
  if (!heatmap?.length) return [];

  const byRep = new Map<
    string,
    {
      name: string;
      courseId: string | null;
      courseTitle: string;
      passed: number;
      completed: number;
      inProgress: number;
      notStarted: number;
      scoreSum: number;
      scoreN: number;
      modules: RepPerformanceRow['modules'];
    }
  >();

  for (const cell of heatmap) {
    const userId = String(cell.user_id || '');
    if (!userId) continue;
    const cur = byRep.get(userId) ?? {
      name: cell.rep_name?.trim() || 'Rep',
      courseId: cell.course_id ?? null,
      courseTitle: formatLibraryCourseTitle((cell.course_title || '').trim() || 'Program'),
      passed: 0,
      completed: 0,
      inProgress: 0,
      notStarted: 0,
      scoreSum: 0,
      scoreN: 0,
      modules: [],
    };

    const st = String(cell.status || '').toLowerCase();
    const score = typeof cell.score === 'number' && Number.isFinite(cell.score) ? cell.score : null;
    let moduleStatus: 'passed' | 'in_progress' | 'not_started' = 'not_started';

    if (st === 'passed') {
      cur.completed += 1;
      moduleStatus = 'passed';
      if (score != null) {
        cur.scoreSum += score;
        cur.scoreN += 1;
        if (score >= MODULE_PASS_SCORE_THRESHOLD) cur.passed += 1;
      }
    } else if (st === 'in_progress' || st === 'failed') {
      cur.inProgress += 1;
      moduleStatus = 'in_progress';
    } else {
      cur.notStarted += 1;
    }

    cur.modules.push({
      moduleId: String(cell.module_id || ''),
      moduleTitle: formatLibraryCourseTitle(String(cell.module_title || 'Module').trim() || 'Module'),
      orderIndex: typeof cell.order_index === 'number' && Number.isFinite(cell.order_index) ? cell.order_index : 0,
      status: moduleStatus,
      score,
      format: cell.format,
    });

    byRep.set(userId, cur);
  }

  const rows: RepPerformanceRow[] = [...byRep.entries()].map(([userId, v]) => {
    const totalModules = v.completed + v.inProgress + v.notStarted;
    const avgScore = v.scoreN > 0 ? Math.round(v.scoreSum / v.scoreN) : null;
    const passRate = modulePassRatePct(v.passed, v.completed);
    const status = getModulePerformanceStatus({
      assignedCount: totalModules,
      completedCount: v.completed,
      passedCount: v.passed,
      inProgressCount: v.inProgress,
      avgScore,
    });
    return {
      id: userId,
      name: v.name,
      courseId: v.courseId,
      track: v.courseTitle,
      totalModules,
      completedModules: v.completed,
      passedModules: v.passed,
      inProgressModules: v.inProgress,
      avgScore,
      passRate,
      status,
      modules: [...v.modules].sort((a, b) => a.orderIndex - b.orderIndex),
    };
  });

  rows.sort((a, b) => a.name.localeCompare(b.name));
  return rows;
}
