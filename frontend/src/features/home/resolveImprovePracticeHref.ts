import { getPlaygroundScenarios } from '@/features/playground/api';
import {
  buildPracticeAgainHref,
  pickScenarioForCoaching,
} from '@/features/training/practiceAgainHref';
import type { ScoreBreakdown } from '@/components/training/SessionReviewView';

const NEUTRAL_SCORES: ScoreBreakdown = {
  overall: 70,
  tonality: 70,
  pacing: 70,
  objection_handling: 65,
  talk_listen_ratio: 70,
};

/** Map an improve-area line to a Training Hub practice deep link (real scenario when possible). */
export async function resolveImprovePracticeHref(
  getToken: () => Promise<string | null>,
  improveLine: string,
): Promise<string> {
  const fallback = '/training#training-hub-practice';
  const line = improveLine.trim();
  if (!line) return fallback;

  try {
    const token = await getToken();
    if (!token) return fallback;
    const { scenarios, focus_areas = [] } = await getPlaygroundScenarios(token);
    if (!scenarios.length) return fallback;

    const pick = pickScenarioForCoaching(scenarios, focus_areas, {
      scores: NEUTRAL_SCORES,
      improvements: [line],
      next_steps: [],
    });
    return buildPracticeAgainHref({}, pick?.id ?? scenarios[0]?.id);
  } catch {
    return fallback;
  }
}
