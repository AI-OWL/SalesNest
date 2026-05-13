/** Parse structured lines from the Hatch library wizard `generation_brief` contract text. */

export function parseProgramTitleFromWizardBrief(brief: string): string | null {
  const m = brief.match(/^\s*-\s*Program title:\s*(.+)$/im)
  const t = m?.[1]?.trim()
  if (!t || /^\(edit/i.test(t)) return null
  return t.slice(0, 200)
}

export function extractOutcomeFromWizardBrief(brief: string): string {
  const m = brief.match(/^\s*-\s*Outcome:\s*(.+)$/im)
  const t = m?.[1]?.trim()
  if (!t || /^\(edit/i.test(t)) return ''
  return t.slice(0, 600)
}
