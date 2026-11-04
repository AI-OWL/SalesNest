import { api } from '@/lib/api/authFetch';

export type RepMonthlyGoal = {
  year: number;
  month: number;
  sales_amount: number | string;
  target_amount: number | string;
  exists: boolean;
  updated_at: string | null;
};

function moneyNumber(v: number | string): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function parseRepMonthlyGoal(data: RepMonthlyGoal): {
  year: number;
  month: number;
  sales: number;
  target: number;
  exists: boolean;
  updatedAt: string | null;
} {
  return {
    year: data.year,
    month: data.month,
    sales: moneyNumber(data.sales_amount),
    target: moneyNumber(data.target_amount),
    exists: Boolean(data.exists),
    updatedAt: data.updated_at,
  };
}

export async function fetchMyMonthlyGoal(year: number, month: number) {
  return api.get<RepMonthlyGoal>(`/api/rep-goals/me?year=${year}&month=${month}`);
}

export async function updateMyMonthlySales(year: number, month: number, salesAmount: number) {
  return api.put<RepMonthlyGoal>(`/api/rep-goals/me/sales?year=${year}&month=${month}`, {
    sales_amount: salesAmount,
  });
}

export async function updateMyMonthlyTarget(year: number, month: number, targetAmount: number) {
  return api.put<RepMonthlyGoal>(`/api/rep-goals/me/target?year=${year}&month=${month}`, {
    target_amount: targetAmount,
  });
}
