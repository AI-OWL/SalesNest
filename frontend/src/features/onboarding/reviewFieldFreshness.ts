import type { RagCompanyHealth, RagFreshness } from '@/features/onboarding/rag/onboardingRagApi';

const SEVERITY: Record<RagFreshness, number> = {
  fresh: 0,
  unknown_age: 1,
  likely_stale: 2,
  manually_flagged: 3,
};

export const FRESHNESS_LABEL: Record<RagFreshness, string> = {
  fresh: 'Fresh',
  unknown_age: 'Confirm this is current',
  likely_stale: 'This may be outdated',
  manually_flagged: 'Flagged as outdated',
};

/**
 * Worst freshness across the extracted fields that feed one review row, or null when none
 * of them were extracted (the row's value came from somewhere other than documents).
 */
export function reviewFieldFreshness(
  ragFieldKeys: readonly string[],
  health: RagCompanyHealth | null | undefined,
): RagFreshness | null {
  if (!health?.fields) return null;
  let worst: RagFreshness | null = null;
  for (const key of ragFieldKeys) {
    const entry = health.fields[key];
    if (!entry) continue;
    if (worst === null || SEVERITY[entry.freshness] > SEVERITY[worst]) worst = entry.freshness;
  }
  return worst;
}
