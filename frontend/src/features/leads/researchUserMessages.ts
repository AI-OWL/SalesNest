/**
 * User-facing copy for lead research progress.
 * Backend streams internal agent names and technical messages — never show those in the UI.
 */
export function getLeadResearchUserMessage(progressPercent: number): string {
  const p = Math.max(0, Math.min(100, Math.round(progressPercent)))
  if (p === 0) {
    return "We're gathering insights on this lead. This usually takes about a minute."
  }
  if (p < 30) {
    return 'Reviewing their background and role so you walk in prepared.'
  }
  if (p < 60) {
    return 'Understanding how they communicate and what matters to them.'
  }
  if (p < 100) {
    return 'Almost there — assembling your scouting report and talking points.'
  }
  return 'Finishing up…'
}
