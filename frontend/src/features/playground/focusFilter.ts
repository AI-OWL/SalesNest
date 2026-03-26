import type { PlaygroundScenario } from './api';

/**
 * Maps /training/playground?focus=… keys to keywords matched against
 * scenario title, description, and tags (same intent as training hub quick chips).
 */
export const PLAYGROUND_FOCUS_KEYWORDS: Record<string, string[]> = {
  cold_call: ['cold', 'outbound', 'prospect', 'opening', 'first call'],
  objections: ['objection', 'pushback', 'concern', 'hesitat', 'stall'],
  enterprise_closing: ['enterprise', 'closing', 'close', 'executive', 'vp ', 'c-level', 'procurement'],
  discovery: ['discovery', 'qualif', 'question', 'pain', 'needs'],
  demo: ['demo', 'walkthrough', 'tour', 'show'],
  'price-defense': ['price', 'budget', 'cost', 'expensive', 'roi', 'discount'],
  'competitive-mode': ['competitor', 'competitive', 'switch', 'vendor', 'incumbent'],
  'buyer-enablement': ['champion', 'enablement', 'internal', 'committee', 'stakeholder'],
};

export function filterScenariosByFocus(
  scenarios: PlaygroundScenario[],
  focusKey: string | null
): PlaygroundScenario[] {
  if (!focusKey || !scenarios.length) return scenarios;

  const needles = PLAYGROUND_FOCUS_KEYWORDS[focusKey];
  const normalizedFocus = focusKey.replace(/-/g, ' ').toLowerCase();

  return scenarios.filter((s) => {
    const hay = `${s.title} ${s.description ?? ''} ${(s.tags || []).join(' ')}`.toLowerCase();
    if (needles?.length) {
      return needles.some((n) => hay.includes(n.toLowerCase()));
    }
    return hay.includes(normalizedFocus);
  });
}
