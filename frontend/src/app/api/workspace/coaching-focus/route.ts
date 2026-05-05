import { NextResponse } from 'next/server';
import { requireSessionUser } from '@/lib/workspace/workspaceRouteAuth';

export async function GET() {
  const auth = await requireSessionUser();
  if ('response' in auth) return auth.response;
  return NextResponse.json({
    reps: [] as {
      id: string;
      name: string;
      subtitle: string;
      status: 'Inactive' | 'Dropping' | 'Not started';
    }[],
  });
}
