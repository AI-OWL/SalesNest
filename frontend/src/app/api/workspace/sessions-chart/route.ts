import { NextResponse } from 'next/server';
import { rangeParam, requireSessionUser } from '@/lib/workspace/workspaceRouteAuth';

export async function GET(req: Request) {
  const auth = await requireSessionUser();
  if ('response' in auth) return auth.response;
  const { searchParams } = new URL(req.url);
  rangeParam(searchParams);
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => ({
    label,
    this_week: [12, 18, 22, 20, 28, 15, 8][i] ?? 10,
    last_week: [10, 14, 16, 18, 20, 12, 6][i] ?? 8,
  }));
  return NextResponse.json({ days });
}
