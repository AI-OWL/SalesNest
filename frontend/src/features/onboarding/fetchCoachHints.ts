import { api } from '@/lib/api/authFetch';
import { buildLocalCoachHints } from '@/features/onboarding/localCoachHints';

export type CoachHints = {
  source: 'heuristic' | 'ai';
  headline: string;
  bullets: string[];
};

export async function fetchOnboardingCoachHints(
  path: 'individual' | 'team',
  payload: Record<string, unknown>
): Promise<CoachHints> {
  const { data, error } = await api.post<CoachHints>(
    '/api/onboarding/coach-hints',
    {
      path,
      payload,
    },
    { skipAuth: true, timeoutMs: 15000 }
  );
  if (data && !error) return data;
  return buildLocalCoachHints(path, payload);
}
