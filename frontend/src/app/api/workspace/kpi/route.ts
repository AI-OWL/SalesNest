import { NextResponse } from 'next/server';
import { rangeParam, requireSessionUser } from '@/lib/workspace/workspaceRouteAuth';

/** Placeholder KPIs keyed by range so the workspace strip responds to 7D / 30D / 90D until real aggregates ship. */
const KPI_BY_RANGE = {
  '7d': {
    enrolled: 11,
    avg_completion: 61,
    sessions_week: 36,
    graduated: 2,
    deltas: { enrolled: 2, completion: 5, sessions: 7, graduated: 1 },
  },
  '30d': {
    enrolled: 24,
    avg_completion: 67,
    sessions_week: 148,
    graduated: 9,
    deltas: { enrolled: 6, completion: 12, sessions: 31, graduated: 3 },
  },
  '90d': {
    enrolled: 29,
    avg_completion: 72,
    sessions_week: 156,
    graduated: 14,
    deltas: { enrolled: 4, completion: 9, sessions: 28, graduated: 5 },
  },
} as const;

/** Contract for GET /api/workspace/kpi — body filled server-side when analytics are wired. */
export async function GET(req: Request) {
  const auth = await requireSessionUser();
  if ('response' in auth) return auth.response;
  const { searchParams } = new URL(req.url);
  const range = rangeParam(searchParams);
  return NextResponse.json(KPI_BY_RANGE[range]);
}
