import type { PlaygroundScenario } from './api';

/** Org-generated playground cards use UUID ids; catalog scenarios use slug ids. */
const PLAYGROUND_SCENARIO_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Training Hub predefined catalog scenario (not AI/org-generated cards). */
export function isPredefinedPlaygroundScenario(
  scenario: Pick<PlaygroundScenario, 'id' | 'source'>,
): boolean {
  if (scenario.source === 'predefined') return true;
  return !PLAYGROUND_SCENARIO_UUID_RE.test(scenario.id.trim());
}
