/**
 * Score colours — SalesNest blue scale + one warm band for “needs attention”.
 * Avoids emerald/teal so Sessions matches workspace / Company Information chrome.
 */
export function getScoreColor(score: number): string {
  if (score >= 80) return 'var(--blue)'
  if (score >= 60) return 'color-mix(in oklab, var(--blue) 58%, var(--t2))'
  return 'var(--a)'
}
