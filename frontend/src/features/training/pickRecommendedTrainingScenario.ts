import type { PlaygroundScenario } from '@/features/playground/api';
import type { TrainingHubCategory } from './trainingHubCatalog';
import { filterLibraryScenariosTwoTier } from './trainingHubTaxonomyFilter';
import type { TrainingHubCoachPreset } from './trainingCoachPlan';

function normalizeTitle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function findScenarioBySessionName(
  pool: PlaygroundScenario[],
  sessionName: string,
): PlaygroundScenario | null {
  const target = normalizeTitle(sessionName);
  if (!target) return null;

  const exact = pool.find((scenario) => normalizeTitle(scenario.title) === target);
  if (exact) return exact;

  return (
    pool.find((scenario) => {
      const title = normalizeTitle(scenario.title);
      return title.includes(target) || target.includes(title);
    }) ?? null
  );
}

export function pickRecommendedTrainingScenario(args: {
  assignedScenarios: PlaygroundScenario[];
  libraryScenarios: PlaygroundScenario[];
  filteredScenarios: PlaygroundScenario[];
  coachPreset?: TrainingHubCoachPreset | null;
  prioritySessionName?: string | null;
  category: TrainingHubCategory;
}): PlaygroundScenario | null {
  const {
    assignedScenarios,
    libraryScenarios,
    filteredScenarios,
    coachPreset,
    prioritySessionName,
    category,
  } = args;

  if (assignedScenarios.length > 0) return assignedScenarios[0];

  const catalog = [...assignedScenarios, ...libraryScenarios];
  if (prioritySessionName) {
    const replayMatch = findScenarioBySessionName(catalog, prioritySessionName);
    if (replayMatch) return replayMatch;
  }

  if (coachPreset?.focusId) {
    const subcategory =
      category.subcategories.find((sub) => sub.id === coachPreset.focusId) ?? null;
    const coachMatches = filterLibraryScenariosTwoTier({
      scenarios: libraryScenarios,
      category,
      subcategory,
    });
    if (coachMatches.length > 0) return coachMatches[0];
  }

  if (filteredScenarios.length > 0) return filteredScenarios[0];
  if (libraryScenarios.length > 0) return libraryScenarios[0];

  return null;
}
