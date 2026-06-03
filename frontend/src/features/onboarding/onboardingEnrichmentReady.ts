/** True when onboarding has source data usable for auto-fill / suggestions. */
export function isOnboardingEnrichmentReady(enrichment: unknown): boolean {
  if (!enrichment || typeof enrichment !== 'object') return false;
  const e = enrichment as Record<string, unknown>;
  if (e.ai_analysis != null && typeof e.ai_analysis === 'object') return true;
  if (e.sources_analyzed === true) return true;
  if (Array.isArray(e.scraped_url_excerpts) && e.scraped_url_excerpts.length > 0) return true;
  if (Array.isArray(e.document_excerpts) && e.document_excerpts.length > 0) return true;
  return false;
}
