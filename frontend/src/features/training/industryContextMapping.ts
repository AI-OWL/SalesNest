/**
 * Maps dashboard Industry Context (home) ↔ Training Hub catalog category ids.
 */

export const DASHBOARD_INDUSTRY_TO_HUB: Record<string, string> = {
  automobile: 'automobile',
  real_estate: 'real-estate',
  saas_b2b: 'saas',
  financial_services: 'finance',
  healthcare: 'healthcare',
  recruitment: 'recruiting',
  consumer_retail: 'retail',
};

/** Match backend PlaygroundService._hub_id_from_profile fallback (`automobile`). */
export function resolveDashboardIndustryToHub(industryContextId: string): string {
  const key = String(industryContextId || '')
    .trim()
    .toLowerCase()
    .replace(/-/g, '_');
  return DASHBOARD_INDUSTRY_TO_HUB[key] ?? 'automobile';
}

/** Hub category id → dashboard industry id (subset of keys in `useIndustryContextStore`). */
export const HUB_TO_DASHBOARD_INDUSTRY: Record<string, string> = {
  automobile: 'automobile',
  'real-estate': 'real_estate',
  saas: 'saas_b2b',
  insurance: 'financial_services',
  finance: 'financial_services',
  healthcare: 'healthcare',
  retail: 'consumer_retail',
  recruiting: 'recruitment',
};
