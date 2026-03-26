/**
 * Marketing landing page toggles.
 * Pricing is hidden by default. Set `NEXT_PUBLIC_SHOW_LANDING_PRICING=true` to show
 * the Pricing nav link and pricing section on `/`.
 */
export const SHOW_LANDING_PRICING =
  process.env.NEXT_PUBLIC_SHOW_LANDING_PRICING === 'true'
