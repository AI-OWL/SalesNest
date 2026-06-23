import type {
  AnalyticsOverviewPayload,
  HatchRepProgressRow,
  HatchTeamHeatmapCell,
} from '@/features/hatch-admin/api';

function heatmapHasEngagement(cell: HatchTeamHeatmapCell): boolean {
  const status = String(cell.status ?? '').toLowerCase();
  return status === 'passed' || status === 'failed' || status === 'in_progress';
}

function repHasActivity(rep: HatchRepProgressRow): boolean {
  return (
    (rep.progress_percent ?? 0) > 0 ||
    (rep.completed_modules ?? 0) > 0 ||
    Boolean(rep.last_active_at) ||
    (rep.avg_score != null && rep.avg_score > 0)
  );
}

/** True when the overview has no meaningful learning activity to chart yet. */
export function isAnalyticsOverviewEmpty(
  overview:
    | Pick<
        AnalyticsOverviewPayload,
        'reps' | 'heatmap' | 'total_enrolled' | 'total_completed' | 'total_graduated'
      >
    | null
    | undefined,
): boolean {
  if (!overview) return false;

  const reps = overview.reps ?? [];
  const heatmap = overview.heatmap ?? [];

  if (reps.length === 0 && heatmap.length === 0) return true;

  const hasRepActivity = reps.some(repHasActivity);
  const hasHeatmapEngagement = heatmap.some(heatmapHasEngagement);
  const hasCompletions =
    (overview.total_completed ?? 0) > 0 || (overview.total_graduated ?? 0) > 0;

  return !hasRepActivity && !hasHeatmapEngagement && !hasCompletions;
}
