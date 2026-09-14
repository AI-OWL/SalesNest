/**
 * Stripe catalog used by `/pricing` checkout.
 *
 * KNOWN GAP (billing infrastructure — not owner Settings):
 * Pro and Enterprise `priceId` / `annualPriceId` values are placeholders
 * (`price_*_PLACEHOLDER`). Listed dollar amounts are not live Stripe prices.
 * Do not show them as invoices or add a Portfolio Settings Billing tab until
 * real Price IDs are wired. Seat occupancy vs plan limit is real today via
 * `PLAN_LIMITS` in invitations + owner Cost Analysis (`/owner/cost-analysis`).
 */
export const STRIPE_API_VERSION = '2024-12-18.acacia';

// Plan Configuration (Update price IDs when ready)
export const STRIPE_PLANS = {
  FREE: {
    id: 'free',
    name: 'Free',
    priceId: null, // No Stripe price for free tier
    price: 0,
    interval: null,
    features: [
      '3 Skills Available',
      '5 Difficulty Levels per skill',
      'Basic Analytics',
      'Community Support',
    ],
    limits: {
      maxSkills: 3,
      maxLevels: 5,
      advancedAnalytics: false,
      prioritySupport: false,
    },
  },
  PRO: {
    id: 'pro',
    name: 'Pro',
    priceId: 'price_PRO_MONTHLY_PLACEHOLDER', // TODO: Replace with real Stripe price ID
    annualPriceId: 'price_PRO_ANNUAL_PLACEHOLDER', // TODO: Replace with real Stripe price ID
    price: 29, // Placeholder price
    annualPrice: 290, // Placeholder (save $58/year)
    interval: 'month',
    features: [
      'All 6 Skills Unlocked',
      'All 10 Difficulty Levels',
      'Advanced Analytics & Reports',
      'Performance Tracking',
      'Email Support',
    ],
    limits: {
      maxSkills: 6,
      maxLevels: 10,
      advancedAnalytics: true,
      prioritySupport: false,
    },
  },
  ENTERPRISE: {
    id: 'enterprise',
    name: 'Enterprise',
    priceId: 'price_ENT_MONTHLY_PLACEHOLDER', // TODO: Replace with real Stripe price ID
    annualPriceId: 'price_ENT_ANNUAL_PLACEHOLDER', // TODO: Replace with real Stripe price ID
    price: 99, // Placeholder price
    annualPrice: 990, // Placeholder (save $198/year)
    interval: 'month',
    features: [
      'Everything in Pro',
      'Team Management (up to 10 users)',
      'Custom Personas',
      'API Access',
      'Priority Support',
      'Dedicated Account Manager',
    ],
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

// Type exports
export type PlanType = keyof typeof STRIPE_PLANS;
export type PlanConfig = (typeof STRIPE_PLANS)[PlanType];

// Helper functions
export function getPlanConfig(planType: PlanType): PlanConfig {
  return STRIPE_PLANS[planType];
}

export function isPremiumPlan(planType: PlanType): boolean {
  return planType === 'PRO' || planType === 'ENTERPRISE';
}

export function canAccessFeature(
  planType: PlanType,
  feature: keyof PlanConfig['limits']
): boolean {
  const plan = getPlanConfig(planType);
  return plan.limits[feature] === true || typeof plan.limits[feature] === 'number';
}

export function getMaxLevels(planType: PlanType): number {
  return getPlanConfig(planType).limits.maxLevels;
}

export function getMaxSkills(planType: PlanType): number {
  return getPlanConfig(planType).limits.maxSkills;
}

// Stripe price ID lookup (for webhooks)
export function getPlanTypeFromPriceId(priceId?: string): PlanType | null {
  if (!priceId) return null;

  // Check PRO plan
  if (
    priceId === STRIPE_PLANS.PRO.priceId ||
    priceId === STRIPE_PLANS.PRO.annualPriceId
  ) {
    return 'PRO';
  }

  // Check ENTERPRISE plan
  if (
    priceId === STRIPE_PLANS.ENTERPRISE.priceId ||
    priceId === STRIPE_PLANS.ENTERPRISE.annualPriceId
  ) {
    return 'ENTERPRISE';
  }

  // Default to FREE for any unrecognized price ID
  return 'FREE';
}