/** Graded-answer colors: correct = green, wrong = red. Keep blue for idle/selected chrome. */

export const CORRECT_OUTCOME = {
  color: 'var(--g)',
  border: 'var(--gb)',
  bg: 'var(--gt)',
  glow: 'color-mix(in oklab, var(--g) 24%, transparent)',
  shadow: '0 4px 20px color-mix(in oklab, var(--g) 28%, transparent)',
} as const

export const WRONG_OUTCOME = {
  color: 'var(--r)',
  border: 'color-mix(in oklab, var(--r) 36%, var(--line2))',
  bg: 'var(--rt)',
  glow: 'color-mix(in oklab, var(--r) 22%, transparent)',
  shadow: '0 4px 20px color-mix(in oklab, var(--r) 22%, transparent)',
} as const
