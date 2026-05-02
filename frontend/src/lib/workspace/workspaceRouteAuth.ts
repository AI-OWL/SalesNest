import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

export type SessionUserResult =
  | { user: { id: string; email?: string | null } }
  | { response: NextResponse };

export async function requireSessionUser(): Promise<SessionUserResult> {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }
  return { user: { id: user.id, email: user.email } };
}

export function rangeParam(searchParams: URLSearchParams): '7d' | '30d' | '90d' {
  const r = (searchParams.get('range') ?? '30d').toLowerCase();
  if (r === '7d' || r === '7') return '7d';
  if (r === '90d' || r === '90') return '90d';
  return '30d';
}
