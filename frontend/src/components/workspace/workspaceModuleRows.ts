import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import { aggregateModuleThroughput } from '@/features/hatch-admin/components/overview/hatchOverviewDerived';
import type { ModuleThroughputRow } from '@/features/hatch-admin/components/overview/hatchOverviewTypes';
import { type CommandCenterResponse, type TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import type { ModulePerformanceRow } from '@/components/ui/server-management-table';

const FORMAT_FALLBACK: ModulePerformanceRow['format'][] = ['live_sim', 'async', 'quiz', 'milestone', 'live_sim'];

function healthFromPassRate(passRate: number): ModulePerformanceRow['status'] {
  if (passRate >= 72) return 'on_track';
  if (passRate >= 46) return 'at_risk';
  return 'behind';
}

function throughputToModuleRows(throughput: ModuleThroughputRow[], courseTitle: string): ModulePerformanceRow[] {
  return throughput.map((r, i) => {
    const pct = r.avgScore ?? r.passRate;
    const code = r.moduleId.length > 14 ? `${r.moduleId.slice(0, 12)}…` : r.moduleId;
    return {
      id: r.moduleId,
      number: String(i + 1).padStart(2, '0'),
      moduleTitle: r.title,
      format: r.format ?? FORMAT_FALLBACK[i % FORMAT_FALLBACK.length]!,
      track: courseTitle || 'Program',
      cohortLabel: `${r.repCount} rep${r.repCount === 1 ? '' : 's'} · ${r.passRate}% passed`,
      moduleCode: code,
      targetDate: 'Rolling',
      completionPct: Math.min(100, Math.max(0, pct)),
      status: r.healthStatus ?? healthFromPassRate(r.passRate),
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
