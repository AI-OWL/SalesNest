import { NextResponse } from 'next/server';
import { rangeParam, requireSessionUser } from '@/lib/workspace/workspaceRouteAuth';

/** Stub — honors `range` for cache alignment; workspace UI falls back to command-center reps when empty. */
export async function GET(req: Request) {
  const auth = await requireSessionUser();
  if ('response' in auth) return auth.response;
  const { searchParams } = new URL(req.url);
  rangeParam(searchParams);
  const z = { pitch: 0, discovery: 0, objections: 0, closing: 0, followup: 0, tone: 0 };
  return NextResponse.json({ team_avg: z, top_performer: z, top_name: '' });
}
