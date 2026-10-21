/**
 * A small visual that proves the number beside it. Every kind is optional; a stat without one is just the number.
 * - `trend`: a sparkline of a series, oldest first.
 * - `uptime`: one bar per day as a percentage.
 * - `distribution`: a histogram of equal width bins across `0..max`, with bars below `marker` inked.
 * - `map`: a dotted world with a dot lit for each [longitude, latitude] point.
 */
export type StatVisual =
  | { kind: 'trend'; values: number[] }
  | { kind: 'uptime'; days: number[] }
  | { kind: 'distribution'; bins: number[]; max: number; marker: number }
  | { kind: 'map'; points: [number, number][] }

export interface Stat {
  /** The final number. The band counts up to it. */
  value: number
  /** Text before the number, such as "$". */
  prefix?: string
  /** Text after the number, such as "%", "ms", or "+". */
  suffix?: string
  /** Digits after the decimal point. Defaults to 0. */
  decimals?: number
  /** `compact` shortens large numbers to 2.3M or 12K. Defaults to `standard`. */
  notation?: 'standard' | 'compact'
  label: string
  /** One short supporting line under the number. */
  detail?: string
  /** One line of context that replaces the detail while the stat is hovered or focused. */
  context?: string
  /** A tiny chart that draws in after the number lands. */
  visual?: StatVisual
}

/** Coaching touchpoints logged each weekday for three months. */
const coachingDays = Array.from({ length: 90 }, (_, day) =>
  day % 7 === 0 || day % 7 === 6 ? 100 : day === 41 ? 72 : day === 62 ? 84 : 100,
)

/** Default SalesNest impact band used after Platform on the landing page. */
export const stats: Stat[] = [
  {
    value: 1,
    suffix: ':1',
    label: 'Named success partner',
    detail: 'One owner accountable for your rollout',
    context: 'Quarterly reviews, adoption plans, and live coaching with your leaders',
    visual: {
      kind: 'trend',
      values: [40, 48, 55, 62, 68, 74, 79, 84, 88, 92, 95, 98],
    },
  },
  {
    value: 24,
    suffix: 'h',
    label: 'Solutions engineering window',
    detail: 'CRM, SSO, and stack mapped with your IT',
    context: 'Our technical team stands up integrations so your operators never wait on a ticket queue',
    visual: { kind: 'uptime', days: coachingDays },
  },
  {
    value: 0,
    label: 'Setup and launch fees',
    detail: 'White glove onboarding included',
    context: 'Playbook capture, manager training, and first cohort go live with our team beside yours',
    visual: {
      kind: 'distribution',
      bins: [22, 18, 14, 10, 7, 4, 2, 1, 0.5, 0.3, 0.2, 0.1, 0, 0, 0, 0],
      max: 100,
      marker: 5,
    },
  },
  {
    value: 100,
    suffix: '%',
    label: 'Guided launch coverage',
    detail: 'Every rooftop launched with our team',
    context: 'Working sessions until your floor is live, measured, and coaching from real deal data',
    visual: {
      kind: 'trend',
      values: [55, 62, 68, 74, 80, 85, 89, 92, 95, 97, 99, 100],
    },
  },
]
