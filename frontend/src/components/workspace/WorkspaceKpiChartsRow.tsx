'use client';

import { useMemo } from 'react';

import { WorkspaceSkillMixDonutCard } from '@/components/workspace/WorkspaceSkillMixDonutCard';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import {
  SKILL_RADAR_DIMENSIONS,
  type CommandCenterResponse,
  type RepDetail,
  type SkillRadarDimension,
} from '@/features/hatch-admin/types/commandCenterTypes';
import { HorizontalBarBig, type HorizontalBarBigMetric, type HorizontalBarDatum } from '@/components/ui/horizontal-bar-big';

function rangeStrFromDays(days: number): '7d' | '30d' | '90d' {
  if (days <= 7) return '7d';
  if (days >= 90) return '90d';
  return '30d';
}

function daysFromRangeKey(key: string): number {
  if (key === '7d') return 7;
  if (key === '90d') return 90;
  return 30;
}

function repAvg(rep: RepDetail): number {
  return Math.round(
    SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + rep.dimensions[d], 0) / SKILL_RADAR_DIMENSIONS.length,
  );
}

function avgDims(reps: RepDetail[]): Record<SkillRadarDimension, number> {
  const out = {} as Record<SkillRadarDimension, number>;
  for (const dim of SKILL_RADAR_DIMENSIONS) {
    if (!reps.length) out[dim] = 0;
    else out[dim] = Math.round(reps.reduce((s, r) => s + r.dimensions[dim], 0) / reps.length);
  }
  return out;
}

const FALLBACK_CHART: HorizontalBarDatum[] = [
  { key: 'Discovery', data: 62 },
  { key: 'Objections', data: 58 },
  { key: 'Closing', data: 55 },
  { key: 'Rapport', data: 72 },
  { key: 'Clarity', data: 68 },
  { key: 'Pacing', data: 64 },
];

export type WorkspaceKpiChartsRowProps = {
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  rangeDays: number;
  onRangeDaysChange: (days: number) => void;
};

/**
 * Equal split below KPIs: skill trajectory (line chart) + rep cohort clustering.
 */
export function WorkspaceKpiChartsRow({ dashboard, cc, rangeDays, onRangeDaysChange }: WorkspaceKpiChartsRowProps) {
  const rangeKey = rangeStrFromDays(rangeDays);

  const chartData = useMemo((): HorizontalBarDatum[] => {
    if (!cc.rep_details.length) return FALLBACK_CHART;
    const avg = avgDims(cc.rep_details);
    return SKILL_RADAR_DIMENSIONS.map((d) => ({ key: d, data: avg[d] }))
      .sort((a, b) => b.data - a.data)
      .slice(0, 6);
  }, [cc.rep_details]);

  const statLeft = useMemo(() => {
    const n = cc.pipeline.learning.length;
    const delta = cc.metrics.active_reps_delta ?? 0;
    return {
      label: 'In ramp',
      count: n || Math.max(0, dashboard.team_stats.in_progress),
      deltaPct: Math.min(99, Math.abs(delta) || 8),
      comparisonText:
        n > 0 ? `${n} rep${n === 1 ? '' : 's'} in learning tracks` : 'Pipeline fills as enrollments sync',
      trend: (cc.metrics.active_reps_delta ?? 0) >= 0 ? ('up' as const) : ('down' as const),
    };
  }, [cc.metrics.active_reps_delta, cc.pipeline.learning.length, dashboard.team_stats.in_progress]);

  const statRight = useMemo(() => {
    const n = Math.max(0, cc.sessions_this_week);
    const deltaPct = Math.min(24, Math.max(2, Math.round(cc.metrics.sim_mastery_pct / 5)));
    return {
      label: 'Sessions (week)',
      count: n || Math.max(1, Math.round(dashboard.team_stats.total_enrolled * 0.2)),
      deltaPct,
      comparisonText: 'Rolling voice + sim activity for the workspace',
      trend: 'up' as const,
    };
  }, [cc.metrics.sim_mastery_pct, cc.sessions_this_week, dashboard.team_stats.total_enrolled]);

  const metrics = useMemo((): HorizontalBarBigMetric[] => {
    const d = cc.metrics.avg_days_to_ready;
    const sim = cc.metrics.sim_mastery_pct;
    const mod = cc.metrics.active_modules;
    return [
      { id: 'ready', label: 'Avg days to first sim', value: `${d}d`, trend: d <= 14 ? 'down' : 'up', delay: 0 },
      { id: 'mastery', label: 'Sim mastery (team)', value: `${sim}%`, trend: sim >= 70 ? 'up' : 'down', delay: 0.05 },
      { id: 'modules', label: 'Active modules', value: String(mod), trend: 'up', delay: 0.1 },
    ];
  }, [cc.metrics.active_modules, cc.metrics.avg_days_to_ready, cc.metrics.sim_mastery_pct]);

  return (
    <section aria-label="Skill trajectory and rep cohorts" className="min-w-0">
      <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">Practice pulse</p>
          <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
            Skills vs cohort shape
          </h2>
        </div>
        <p className="max-w-[min(100%,48ch)] text-[11px] leading-relaxed text-[color:var(--t3)]">
          Same time range on the left; on the right, skill-mix donut from the same averages — cohorts sit in the row
          above.
        </p>
      </div>

      <div className="grid min-h-0 min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 lg:items-stretch lg:gap-5">
        <div className="flex min-h-[400px] min-w-0 flex-col lg:min-h-[440px]">
          <HorizontalBarBig
            className="min-h-0 flex-1"
            title="Skill mix"
            subtitle="Team average by dimension — line connects the story across skills."
            rangeValue={rangeKey}
            rangeOptions={[
              { value: '7d', label: 'Last 7 days' },
              { value: '30d', label: 'Last 30 days' },
              { value: '90d', label: 'Last 90 days' },
            ]}
            onRangeChange={(v) => onRangeDaysChange(daysFromRangeKey(v))}
            chartData={chartData}
            statLeft={statLeft}
            statRight={statRight}
            metrics={metrics}
          />
        </div>
        <div className="flex min-h-[400px] min-w-0 flex-col lg:min-h-[440px]">
          <WorkspaceSkillMixDonutCard chartData={chartData} className="min-h-0 flex-1" />
        </div>
      </div>
    </section>
  );
}
