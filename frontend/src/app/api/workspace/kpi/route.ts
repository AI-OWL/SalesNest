import { NextResponse } from 'next/server';
import { rangeParam, requireSessionUser } from '@/lib/workspace/workspaceRouteAuth';

/** Contract for GET /api/workspace/kpi — body filled server-side when analytics are wired. */
export async function GET(req: Request) {
  const auth = await requireSessionUser();
  if ('response' in auth) return auth.response;
  const { searchParams } = new URL(req.url);
  rangeParam(searchParams);
  /* Placeholder analytics — replace with real aggregates when wired */
  return NextResponse.json({
    enrolled: 24,
    avg_completion: 67,
    sessions_week: 148,
    graduated: 9,
    deltas: {
      enrolled: 6,
      completion: 12,
      sessions: 31,
      graduated: 3,
    },
  });
}
