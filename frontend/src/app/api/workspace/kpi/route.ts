import { NextResponse } from 'next/server';
import { rangeParam, requireSessionUser } from '@/lib/workspace/workspaceRouteAuth';

export async function GET(req: Request) {
  const auth = await requireSessionUser();
  if ('response' in auth) return auth.response;
  const { searchParams } = new URL(req.url);
  rangeParam(searchParams);
  return NextResponse.json({
    enrolled: 0,
    avg_completion: 0,
    sessions_week: 0,
    graduated: 0,
    deltas: { enrolled: 0, completion: 0, sessions: 0, graduated: 0 },
  });
}
