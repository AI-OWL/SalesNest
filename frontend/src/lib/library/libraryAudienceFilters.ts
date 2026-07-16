import type { LibraryCourse } from '@/types/module'
import { normalizeLibraryAudienceTag } from '@/lib/library/libraryAudienceLabels'

export type LibraryAudienceScope =
  | 'all'
  | 'none'
  | 'new_hire'
  | 'experienced'
  | 'existing'
  | 'manager'
  | 'all_reps'
  | 'mixed'

export const LIBRARY_AUDIENCE_FILTER_OPTIONS: ReadonlyArray<{
  key: LibraryAudienceScope
  label: string
}> = [
  { key: 'all', label: 'All audiences' },
  { key: 'new_hire', label: 'New hires' },
  { key: 'experienced', label: 'Experienced' },
  { key: 'existing', label: 'Existing reps' },
  { key: 'manager', label: 'Managers' },
  { key: 'all_reps', label: 'All reps' },
  { key: 'mixed', label: 'Mixed' },
  { key: 'none', label: 'Untagged' },
]

export function courseMatchesAudienceScope(
  course: LibraryCourse,
  scope: LibraryAudienceScope,
): boolean {
  if (scope === 'all') return true
  const raw = (course.library_audience || '').trim()
  const tag = normalizeLibraryAudienceTag(raw)
  if (scope === 'none') return !raw
  return tag === scope
}
