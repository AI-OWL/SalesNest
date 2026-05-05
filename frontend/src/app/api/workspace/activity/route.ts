import { NextResponse } from 'next/server';
import { requireSessionUser } from '@/lib/workspace/workspaceRouteAuth';

export async function GET(req: Request) {
  const auth = await requireSessionUser();
  if ('response' in auth) return auth.response;
  const limit = Math.min(10, Math.max(1, Number(new URL(req.url).searchParams.get('limit')) || 4));
  return NextResponse.json({
    items: [] as { id: string; type: string; title: string; subtitle: string; time: string }[],
    limit,
  });
}
