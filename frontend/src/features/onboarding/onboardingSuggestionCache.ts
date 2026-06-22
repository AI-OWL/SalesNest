import {
  fetchOnboardingStepSuggestions,
  type OnboardingSuggestionContext,
} from '@/features/onboarding/fetchOnboardingStepSuggestions';
import { isOnboardingEnrichmentReady } from '@/features/onboarding/onboardingEnrichmentReady';

type CacheEntry = { suggestions: string[]; hint: string | null };

const cache = new Map<string, CacheEntry>();
// RAG-seeded, document-grounded suggestions. Kept separate so they take priority and
// survive the fingerprint-based clearing of the heuristic/LLM suggestion cache.
const ragCache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<CacheEntry>>();
const listeners = new Set<() => void>();
let lastContextFingerprint = '';

function cacheKey(stepKey: string, questionKey: string): string {
  return `${stepKey}:${questionKey}`;
}

function notify(): void {
  listeners.forEach((fn) => fn());
}

/** All onboarding fields that use {@link OnboardingSuggestionField} or silent auto-fill. */
export const ONBOARDING_SUGGESTION_FIELDS: ReadonlyArray<{ stepKey: string; questionKey: string }> = [
  { stepKey: 'company_setup', questionKey: 'organization_name' },
  { stepKey: 'company_setup', questionKey: 'organization_name_detail' },
  { stepKey: 'company_setup', questionKey: 'industry_description' },
  { stepKey: 'company_setup', questionKey: 'industry_detail' },
  { stepKey: 'company_setup', questionKey: 'market_niche' },
  { stepKey: 'company_setup', questionKey: 'market_niche_detail' },
  { stepKey: 'sales_team', questionKey: 'geography' },
  { stepKey: 'sales_team', questionKey: 'team_structure' },
  { stepKey: 'icp', questionKey: 'ideal_customer_profile' },
  { stepKey: 'icp', questionKey: 'primary_buyer_role' },
  { stepKey: 'icp', questionKey: 'primary_buyer_first_call_priorities' },
  { stepKey: 'icp', questionKey: 'pain_points' },
  { stepKey: 'icp', questionKey: 'common_objections' },
  { stepKey: 'icp', questionKey: 'secondary_personas' },
  { stepKey: 'icp', questionKey: 'trigger_events' },
  { stepKey: 'products', questionKey: 'core_product_service' },
  { stepKey: 'products', questionKey: 'key_features_or_differentiators' },
  { stepKey: 'products', questionKey: 'top_competitors' },
  { stepKey: 'products', questionKey: 'deal_economics' },
  { stepKey: 'sales_process', questionKey: 'scripts_and_closing' },
  { stepKey: 'training', questionKey: 'top_performer_description' },
  { stepKey: 'training', questionKey: 'key_metrics' },
  { stepKey: 'training', questionKey: 'new_hire_failure_reasons' },
  { stepKey: 'communication', questionKey: 'core_values' },
  { stepKey: 'communication', questionKey: 'day_one_pride' },
  { stepKey: 'communication', questionKey: 'off_limits_topics' },
];

export function fingerprintOnboardingContext(ctx: OnboardingSuggestionContext): string {
  try {
    return JSON.stringify({
      enrich: ctx.enrichment?.sources_analyzed,
      ai: Boolean(ctx.enrichment?.ai_analysis),
      company_identity: ctx.company_identity,
      sales_team_block: ctx.sales_team_block,
      what_you_sell_block: ctx.what_you_sell_block,
      icp_block: ctx.icp_block,
      sales_process_block: ctx.sales_process_block,
      great_looks_block: ctx.great_looks_block,
      culture_block: ctx.culture_block,
    });
  } catch {
    return '';
  }
}

export function getCachedOnboardingSuggestions(
  stepKey: string,
  questionKey: string,
): CacheEntry | undefined {
  // Document-grounded RAG values win over heuristic/LLM suggestions.
  return ragCache.get(cacheKey(stepKey, questionKey)) ?? cache.get(cacheKey(stepKey, questionKey));
}

/**
 * Seed a document-grounded suggestion for a field (from the RAG AutofillMap).
 * Notifies subscribers so the silent auto-apply effect re-runs.
 */
export function seedRagSuggestion(
  stepKey: string,
  questionKey: string,
  suggestions: string[],
): void {
  const clean = suggestions.map((s) => s.trim()).filter(Boolean);
  if (!clean.length) return;
  ragCache.set(cacheKey(stepKey, questionKey), { suggestions: clean, hint: null });
  notify();
}

export function clearRagSuggestions(): void {
  ragCache.clear();
  notify();
}

export function subscribeOnboardingSuggestionCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function clearOnboardingSuggestionCache(): void {
  cache.clear();
  ragCache.clear();
  inflight.clear();
  lastContextFingerprint = '';
  notify();
}

export async function ensureOnboardingSuggestionCached(
  stepKey: string,
  questionKey: string,
  context: OnboardingSuggestionContext,
): Promise<CacheEntry> {
  const key = cacheKey(stepKey, questionKey);
  const hit = cache.get(key);
  if (hit) return hit;

  const pending = inflight.get(key);
  if (pending) return pending;

  const promise = fetchOnboardingStepSuggestions(stepKey, questionKey, context).then((res) => {
    const entry: CacheEntry = {
      suggestions: res.suggestions,
      hint: res.hint,
    };
    cache.set(key, entry);
    inflight.delete(key);
    notify();
    return entry;
  });

  inflight.set(key, promise);
  return promise;
}

/** Fire-and-forget: warm all suggestion caches after sources / enrichment are ready. */
export function prefetchOnboardingSuggestions(context: OnboardingSuggestionContext): void {
  if (!isOnboardingEnrichmentReady(context.enrichment)) return;

  const fp = fingerprintOnboardingContext(context);
  if (fp !== lastContextFingerprint) {
    cache.clear();
    inflight.clear();
    lastContextFingerprint = fp;
  }

  for (const { stepKey, questionKey } of ONBOARDING_SUGGESTION_FIELDS) {
    void ensureOnboardingSuggestionCached(stepKey, questionKey, context);
  }
}
