import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import { aggregateModuleThroughput } from '@/features/hatch-admin/components/overview/hatchOverviewDerived';
import type { ModuleThroughputRow } from '@/features/hatch-admin/components/overview/hatchOverviewTypes';
import { type CommandCenterResponse, type TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import type { ModulePerformanceRow } from '@/components/ui/server-management-table';

const FORMAT_FALLBACK: ModulePerformanceRow['format'][] = ['live_sim', 'async', 'quiz', 'milestone', 'live_sim'];

/** Company DNA / overview modules use voice assessment , show Mic like other live sims. */
function isCompanyDnaModuleTitle(title: string): boolean {
  const t = title.trim().toLowerCase();
  if (!t) return false;
  return (
    /company\s*(dna|info)/i.test(t) ||
    /understanding\s+(the\s+)?company/i.test(t) ||
    /company\s+overview/i.test(t) ||
    t === 'who we are' ||
    t === 'about the company' ||
    t === 'about company'
  );
}

function resolveModuleFormat(
  format: ModuleThroughputRow['format'] | undefined,
  title: string,
  index: number,
): ModulePerformanceRow['format'] {
  if (isCompanyDnaModuleTitle(title)) return 'live_sim';
  return format ?? FORMAT_FALLBACK[index % FORMAT_FALLBACK.length]!;
}

function throughputToModuleRows(throughput: ModuleThroughputRow[], courseTitle: string): ModulePerformanceRow[] {
  return throughput.map((r, i) => {
    const code = r.moduleId.length > 14 ? `${r.moduleId.slice(0, 12)}…` : r.moduleId;
    const assigned = r.assignedCount;
    return {
      id: r.moduleId,
      number: String((r.orderIndex ?? i) + 1).padStart(2, '0'),
      moduleTitle: r.title,
      format: resolveModuleFormat(r.format, r.title, i),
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
