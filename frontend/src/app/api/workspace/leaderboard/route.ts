import { NextResponse } from 'next/server';
import { rangeParam, requireSessionUser } from '@/lib/workspace/workspaceRouteAuth';

export async function GET(req: Request) {
  const auth = await requireSessionUser();
  if ('response' in auth) return auth.response;
  rangeParam(new URL(req.url).searchParams);
  return NextResponse.json({
    reps: [] as {
      id: string;
      name: string;
      initials: string;
      role: string;
      score: number;
      xp: number;
      completion_pct: number;
      week_delta: number | null;
      rank: number;
    }[],
  });
}
