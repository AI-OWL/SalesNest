import { NextResponse } from 'next/server';
import { requireSessionUser } from '@/lib/workspace/workspaceRouteAuth';

export async function GET() {
  const auth = await requireSessionUser();
  if ('response' in auth) return auth.response;
  const z = { pitch: 0, discovery: 0, objections: 0, closing: 0, followup: 0, tone: 0 };
  return NextResponse.json({ team_avg: z, top_performer: z, top_name: '' });
}
