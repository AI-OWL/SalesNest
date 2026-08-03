/** Parse structured lines from the Hatch library wizard `generation_brief` contract text. */

export function parseCourseLineFromWizardBrief(brief: string): string | null {
  const m = brief.match(/^\s*Course:\s*(.+)$/im)
  const t = m?.[1]?.trim()
  if (!t || t.length < 2) return null
  return t.slice(0, 200)
}

export function parseProgramTitleFromWizardBrief(brief: string): string | null {
  const m = brief.match(/^\s*(?:-\s*)?Program title:\s*(.+)$/im)
  const t = m?.[1]?.trim()
  if (!t || /^\(edit/i.test(t)) return null
  return t.slice(0, 200)
}

/** Title the admin chose , for explicit `course_title` on library job start. */
export function extractCourseTitleForLibraryJob(brief: string, fallback = ''): string {
  const fromBrief =
    parseCourseLineFromWizardBrief(brief) || parseProgramTitleFromWizardBrief(brief)
  const t = (fromBrief || fallback).trim()
  return t.slice(0, 255)
}

export function extractOutcomeFromWizardBrief(brief: string): string {
  const m = brief.match(/^\s*(?:-\s*)?Outcome:\s*(.+)$/im)
  const t = m?.[1]?.trim()
  if (!t || /^\(edit/i.test(t)) return ''
  return t.slice(0, 600)
}
