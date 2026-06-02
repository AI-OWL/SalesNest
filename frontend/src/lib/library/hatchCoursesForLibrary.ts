import { authFetch } from '@/lib/api/authFetch'
import { dedupeAsync } from '@/lib/async/inFlightDedupe'
import type { LibraryCourse, ModuleCategory, ModuleLesson, TrainingModule } from '@/types/module'

/** Draft Hatch rows with no modules and a generic title (org churn) — hidden from default library catalog. */
const UNTITLED_TITLE_RE = /^untitled( course)?$/i

export function isUntitledPlaceholderTitle(title: string | undefined | null): boolean {
  const t = (title ?? '').trim()
  return t.length === 0 || UNTITLED_TITLE_RE.test(t)
}

export function isEmptyShellHatchCourse(course: LibraryCourse): boolean {
  if (course.course_source !== 'hatch') return false
  if (
    course.generation_status === 'queued' ||
    course.generation_status === 'running' ||
    course.generation_status === 'failed'
  ) {
    return false
  }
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
  dna_stale?: boolean
  stale_module_count?: number
  generation_status?: 'queued' | 'running' | 'failed' | null
  generation_progress_pct?: number | null
  generation_step_label?: string | null
  generation_warning?: string | null
}

function normalizeLibraryStatus(raw: string): LibraryCourse['status'] {
  if (raw === 'published' || raw === 'archived' || raw === 'draft') return raw
  return 'draft'
}

/** Find which Hatch course owns a module id (for legacy `/library/{moduleId}` links). */
export async function findCourseIdForHatchModule(moduleId: string): Promise<string | null> {
  const needle = moduleId.trim()
  if (!needle) return null
  const courses = await fetchHatchCoursesForLibrary()
  for (const c of courses) {
    if (c.id === needle) return c.id
    if (c.module_ids.includes(needle)) return c.id
    if (c.hatch_module_outline?.some((m) => m.id === needle)) return c.id
  }
  return null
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
      dna_stale: Boolean((r as HatchCourseListRow).dna_stale),
      stale_module_count:
        typeof (r as HatchCourseListRow).stale_module_count === 'number'
          ? (r as HatchCourseListRow).stale_module_count
          : undefined,
      generation_status:
        r.generation_status === 'queued' ||
        r.generation_status === 'running' ||
        r.generation_status === 'failed'
          ? r.generation_status
          : null,
      generation_progress_pct:
        typeof r.generation_progress_pct === 'number' ? r.generation_progress_pct : null,
      generation_step_label:
        typeof r.generation_step_label === 'string' ? r.generation_step_label : null,
      generation_warning:
        typeof r.generation_warning === 'string' ? r.generation_warning : null,
    }
  })
}

/** Loads Hatch-backed courses for the Library “Courses” tab via Next `GET /api/library/courses`. */
export async function fetchHatchCoursesForLibrary(): Promise<LibraryCourse[]> {
  return dedupeAsync('library:courses:list', async () => {
    const res = await authFetch<unknown>(`/api/library/courses`)
    if (res.error || !res.data) return []
    return hatchCourseListRowsToLibraryCourses(res.data)
  })
}

export function countHiddenEmptyDraftShells(courses: LibraryCourse[]): number {
  return courses.filter((c) => isEmptyShellHatchCourse(c)).length
}

/** Hatch `GET /api/hatch/courses/:id` payload (subset used for library module fallback). */
export type HatchCourseDetailWire = {
  id: string
  title: string
  description?: string | null
  status: string
  created_at?: string
  updated_at?: string
  dna_stale?: boolean
  stale_module_count?: number
  modules?: {
    id: string
    title: string
    status: string
    dna_stale?: boolean
    built_from_dna_at?: string | null
    content_blocks?: { id: string; block_type: string; order_index: number; title?: string | null }[]
  }[]
}

function hatchStatusToModuleStatus(raw: string): TrainingModule['status'] {
  if (raw === 'published') return 'live'
  if (raw === 'archived') return 'archived'
  if (raw === 'in_review') return 'in_review'
  return 'draft'
}

/** Map a Hatch course detail row to legacy `TrainingModule` for `/library/[id]` pages. */
export function hatchCourseDetailToTrainingModule(course: HatchCourseDetailWire): TrainingModule {
  const mods = course.modules ?? []
  const staleMods = mods.filter((m) => m.dna_stale)
  const builtFrom =
    mods.map((m) => m.built_from_dna_at).find((t) => typeof t === 'string' && t) ?? undefined
  const lessons: ModuleLesson[] = mods.flatMap((m, mi) =>
    (m.content_blocks ?? []).map((b, bi) => ({
      id: b.id,
      title: (b.title || 'Lesson').slice(0, 200),
      type: 'reading' as const,
      duration_minutes: 5,
      order: mi * 100 + bi,
    })),
  )
  const minutes = Math.max(5, lessons.length * 5)
  return {
    id: course.id,
    title: (course.title || 'Untitled course').slice(0, 500),
    description: (course.description || '').slice(0, 2000),
    type_label: 'Hatch course',
    category: 'custom' as ModuleCategory,
    status: hatchStatusToModuleStatus(String(course.status || 'draft')),
    lesson_count: lessons.length || mods.length,
    estimated_minutes: minutes,
    lessons,
    assigned_reps: [],
    created_by: '',
    created_at: course.created_at || new Date().toISOString(),
    updated_at: course.updated_at || new Date().toISOString(),
    course_id: course.id,
    built_from_dna_at: builtFrom,
    dna_stale: staleMods.length > 0 || Boolean(course.dna_stale),
  }
}
