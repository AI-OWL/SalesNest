import type { ScoreBreakdown } from '@/components/training/SessionReviewView';
import type { PlaygroundFocusArea, PlaygroundScenario } from '@/features/playground/api';
import type { CoachingMetricKey } from '@/features/training/coachingMetricDetail';

export type PracticeAgainSessionMeta = {
  scenario_id?: string;
  call_direction?: string;
  training_case?: string;
};

export type PracticeCoachingContext = {
  scores: ScoreBreakdown;
  improvements: string[];
  next_steps: string[];
};

const PRACTICE_METRICS: CoachingMetricKey[] = [
  'tonality',
  'pacing',
  'objection_handling',
  'talk_listen_ratio',
];

const METRIC_FOCUS_IDS: Record<CoachingMetricKey, string[]> = {
  tonality: ['icp-role', 'rapport', 'discovery'],
  pacing: ['discovery', 'icp-role'],
  objection_handling: ['objections', 'pricing'],
  talk_listen_ratio: ['discovery', 'icp-role', 'qualification'],
};

const METRIC_TERMS: Record<CoachingMetricKey, string[]> = {
  tonality: ['rapport', 'tone', 'opening', 'confidence', 'warm', 'personable', 'energy'],
  pacing: ['pace', 'timing', 'flow', 'pause', 'wait', 'monologue'],
  objection_handling: ['objection', 'pushback', 'budget', 'price', 'competitor', 'concern', 'hesitat'],
  talk_listen_ratio: ['discovery', 'listen', 'question', 'qualify', 'ask', 'curious'],
};

const STOP_WORDS = new Set([
  'that',
  'this',
  'with',
  'from',
  'your',
  'have',
  'more',
  'into',
  'when',
  'what',
  'they',
  'them',
  'then',
  'will',
  'been',
  'were',
  'about',
  'call',
  'next',
  'time',
  'practice',
  'try',
  'work',
]);

export function parsePracticeAgainMeta(metadata: unknown): PracticeAgainSessionMeta {
  const meta =
    metadata && typeof metadata === 'object' ? (metadata as Record<string, unknown>) : {};
  const scenarioId = typeof meta.scenario_id === 'string' ? meta.scenario_id.trim() : '';
  const dir = typeof meta.call_direction === 'string' ? meta.call_direction.trim() : '';
  const trainingCase = typeof meta.training_case === 'string' ? meta.training_case.trim() : '';
  return {
    scenario_id: scenarioId || undefined,
    call_direction: dir === 'inbound' || dir === 'outbound' ? dir : undefined,
    training_case:
      trainingCase === 'typical' ||
      trainingCase === 'worst_case' ||
      trainingCase === 'best_case'
        ? trainingCase
        : undefined,
  };
}

export function buildPracticeAgainHref(
  meta: PracticeAgainSessionMeta,
  scenarioIdOverride?: string,
): string {
  const scenarioId = (scenarioIdOverride ?? meta.scenario_id ?? '').trim();
  const params = new URLSearchParams();
  if (scenarioId) params.set('scenario', scenarioId);
  if (meta.call_direction === 'inbound' || meta.call_direction === 'outbound') {
    params.set('call_direction', meta.call_direction);
  }
  if (
    meta.training_case === 'typical' ||
    meta.training_case === 'worst_case' ||
    meta.training_case === 'best_case'
  ) {
    params.set('training_case', meta.training_case);
  }
  const q = params.toString();
  return `/training${q ? `?${q}` : ''}#training-hub-practice`;
}

export function practiceAgainHrefHasScenario(href: string): boolean {
  try {
    const url = new URL(href, 'http://local');
    return Boolean(url.searchParams.get('scenario')?.trim());
  } catch {
    return href.includes('scenario=');
  }
}

export function pickTrainingCaseFromCoaching(
  scores: ScoreBreakdown,
): 'typical' | 'worst_case' | 'best_case' {
  const weakest = weakestPracticeMetric(scores);
  const w = scores[weakest];
  if (w < 55) return 'worst_case';
  if (scores.overall >= 82) return 'best_case';
  return 'typical';
}

export function weakestPracticeMetric(scores: ScoreBreakdown): CoachingMetricKey {
  let weakest: CoachingMetricKey = 'tonality';
  let min = scores.tonality;
  for (const key of PRACTICE_METRICS) {
    const v = scores[key];
    if (v < min) {
      min = v;
      weakest = key;
    }
  }
  return weakest;
}

function tokenizeCoachingLines(lines: string[]): string[] {
  const tokens = new Set<string>();
  for (const line of lines) {
    for (const raw of line.toLowerCase().split(/[^a-z0-9]+/)) {
      const w = raw.trim();
      if (w.length < 4 || STOP_WORDS.has(w)) continue;
      tokens.add(w);
    }
  }
  return [...tokens];
}

function inferFocusIdsFromCoaching(
  lines: string[],
  focusAreas: PlaygroundFocusArea[],
): string[] {
  const hay = lines.join(' ').toLowerCase();
  const ids = new Set<string>();
  for (const area of focusAreas) {
    const label = area.label?.toLowerCase() ?? '';
    if (label && hay.includes(label)) ids.add(area.id);
    for (const needle of area.needles ?? []) {
      const n = needle.trim().toLowerCase();
      if (n.length >= 3 && hay.includes(n)) ids.add(area.id);
    }
  }
  return [...ids];
}

function scenarioHaystack(scenario: PlaygroundScenario): string {
  return `${scenario.title} ${scenario.description ?? ''} ${(scenario.tags ?? []).join(' ')}`.toLowerCase();
}

/**
 * Pick a Training Hub scenario from coaching gaps (areas to improve + next steps + weakest score).
 */
export function pickScenarioForCoaching(
  scenarios: PlaygroundScenario[],
  focusAreas: PlaygroundFocusArea[],
  ctx: PracticeCoachingContext,
): PlaygroundScenario | null {
  if (!scenarios.length) return null;

  const coachingLines = [...ctx.improvements, ...ctx.next_steps].filter(Boolean);
  const tokens = tokenizeCoachingLines(coachingLines);
  const focusFromText = inferFocusIdsFromCoaching(coachingLines, focusAreas);
  const weakest = weakestPracticeMetric(ctx.scores);
  const focusFromMetric = METRIC_FOCUS_IDS[weakest];
  const metricTerms = METRIC_TERMS[weakest];
  const targetFocus = new Set([...focusFromText, ...focusFromMetric]);

  let best: PlaygroundScenario | null = null;
  let bestScore = -1;

  for (const scenario of scenarios) {
    const hay = scenarioHaystack(scenario);
    let score = 0;

    for (const tok of tokens) {
      if (hay.includes(tok)) score += 4;
    }

    for (const fid of targetFocus) {
      if (scenario.focus_ids?.includes(fid)) score += 6;
    }

    for (const term of metricTerms) {
      if (hay.includes(term)) score += 2;
    }

    if (scenario.source === 'assigned') score += 3;
    if (!scenario.completed) score += 2;
    if (scenario.completed) score -= 1;

    if (score > bestScore) {
      bestScore = score;
      best = scenario;
    }
  }

  if (best && bestScore > 0) return best;

  const assignedOpen = scenarios.find((s) => s.source === 'assigned' && !s.completed);
  if (assignedOpen) return assignedOpen;

  return scenarios[0] ?? null;
}

/** @deprecated Use pickScenarioForCoaching */
export function pickScenarioForPracticeGap(
  scenarios: PlaygroundScenario[],
  scores: ScoreBreakdown,
): PlaygroundScenario | null {
  return pickScenarioForCoaching(scenarios, [], {
    scores,
    improvements: [],
    next_steps: [],
  });
}
