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
};

/** Hub category id → dashboard industry id (subset of keys in `useIndustryContextStore`). */
export const HUB_TO_DASHBOARD_INDUSTRY: Record<string, string> = {
  automobile: 'automobile',
  'real-estate': 'real_estate',
  saas: 'saas_b2b',
  insurance: 'financial_services',
  finance: 'financial_services',
  healthcare: 'healthcare',
  retail: 'real_estate',
  recruiting: 'recruitment',
};
