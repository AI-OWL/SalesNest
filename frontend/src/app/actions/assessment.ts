'use server';

import { tracedFetch } from '@/lib/server/tracedFetch';

export type CandidateView = {
  title: string; company: string; candidate: string; buyer: string; buyer_title: string; brief: string; goal: string;
  status: 'invited' | 'in_progress' | 'scoring' | 'completed'; expires_at: string;
  transcript: { role: 'buyer' | 'candidate'; text: string }[]; turns_left: number; can_finish: boolean; ended: boolean;
};
export type CandidateResult = { data: CandidateView; error?: never; gone?: never } | { data?: never; error: string; gone: boolean };

const STEPS = { view: '', start: '/start', reply: '/reply', finish: '/finish' };

/** The candidate's only way in. No session or cookies are forwarded, just the assessment token. */
export async function assessmentStep(token: string, step: keyof typeof STEPS, turn?: { message: string; turn: number }): Promise<CandidateResult> {
  if (typeof token !== 'string' || !/^[\w-]{20,100}$/.test(token) || !Object.hasOwn(STEPS, step)) {
    return { error: 'This assessment link is invalid or has expired', gone: true };
  }
  try {
    const res = await tracedFetch(`/api/assess${STEPS[step]}`, {
      method: step === 'view' ? 'GET' : 'POST',
      headers: { 'X-Assessment-Token': token, 'Content-Type': 'application/json' },
      body: step === 'reply' ? JSON.stringify({ message: String(turn?.message ?? ''), turn: Number(turn?.turn) }) : undefined,
      signal: AbortSignal.timeout(120_000),
    });
    const body = await res.json().catch(() => null);
    if (res.ok && body) return { data: body };
    return { error: typeof body?.detail === 'string' ? body.detail : 'Something went wrong. Try again.', gone: res.status === 404 };
  } catch {
    return { error: "Couldn't reach the assessment. Try again.", gone: false };
  }
}
