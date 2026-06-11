import type { TeamStats } from '@/features/hatch-admin/api';
import type { ModuleThroughputRow } from './hatchOverviewTypes';

type HeatCell = {
  module_id: string;
  module_title: string;
  user_id: string;
  rep_name: string;
  score: number | null;
  status: string;
  format?: 'live_sim' | 'async' | 'quiz' | 'milestone';
  workspace_health_status?: 'on_track' | 'at_risk' | 'behind' | null;
};

export function aggregateModuleThroughput(heatmap: HeatCell[] | undefined): ModuleThroughputRow[] {
  if (!heatmap?.length) return [];

  const byModule = new Map<
    string,
    {
      title: string;
      format?: ModuleThroughputRow['format'];
      healthStatus?: ModuleThroughputRow['healthStatus'];
      passed: number;
      failed: number;
      notStarted: number;
      scoreSum: number;
      scoreN: number;
    }
  >();

  for (const cell of heatmap) {
    const id = String(cell.module_id || '');
    if (!id) continue;
    const title = String(cell.module_title || 'Module').trim() || 'Module';
    const cur = byModule.get(id) ?? {
      title,
      format: cell.format,
      passed: 0,
      failed: 0,
      notStarted: 0,
      scoreSum: 0,
      scoreN: 0,
    };
    cur.title = title;
    if (cell.format && !cur.format) cur.format = cell.format;
    if (cell.workspace_health_status && !cur.healthStatus) {
      cur.healthStatus = cell.workspace_health_status;
    }
    const st = String(cell.status || '').toLowerCase();
    if (st === 'passed') cur.passed += 1;
    else if (st === 'failed') cur.failed += 1;
    else cur.notStarted += 1;
    if (typeof cell.score === 'number' && Number.isFinite(cell.score)) {
      cur.scoreSum += cell.score;
      cur.scoreN += 1;
    }
    byModule.set(id, cur);
  }

  const rows: ModuleThroughputRow[] = [...byModule.entries()].map(([moduleId, v]) => {
    const denom = v.passed + v.failed + v.notStarted;
    const passRate = denom > 0 ? Math.round((v.passed / denom) * 100) : 0;
    const avgScore = v.scoreN > 0 ? Math.round(v.scoreSum / v.scoreN) : null;
    return {
      moduleId,
      title: v.title,
      passRate,
      avgScore,
      repCount: denom,
      format: v.format,
      healthStatus: v.healthStatus,
    };
  });

  rows.sort((a, b) => b.passRate - a.passRate || b.repCount - a.repCount);
  return rows.slice(0, 10);
}

export function cohortSegments(stats: TeamStats): { key: string; label: string; value: number; tone: string }[] {
  const total = Math.max(0, stats.total_enrolled);
  return [
    { key: 'progress', label: 'In progress', value: stats.in_progress, tone: 'bg-nestAccent' },
    { key: 'done', label: 'Completed', value: stats.completed, tone: 'bg-nestGreen' },
    { key: 'grad', label: 'Graduated', value: stats.graduated, tone: 'bg-emerald-600' },
  ].filter((s) => s.value > 0 || total === 0);
}
