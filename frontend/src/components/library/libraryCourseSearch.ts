import type { LibraryCourse } from '@/types/module'

export function courseMatchesSearch(course: LibraryCourse, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const title = (course.title || '').toLowerCase()
  const desc = (course.description || '').toLowerCase()
  const aud = (course.library_audience || '').toLowerCase().replace(/_/g, ' ')
  const moduleTitles = (course.hatch_module_outline ?? [])
    .map((m) => (m.title || '').toLowerCase())
    .join(' ')
  return title.includes(q) || desc.includes(q) || aud.includes(q) || moduleTitles.includes(q)
}

/** Only draft Hatch courses can be deleted from the library UI. */
export function isLibraryCourseDeletable(course: LibraryCourse): boolean {
  if (course.course_source === 'hatch') return course.status === 'draft'
  return course.status === 'draft'
}
