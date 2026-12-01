import type { LibraryCourse } from '@/types/module'
import { libraryAudienceReviewLabel } from '@/lib/library/libraryAudienceLabels'

const HATCH_COURSE_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isValidHatchCourseId(id: string | undefined | null): boolean {
  const trimmed = (id ?? '').trim()
  return trimmed.length > 0 && HATCH_COURSE_ID_RE.test(trimmed)
}

export function friendlyHatchCourseDeleteError(raw: string | null, status: number): string {
  const t = (raw ?? '').trim()
  if (status === 404 || /not found/i.test(t)) {
    return 'Course not found — it may have been removed already. Refresh the library and try again.'
  }
  if (status === 400 && /published/i.test(t)) {
    return 'Published courses cannot be deleted. Unpublish or archive first.'
  }
  if (status === 403) return 'You do not have permission to delete this course.'
  if (/timed out|cancelled/i.test(t)) {
    return 'Delete timed out — generation may still be running on this course. Wait a moment and try again.'
  }
  if (t && t !== 'Not Found') return t
  return 'Could not delete this course. Try again.'
}

export function courseMatchesSearch(course: LibraryCourse, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const title = (course.title || '').toLowerCase()
  const desc = (course.description || '').toLowerCase()
  const audRaw = (course.library_audience || '').toLowerCase().replace(/_/g, ' ')
  const audLabel = (libraryAudienceReviewLabel(course.library_audience) || '').toLowerCase()
  const moduleTitles = (course.hatch_module_outline ?? [])
    .map((m) => (m.title || '').toLowerCase())
    .join(' ')
  return (
    title.includes(q) ||
    desc.includes(q) ||
    audRaw.includes(q) ||
    audLabel.includes(q) ||
    moduleTitles.includes(q)
  )
}

/** Only draft Hatch courses with valid ids can be deleted from the library UI. */
export function isLibraryCourseDeletable(course: LibraryCourse): boolean {
  if (!isValidHatchCourseId(course.id)) return false
  if (course.course_source === 'mock') return false
  if (course.course_source === 'hatch' || course.course_source == null) {
    return course.status === 'draft' || course.status === 'archived'
  }
  return course.status === 'draft'
}
