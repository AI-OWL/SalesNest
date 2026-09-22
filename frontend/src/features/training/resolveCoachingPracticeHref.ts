import { getPlaygroundScenarios } from '@/features/playground/api';
import type { SessionCoachingData } from '@/components/training/SessionReviewView';
import {
  buildPracticeAgainHref,
  pickScenarioForCoaching,
  pickTrainingCaseFromCoaching,
  type PracticeAgainSessionMeta,
} from '@/features/training/practiceAgainHref';

export async function resolveCoachingPracticeHref(
  getToken: () => Promise<string | null>,
  sessionMeta: PracticeAgainSessionMeta,
  coaching: SessionCoachingData | null,
): Promise<string> {
  if (coaching?.status !== 'ready' || !coaching.scores) {
    return buildPracticeAgainHref(sessionMeta);
  }

  const token = await getToken();
  if (!token) return buildPracticeAgainHref(sessionMeta);

  const { scenarios, focus_areas = [] } = await getPlaygroundScenarios(token);
  const pick = pickScenarioForCoaching(scenarios, focus_areas, {
    scores: coaching.scores,
    improvements: coaching.improvements ?? [],
    next_steps: coaching.next_steps ?? [],
  });

  const scenarioId = pick?.id ?? scenarios[0]?.id;
  const meta: PracticeAgainSessionMeta = {
    ...sessionMeta,
    training_case: pickTrainingCaseFromCoaching(coaching.scores),
  };
  return buildPracticeAgainHref(meta, scenarioId);
}
