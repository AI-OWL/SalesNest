/** Published SalesNest plans — matches docs/SalesNest Pricing Plan.md */

export type LandingPlan = {
  id: string
  name: string
  description: string
  /** Dollars per rep per month. */
  monthlyPerSeat: number | null
  /** Effective $/rep/mo when billed annually (10% off). */
  annualPerSeatMonth: number | null
  /** Billed once per year, per rep. */
  annualBilledPerSeat: number | null
  features: string[]
  featured?: boolean
  badge?: string
  cta: string
  href: string
}

export const LANDING_PLANS: LandingPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    description: 'A single rooftop that wants the full product, with room to practice.',
    monthlyPerSeat: 69,
    annualPerSeatMonth: 62.1,
    annualBilledPerSeat: 745.2,
    features: [
      'Full product — DNA, onboarding, AI courses',
      '50 voice minutes per rep / month',
      '4 call-capture reviews per rep / month',
      '3 Hatch courses per organization / month',
      '3 course regenerations included',
      'Lesson video included',
      'Minimum 3 seats',
    ],
    cta: 'Start with Starter',
    href: '/lp/request-demo?plan=starter',
  },
  {
    id: 'growth',
    name: 'Growth',
    description: 'For teams making call review a weekly habit, not a one-off.',
    monthlyPerSeat: 99,
    annualPerSeatMonth: 89.1,
    annualBilledPerSeat: 1069.2,
    featured: true,
    badge: 'Most used',
    features: [
      'Everything in Starter',
      '100 voice minutes per rep / month',
      '8 call-capture reviews per rep / month',
      '8 Hatch courses per organization / month',
      '3 course regenerations included',
      'Lesson video included',
      'Minimum 3 seats',
    ],
    cta: 'Choose Growth',
    href: '/lp/request-demo?plan=growth',
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'Priority analysis so managers can coach today’s calls today.',
    monthlyPerSeat: 149,
    annualPerSeatMonth: 134.1,
    annualBilledPerSeat: 1609.2,
    features: [
      'Everything in Growth',
      '175 voice minutes per rep / month',
      '15 call-capture reviews, priority analysis',
      'Full Hatch generation (soft cap 20 / org / month)',
      '3 course regenerations included',
      'Lesson video included',
      'Minimum 3 seats',
    ],
    cta: 'Choose Pro',
    href: '/lp/request-demo?plan=pro',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    description: 'One contract across every location, with SSO and a formal SLA.',
    monthlyPerSeat: null,
    annualPerSeatMonth: null,
    annualBilledPerSeat: null,
    features: [
      'Custom seats, minutes, and call volume',
      'SSO, SLA, and dedicated capacity',
      'One contract across every rooftop',
      'Custom DNA and compliance configuration',
      'No setup or onboarding fee',
    ],
    cta: 'Talk to sales',
    href: '/lp/request-demo?plan=enterprise',
  },
]

export const ANNUAL_DISCOUNT_PCT = 10
