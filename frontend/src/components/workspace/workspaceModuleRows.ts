import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import { aggregateModuleThroughput } from '@/features/hatch-admin/components/overview/hatchOverviewDerived';
import type { ModuleThroughputRow } from '@/features/hatch-admin/components/overview/hatchOverviewTypes';
import {
  SKILL_RADAR_DIMENSIONS,
  type CommandCenterResponse,
  type RepDetail,
  type TeamAnalyticsLite,
} from '@/features/hatch-admin/types/commandCenterTypes';
import type { ModulePerformanceRow } from '@/components/ui/server-management-table';

function repAvg(rep: RepDetail): number {
  return Math.round(
    SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + rep.dimensions[d], 0) / SKILL_RADAR_DIMENSIONS.length,
  );
}

const FORMAT_ROTATION: ModulePerformanceRow['format'][] = ['live_sim', 'async', 'quiz', 'milestone', 'live_sim'];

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
      format: FORMAT_ROTATION[i % FORMAT_ROTATION.length]!,
      track: courseTitle || 'Program',
      cohortLabel: `${r.repCount} enrollments · ${r.passRate}% passed`,
      moduleCode: code,
      targetDate: 'Rolling',
      completionPct: Math.min(100, Math.max(0, pct)),
      status: healthFromPassRate(r.passRate),
    };
  });
}

function repModuleRows(reps: RepDetail[], courseTitle: string): ModulePerformanceRow[] {
  const map = new Map<string, number[]>();
  for (const rep of reps) {
    const key = rep.moduleLabel?.trim() || 'Current track';
    const cur = map.get(key) ?? [];
    cur.push(repAvg(rep));
    map.set(key, cur);
  }
  return [...map.entries()]
    .map(([title, scores], i) => {
      const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      const status: ModulePerformanceRow['status'] =
        avg >= 72 ? 'on_track' : avg >= 50 ? 'at_risk' : 'behind';
      return {
        id: `lbl-${i}-${title.slice(0, 24)}`,
        number: String(i + 1).padStart(2, '0'),
        moduleTitle: title,
        format: FORMAT_ROTATION[i % FORMAT_ROTATION.length]!,
        track: courseTitle,
        cohortLabel: `${scores.length} rep${scores.length === 1 ? '' : 's'} · avg score ${avg}%`,
        moduleCode: `PATH-${String(i + 1).padStart(2, '0')}`,
        targetDate: 'Rolling',
        completionPct: Math.min(100, Math.max(0, avg)),
        status,
      };
    })
    .sort((a, b) => b.completionPct - a.completionPct)
    .slice(0, 8);
}

export function buildModulePerformanceRows(
  teamAnalytics: TeamAnalyticsLite,
  dashboard: EnhancedDashboardData,
  cc: CommandCenterResponse,
): ModulePerformanceRow[] | undefined {
  const courseTitle = dashboard.course_summary?.title?.trim() || 'Active program';
  const heat = teamAnalytics?.heatmap;
  if (heat?.length) {
    const t = aggregateModuleThroughput(heat);
    if (t.length) return throughputToModuleRows(t, courseTitle);
  }
  if (cc.rep_details.length) return repModuleRows(cc.rep_details, courseTitle);
  return undefined;
}
