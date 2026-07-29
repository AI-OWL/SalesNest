import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import { aggregateModuleThroughput } from '@/features/hatch-admin/components/overview/hatchOverviewDerived';
import type { ModuleThroughputRow } from '@/features/hatch-admin/components/overview/hatchOverviewTypes';
import { type CommandCenterResponse, type TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import type { ModulePerformanceRow } from '@/components/ui/server-management-table';

const FORMAT_FALLBACK: ModulePerformanceRow['format'][] = ['live_sim', 'async', 'quiz', 'milestone', 'live_sim'];

function throughputToModuleRows(throughput: ModuleThroughputRow[], courseTitle: string): ModulePerformanceRow[] {
  return throughput.map((r, i) => {
    const code = r.moduleId.length > 14 ? `${r.moduleId.slice(0, 12)}…` : r.moduleId;
    const assigned = r.assignedCount;
    return {
      id: r.moduleId,
      number: String((r.orderIndex ?? i) + 1).padStart(2, '0'),
      moduleTitle: r.title,
      format: r.format ?? FORMAT_FALLBACK[i % FORMAT_FALLBACK.length]!,
      track: courseTitle || 'Program',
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
    const t = aggregateModuleThroughput(heat);
    if (t.length) return throughputToModuleRows(t, courseTitle);
  }
  return undefined;
}
