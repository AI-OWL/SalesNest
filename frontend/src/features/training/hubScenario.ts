import type { PlaygroundScenario } from '@/features/playground/api';
import type { PredefinedScenarioCard } from './api/trainingHubPredefined';

/** Scenario row in Training Hub grid (playground DNA and/or predefined catalog). */
export type TrainingHubMergedScenario = PlaygroundScenario & {
  source: 'playground' | 'predefined';
};

export function predefinedCardToGridScenario(card: PredefinedScenarioCard): TrainingHubMergedScenario {
  return {
    id: card.id,
    title: card.title,
    description: card.card_description,
    difficulty: card.difficulty,
    tags: [...card.tags, `focus:${card.focus_area}`],
    persona_name: 'Prospect',
    persona_disc_type: null,
    sort_order: -1,
    created_at: new Date(0).toISOString(),
    estimated_duration_minutes: card.estimated_duration_minutes,
    source: 'predefined',
  };
}
