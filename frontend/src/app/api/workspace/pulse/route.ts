import { NextResponse } from 'next/server';
import { rangeParam, requireSessionUser } from '@/lib/workspace/workspaceRouteAuth';

export async function GET(req: Request) {
  const auth = await requireSessionUser();
  if ('response' in auth) return auth.response;
  rangeParam(new URL(req.url).searchParams);
  return NextResponse.json({
    signals: [] as { type: string; dot: 'g' | 'a' | 'r' | 'b'; title: string; subtitle: string; action_url: string }[],
  });
}
