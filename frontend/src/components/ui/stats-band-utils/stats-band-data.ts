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
    value: 58,
    suffix: '%',
    label: 'Faster time to process fluency',
    detail: 'New and experienced reps on one standard',
    context: 'From 90 days down to 38 with Hatch practice',
    visual: {
      kind: 'trend',
      values: [90, 78, 64, 52, 44, 40, 38, 36, 35, 34, 33, 32],
    },
  },
  {
    value: 4,
    suffix: '×',
    label: 'More coaching touchpoints',
    detail: 'Without hiring more managers',
    context: 'Scored drills replace ride alongs on live deals',
    visual: { kind: 'uptime', days: coachingDays },
  },
  {
    value: 98,
    suffix: '%',
    label: 'Drills before the live call',
    detail: 'Practice comes off the book of business',
    context: 'Skill gaps show up in Hatch first',
    visual: {
      kind: 'distribution',
      bins: [1, 2, 3, 5, 8, 12, 18, 22, 16, 9, 5, 3, 2, 1, 0.5, 0.3],
      max: 100,
      marker: 98,
    },
  },
  {
    value: 2.4,
    decimals: 1,
    suffix: '×',
    label: 'Discovery readiness lift',
    detail: 'Across every seat on the floor',
    context: 'Reps who practice before the call close more discovery',
    visual: {
      kind: 'trend',
      values: [22, 26, 28, 31, 34, 38, 41, 44, 47, 50, 54, 58],
    },
  },
]
