import { api } from '@/lib/api/authFetch';

export type OnboardingSuggestionContext = {
  company_identity?: Record<string, unknown>;
  enrichment?: Record<string, unknown>;
  sales_team_block?: Record<string, unknown>;
  what_you_sell_block?: Record<string, unknown>;
  icp_block?: Record<string, unknown>;
  sales_process_block?: Record<string, unknown>;
  great_looks_block?: Record<string, unknown>;
  culture_block?: Record<string, unknown>;
};

export async function fetchOnboardingStepSuggestions(
  stepKey: string,
  questionKey: string,
  context: OnboardingSuggestionContext,
): Promise<{ suggestions: string[]; hint: string | null }> {
  const { data, error } = await api.post<{
    suggestions: string[];
    hint?: string | null;
  }>('/api/onboarding/step-suggestions', {
    step_key: stepKey,
    question_key: questionKey,
    context,
  });
  if (error || !data) {
    return { suggestions: [], hint: null };
  }
  return {
    suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
    hint: data.hint ?? null,
  };
}
