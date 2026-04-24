/**
 * Score colours — emerald / teal / amber (Command Center–aligned; no indigo/violet).
 * Maps to practice “on track” → “developing” → “needs attention” without red.
 */
export function getScoreColor(score: number): string {
  if (score >= 80) return 'rgb(16 185 129)' /* emerald-500 */
  if (score >= 60) return 'rgb(20 184 166)' /* teal-500 */
  return 'rgb(217 119 6)' /* amber-600 */
}
