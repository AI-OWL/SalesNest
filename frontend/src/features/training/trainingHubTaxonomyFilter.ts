import type { PlaygroundFocusArea, PlaygroundScenario } from '@/features/playground/api';
import {
  filterScenariosByCategory,
  filterScenariosBySubcategory,
  type TrainingHubCategory,
  type TrainingHubSubcategory,
} from './trainingHubCatalog';

/** DNA chip match — trusts backend focus_ids when present. */
export function scenarioMatchesDnaFocus(
  scenario: PlaygroundScenario,
  area: PlaygroundFocusArea,
): boolean {
  const ids = scenario.focus_ids ?? [];
  if (ids.length > 0) {
    return ids.includes(area.id);
  }
  const tags = (scenario.tags ?? []).map((t) => t.toLowerCase());
  if (tags.includes(area.id.toLowerCase())) return true;
  const hay = `${scenario.title} ${scenario.description ?? ''} ${tags.join(' ')}`.toLowerCase();
  const label = (area.label || '').trim().toLowerCase();
  if (label.length >= 4 && hay.includes(label)) return true;
  const needles = (area.needles ?? []).map((n) => n.toLowerCase()).filter((n) => n.length >= 4);
  const hits = needles.filter((n) => hay.includes(n)).length;
  return hits >= 2;
}

export type TwoTierFilterArgs = {
  scenarios: PlaygroundScenario[];
  category: TrainingHubCategory;
  dnaArea?: PlaygroundFocusArea | null;
  subcategory?: TrainingHubSubcategory | null;
};

/**
 * Two-tier Training Hub filter.
 * - Industry category narrows the pool (widens to full library only if category is empty).
 * - DNA chip and industry subcategory both apply when set (AND).
 */
export function filterLibraryScenariosTwoTier({
  scenarios,
  category,
  dnaArea = null,
  subcategory = null,
}: TwoTierFilterArgs): PlaygroundScenario[] {
  const inCat = filterScenariosByCategory(scenarios, category);
  let pool = inCat.length > 0 ? inCat : scenarios;

  if (dnaArea) {
    pool = pool.filter((s) => scenarioMatchesDnaFocus(s, dnaArea));
  }

  if (subcategory) {
    // Keep AND semantics: empty subcategory match stays empty (do not fall back).
    pool = filterScenariosBySubcategory(pool, subcategory);
  }

  return pool;
}
