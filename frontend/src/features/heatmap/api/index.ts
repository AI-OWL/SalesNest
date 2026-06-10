/**
 * Skill Heatmap API Client
 */
import { authFetch } from '@/lib/api/authFetch';

export interface TeamHeatmapCell {
  rep_id: string;
  rep_name: string;
  skill_id: string;
  skill_name: string;
  score: number;
  delta: number | null;
  sample_size: number;
}

export interface TeamHeatmapResponse {
  cells: TeamHeatmapCell[];
  skills: Array<{ id: string; name: string }>;
  reps: Array<{ id: string; name: string }>;
}

export interface RepHeatmapCell {
  skill_id: string;
  skill_name: string;
  score: number;
  delta: number | null;
  trend_slope: number | null;
  contributors: {
    training: number;
    ai: number;
    feedback: number;
  };
}

export interface RepHeatmapResponse {
  rep_id: string;
  rep_name: string;
  cells: RepHeatmapCell[];
  period_start: string;
  period_end: string;
}

export interface CellDetailResponse {
  rep_id: string;
  rep_name: string;
  skill_id: string;
  skill_name: string;
  current_score: number;
  delta: number | null;
  trend_slope: number | null;
  sample_size: number;
  timeseries: Array<{ date: string; score: number }>;
  distribution: {
    p10: number;
    p50: number;
    p90: number;
    mean: number;
    std: number;
  };
  contributors: {
    training: number;
    ai: number;
    feedback: number;
  };
  top_sessions: Array<{
    session_id: string;
    date: string;
    module_name: string | null;
    training_norm: number;
    ai_norm: number;
    feedback_norm: number | null;
  }>;
}

export interface HeatmapFilters {
  team_id?: string;
  role_id?: string;
  start_date?: string;
  end_date?: string;
}

/**
 * Get team heatmap data
 */
export async function getTeamHeatmap(filters: HeatmapFilters = {}): Promise<TeamHeatmapResponse> {
  const params = new URLSearchParams();
  if (filters.team_id) params.append('team_id', filters.team_id);
  if (filters.role_id) params.append('role_id', filters.role_id);
  if (filters.start_date) params.append('start_date', filters.start_date);
  if (filters.end_date) params.append('end_date', filters.end_date);

  const { data, error, status } = await authFetch<TeamHeatmapResponse>(`/api/heatmap/team?${params.toString()}`);
  if (error || !data) {
    throw new Error(error || 'Failed to fetch team heatmap');
  }
  return data;
}

/**
 * Get rep heatmap data
 */
export async function getRepHeatmap(
  repId?: string,
  filters: Omit<HeatmapFilters, 'team_id' | 'role_id'> = {}
): Promise<RepHeatmapResponse> {
  const params = new URLSearchParams();
  if (repId) params.append('rep_id', repId);
  if (filters.start_date) params.append('start_date', filters.start_date);
  if (filters.end_date) params.append('end_date', filters.end_date);

  const { data, error, status } = await authFetch<RepHeatmapResponse>(`/api/heatmap/rep?${params.toString()}`);
  if (error || !data) {
    throw new Error(error || 'Failed to fetch rep heatmap');
  }
  return data;
}

/**
 * Get cell detail data
 */
export async function getCellDetail(
  repId: string,
  skillId: string,
  filters: Omit<HeatmapFilters, 'team_id' | 'role_id'> = {}
): Promise<CellDetailResponse> {
  const params = new URLSearchParams();
  params.append('rep_id', repId);
  params.append('skill_id', skillId);
  if (filters.start_date) params.append('start_date', filters.start_date);
  if (filters.end_date) params.append('end_date', filters.end_date);

  const { data, error, status } = await authFetch<CellDetailResponse>(`/api/heatmap/cell-detail?${params.toString()}`);
  if (error || !data) {
    throw new Error(error || 'Failed to fetch cell detail');
  }
  return data;
}

/**
 * Trigger score recomputation (admin only)
 */
export async function recomputeScores(
  startDate: string,
  endDate: string,
  teamId?: string,
  repId?: string
): Promise<{ message: string; recomputed: number }> {
  const { data, error, status } = await authFetch<{ message: string; recomputed: number }>(
    `/api/heatmap/recompute`,
    {
      method: 'POST',
      body: JSON.stringify({
        start_date: startDate,
        end_date: endDate,
        team_id: teamId,
        rep_id: repId,
      }),
    }
  );

  if (error || !data) {
    throw new Error(error || 'Failed to recompute scores');
  }
  return data;
}

