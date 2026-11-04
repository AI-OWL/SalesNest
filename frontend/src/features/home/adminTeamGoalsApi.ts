import { api } from '@/lib/api/authFetch';

export type TeamRepGoalRow = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  sales_amount: number | string;
  target_amount: number | string;
  exists: boolean;
  updated_at: string | null;
};

export type TeamMonthlyGoal = {
  year: number;
  month: number;
  sales_total: number | string;
  target_total: number | string;
  reps_reported: number;
  reps_total: number;
  rows: TeamRepGoalRow[];
};

function money(v: number | string): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function parseTeamMonthlyGoal(data: TeamMonthlyGoal) {
  return {
    year: data.year,
    month: data.month,
    salesTotal: money(data.sales_total),
    targetTotal: money(data.target_total),
    repsReported: data.reps_reported,
    repsTotal: data.reps_total,
    rows: (data.rows ?? []).map((r) => ({
      userId: String(r.user_id),
      fullName: r.full_name,
      email: r.email,
      sales: money(r.sales_amount),
      target: money(r.target_amount),
      exists: Boolean(r.exists),
      updatedAt: r.updated_at,
    })),
  };
}

export async function fetchTeamMonthlyGoals(year: number, month: number) {
  return api.get<TeamMonthlyGoal>(`/api/rep-goals/team?year=${year}&month=${month}`);
}

export type TeamTargetUpdateItem = {
  user_id: string;
  target_amount: number;
};

export async function saveTeamMonthlyTargets(
  year: number,
  month: number,
  targets: TeamTargetUpdateItem[],
) {
  return api.put<TeamMonthlyGoal>(
    `/api/rep-goals/team/targets?year=${year}&month=${month}`,
    { targets },
  );
}
