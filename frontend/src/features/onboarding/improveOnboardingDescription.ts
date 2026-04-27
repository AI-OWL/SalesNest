import { api } from '@/lib/api/authFetch';

export type ImproveDescriptionBody = {
  text: string;
  company_name: string;
  industry: string;
};

/**
 * Public onboarding endpoint (no JWT). Use during team signup before auth completes.
 */
export async function postOnboardingImproveDescription(
  body: ImproveDescriptionBody,
) {
  return api.post<{ improved: string }>('/api/onboarding/improve-description', body, {
    skipAuth: true,
    timeoutMs: 30_000,
  });
}
