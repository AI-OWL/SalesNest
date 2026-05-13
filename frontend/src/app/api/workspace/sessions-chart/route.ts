import { NextResponse } from 'next/server';
import { rangeParam, requireSessionUser } from '@/lib/workspace/workspaceRouteAuth';

export async function GET(req: Request) {
  const auth = await requireSessionUser();
  if ('response' in auth) return auth.response;
  const { searchParams } = new URL(req.url);
  rangeParam(searchParams);
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => ({
    label,
    this_week: 0,
    last_week: 0,
  }));
  return NextResponse.json({ days });
}
