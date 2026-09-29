/**
 * SalesNest published plans (source of truth for the UI).
 * Live Stripe Price IDs live on the API (STRIPE_PRICE_*). Checkout never
 * trusts these dollar amounts as paid — FastAPI + Stripe webhooks do.
 */

export const STRIPE_API_VERSION = '2024-12-18.acacia';

export type PlanId = 'none' | 'starter' | 'growth' | 'pro' | 'enterprise';
/** @deprecated Use PlanId. Kept so older UpgradeModal callers still type-check. */
export type PlanType = PlanId | 'FREE' | 'PRO' | 'ENTERPRISE';

export const MIN_SEATS = 3;
export const ANNUAL_DISCOUNT_PCT = 10;

export const SALESNEST_PLANS = {
  starter: {
    id: 'starter' as const,
    name: 'Starter',
    price: 69,
    annualPrice: 745.2,
    annualEffective: 62.1,
    minSeats: MIN_SEATS,
    voiceMinutes: 50,
    callCapture: 4,
    courses: 3,
    contactSales: false,
    features: [
      'Full product: Company Information, onboarding, AI course generation',
      '50 voice minutes per rep / month',
      '4 call-capture reviews per rep / month',
      '3 Hatch courses per organization / month',
      'No setup or onboarding fee',
    ],
  },
  growth: {
    id: 'growth' as const,
    name: 'Growth',
    price: 99,
    annualPrice: 1069.2,
    annualEffective: 89.1,
    minSeats: MIN_SEATS,
    voiceMinutes: 100,
    callCapture: 8,
    courses: 8,
    contactSales: false,
    features: [
      'Everything in Starter',
      '100 voice minutes per rep / month',
      '8 call-capture reviews per rep / month',
      '8 Hatch courses per organization / month',
      'No setup or onboarding fee',
    ],
  },
  pro: {
    id: 'pro' as const,
    name: 'Pro',
    price: 149,
    annualPrice: 1609.2,
    annualEffective: 134.1,
    minSeats: MIN_SEATS,
    voiceMinutes: 175,
    callCapture: 15,
    courses: 20,
    contactSales: false,
    features: [
      'Everything in Growth',
      '175 voice minutes per rep / month',
      '15 call-capture reviews per rep / month, priority analysis',
      'Full Hatch generation (soft cap 20 / org / month)',
      'No setup or onboarding fee',
    ],
  },
  enterprise: {
    id: 'enterprise' as const,
    name: 'Enterprise',
    price: 0,
    annualPrice: 0,
    annualEffective: 0,
    minSeats: MIN_SEATS,
    voiceMinutes: 175,
    callCapture: 15,
    courses: null as number | null,
    contactSales: true,
    features: [
      'Custom seats, minutes, and call-capture volume',
      'SSO, SLA, and dedicated capacity',
      'One contract across every location',
      'No setup or onboarding fee',
    ],
  },
} as const;

/** Legacy catalog shape used by UpgradeModal. Maps onto Growth / Pro / Enterprise. */
export const STRIPE_PLANS = {
  FREE: {
    id: 'none',
    name: 'No plan',
    priceId: null,
    price: 0,
    interval: null,
    features: SALESNEST_PLANS.starter.features.slice(0, 3),
    limits: { maxSkills: 3, maxLevels: 5, advancedAnalytics: false, prioritySupport: false },
  },
  PRO: {
    id: 'pro',
    name: SALESNEST_PLANS.pro.name,
    priceId: null,
    annualPriceId: null,
    price: SALESNEST_PLANS.pro.price,
    annualPrice: SALESNEST_PLANS.pro.annualPrice,
    interval: 'month',
    features: SALESNEST_PLANS.pro.features,
    limits: { maxSkills: 6, maxLevels: 10, advancedAnalytics: true, prioritySupport: false },
  },
  ENTERPRISE: {
    id: 'enterprise',
    name: SALESNEST_PLANS.enterprise.name,
    priceId: null,
    annualPriceId: null,
    price: SALESNEST_PLANS.enterprise.price,
    annualPrice: SALESNEST_PLANS.enterprise.annualPrice,
    interval: 'month',
    features: SALESNEST_PLANS.enterprise.features,
    limits: {
      maxSkills: 6,
      maxLevels: 10,
      advancedAnalytics: true,
      prioritySupport: true,
      teamSeats: 10,
      customPersonas: true,
      apiAccess: true,
    },
  },
} as const;

export type LegacyPlanConfig = (typeof STRIPE_PLANS)[keyof typeof STRIPE_PLANS];
export type PlanConfig = LegacyPlanConfig;

export function normalizePlanId(value?: string | null): PlanId {
  const raw = (value || 'none').toLowerCase();
  if (raw === 'free') return 'none';
  if (raw === 'starter' || raw === 'growth' || raw === 'pro' || raw === 'enterprise') return raw;
  if (raw === 'none') return 'none';
  return 'none';
}

export function getPlanConfig(planType: PlanType): PlanConfig {
  if (planType === 'FREE' || planType === 'none') return STRIPE_PLANS.FREE;
  if (planType === 'ENTERPRISE' || planType === 'enterprise') return STRIPE_PLANS.ENTERPRISE;
  return STRIPE_PLANS.PRO;
}

export function isPremiumPlan(planType: PlanType): boolean {
  const id = normalizePlanId(String(planType));
  return id === 'starter' || id === 'growth' || id === 'pro' || id === 'enterprise';
}

export function canAccessFeature(planType: PlanType, feature: keyof PlanConfig['limits']): boolean {
  const plan = getPlanConfig(planType);
  return plan.limits[feature] === true || typeof plan.limits[feature] === 'number';
}

export function getMaxLevels(planType: PlanType): number {
  return getPlanConfig(planType).limits.maxLevels;
}

export function getMaxSkills(planType: PlanType): number {
  return getPlanConfig(planType).limits.maxSkills;
}

export function getPlanTypeFromPriceId(_priceId?: string): PlanType | null {
  return null;
}
