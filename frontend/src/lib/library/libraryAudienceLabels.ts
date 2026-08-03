/** Primary audience for library / Hatch cards , matches backend `library_audience` column tags. */

export type LibraryPrimaryAudienceTag = 'new_hire' | 'experienced' | 'existing' | 'manager' | 'all_reps' | 'mixed'

export const LIBRARY_PRIMARY_AUDIENCE_CHIPS: ReadonlyArray<{
  tag: LibraryPrimaryAudienceTag
  label: string
  /** Human string passed to outline LLM `meta.audience`. */
  audienceForm: string
}> = [
  { tag: 'new_hire', label: 'New hires', audienceForm: 'New hires (0 to 90 days)' },
  { tag: 'experienced', label: 'Experienced reps', audienceForm: 'Experienced reps' },
  { tag: 'existing', label: 'Existing reps', audienceForm: 'Existing reps (tenured team)' },
  { tag: 'manager', label: 'Managers', audienceForm: 'Managers and team leads' },
  { tag: 'all_reps', label: 'All reps', audienceForm: 'All customer-facing reps' },
  { tag: 'mixed', label: 'Mixed / not sure', audienceForm: 'Mixed audience' },
]

/** Wizard / legacy ids → canonical `library_audience` tags used by filters. */
const LIBRARY_AUDIENCE_ALIASES: Record<string, LibraryPrimaryAudienceTag> = {
  new_hire: 'new_hire',
  newhire: 'new_hire',
  'new hire': 'new_hire',
  brand_new_hire: 'new_hire',
  experienced: 'experienced',
  experienced_new_hire: 'experienced',
  'experienced new hire': 'experienced',
  'experienced reps': 'experienced',
  existing: 'existing',
  existing_employee: 'existing',
  'existing employee': 'existing',
  'existing reps': 'existing',
  manager: 'manager',
  managers: 'manager',
  all_reps: 'all_reps',
  'all reps': 'all_reps',
  mixed: 'mixed',
  custom: 'mixed',
}

export function normalizeLibraryAudienceTag(
  tag: string | null | undefined,
): LibraryPrimaryAudienceTag | null {
  const raw = (tag || '').trim().toLowerCase()
  if (!raw) return null
  return LIBRARY_AUDIENCE_ALIASES[raw] ?? LIBRARY_AUDIENCE_ALIASES[raw.replace(/-/g, '_')] ?? null
}

export function libraryAudienceReviewLabel(tag: string | null | undefined): string | null {
  if (!tag) return null
  const canonical = normalizeLibraryAudienceTag(tag) ?? tag.trim()
  const map: Record<string, string> = {
    new_hire: 'New hires',
    experienced: 'Experienced reps',
    existing: 'Existing reps',
    manager: 'Managers',
    all_reps: 'All reps',
    mixed: 'Mixed audience',
  }
  return map[canonical] ?? String(canonical).replace(/_/g, ' ')
}
