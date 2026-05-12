import { authFetch } from '@/lib/api/authFetch'
import type { LibraryCourse } from '@/types/module'

/** Draft Hatch rows with no modules and a generic title (org churn) — hidden from default library catalog. */
const UNTITLED_TITLE_RE = /^untitled( course)?$/i

export function isUntitledPlaceholderTitle(title: string | undefined | null): boolean {
  const t = (title ?? '').trim()
  return t.length === 0 || UNTITLED_TITLE_RE.test(t)
}

export function isEmptyShellHatchCourse(course: LibraryCourse): boolean {
  if (course.course_source !== 'hatch') return false
  if (course.status !== 'draft') return false
  if (course.module_ids.length > 0) return false
  const outlineLen = course.hatch_module_outline?.length ?? 0
  if (outlineLen > 0) return false
  return isUntitledPlaceholderTitle(course.title)
}

/**
 * Courses shown in KPI counts and the default Courses grid.
 * Set `includeEmptyDraftShells` to surface every Hatch row (e.g. for cleanup).
 */
export function filterCatalogLibraryCourses(
  courses: LibraryCourse[],
  opts?: { includeEmptyDraftShells?: boolean },
): LibraryCourse[] {
  if (opts?.includeEmptyDraftShells) return courses
  return courses.filter((c) => !isEmptyShellHatchCourse(c))
}

/** Row shape from `GET /api/hatch/courses/list` (includes module outline when backend is updated). */
export type HatchCourseListRow = {
  id: string
  title: string
  description?: string
  module_ids?: string[]
  modules?: { id: string; title: string }[]
  status: string
  version?: number
  created_at: string
  updated_at: string
  library_audience?: string | null
}

function normalizeLibraryStatus(raw: string): LibraryCourse['status'] {
  if (raw === 'published' || raw === 'archived' || raw === 'draft') return raw
  return 'draft'
}

export function hatchCourseListRowsToLibraryCourses(rows: unknown): LibraryCourse[] {
  if (!Array.isArray(rows)) return []
  return rows.map((raw) => {
    const r = raw as HatchCourseListRow
    const outline = Array.isArray(r.modules)
      ? r.modules
          .filter((m) => m && typeof m.id === 'string')
          .map((m) => ({ id: m.id, title: (m.title || 'Module').slice(0, 500) }))
      : []
    const ids = outline.length > 0 ? outline.map((m) => m.id) : Array.isArray(r.module_ids) ? r.module_ids : []
    const la =
      typeof r.library_audience === 'string' && r.library_audience.trim()
        ? r.library_audience.trim().slice(0, 32)
        : null
    return {
      id: r.id,
      title: (r.title || 'Untitled course').slice(0, 500),
      description: (typeof r.description === 'string' ? r.description : '').slice(0, 2000),
      module_ids: ids,
      status: normalizeLibraryStatus(String(r.status || 'draft')),
      created_at: r.created_at || '',
      updated_at: r.updated_at || '',
      course_source: 'hatch',
      hatch_module_outline: outline.length > 0 ? outline : undefined,
      library_audience: la,
    }
  })
}

/** Loads Hatch-backed courses for the Library “Courses” tab via Next `GET /api/library/courses`. */
export async function fetchHatchCoursesForLibrary(): Promise<LibraryCourse[]> {
  const res = await authFetch<unknown>(`/api/library/courses`)
  if (res.error || !res.data) return []
  return hatchCourseListRowsToLibraryCourses(res.data)
}

export function countHiddenEmptyDraftShells(courses: LibraryCourse[]): number {
  return courses.filter((c) => isEmptyShellHatchCourse(c)).length
}
