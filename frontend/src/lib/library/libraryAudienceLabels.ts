/** Primary audience for library / Hatch cards — matches backend `library_audience` column tags. */

export type LibraryPrimaryAudienceTag = 'new_hire' | 'experienced' | 'existing' | 'manager' | 'all_reps' | 'mixed'

export const LIBRARY_PRIMARY_AUDIENCE_CHIPS: ReadonlyArray<{
  tag: LibraryPrimaryAudienceTag
  label: string
  /** Human string passed to outline LLM `meta.audience`. */
  audienceForm: string
}> = [
  { tag: 'new_hire', label: 'New hires', audienceForm: 'New hires (0–90 days)' },
  { tag: 'experienced', label: 'Experienced reps', audienceForm: 'Experienced reps' },
  { tag: 'existing', label: 'Existing reps', audienceForm: 'Existing reps (tenured team)' },
  { tag: 'manager', label: 'Managers', audienceForm: 'Managers and team leads' },
  { tag: 'all_reps', label: 'All reps', audienceForm: 'All customer-facing reps' },
  { tag: 'mixed', label: 'Mixed / not sure', audienceForm: 'Mixed audience' },
]

export function libraryAudienceReviewLabel(tag: string | null | undefined): string | null {
  if (!tag) return null
  const map: Record<string, string> = {
    new_hire: 'New hires',
    experienced: 'Experienced reps',
    existing: 'Existing reps',
    manager: 'Managers',
    all_reps: 'All reps',
    mixed: 'Mixed audience',
  }
  return map[tag] ?? tag.replace(/_/g, ' ')
}
