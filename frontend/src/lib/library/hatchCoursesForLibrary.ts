import { authFetch } from '@/lib/api/authFetch'
import { clearInflightDedupe, dedupeAsync } from '@/lib/async/inFlightDedupe'
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'
import {
  LIBRARY_API_TIMEOUT_MS,
  LIBRARY_FETCH_RETRIES,
} from '@/lib/library/libraryApiTimeouts'
import { normalizeLibraryAudienceTag } from '@/lib/library/libraryAudienceLabels'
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
  incomplete_module_count?: number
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
    const rawLa =
      typeof r.library_audience === 'string' && r.library_audience.trim()
        ? r.library_audience.trim().slice(0, 32)
        : null
    const la = normalizeLibraryAudienceTag(rawLa) ?? rawLa
    return {
      id: r.id,
      title: formatLibraryCourseTitle((r.title || 'Untitled course').slice(0, 500)),
      description: (typeof r.description === 'string' ? r.description : '').slice(0, 2000),
      module_ids: ids,
      status: normalizeLibraryStatus(String(r.status || 'draft')),
      created_at: r.created_at || '',
      updated_at: r.updated_at || '',
      course_source: 'hatch',
      hatch_module_outline: outline.length > 0 ? outline : undefined,
      library_audience: la,
      dna_stale: false,
      stale_module_count:
        typeof (r as HatchCourseListRow).stale_module_count === 'number'
          ? (r as HatchCourseListRow).stale_module_count
          : undefined,
      incomplete_module_count:
        typeof (r as HatchCourseListRow).incomplete_module_count === 'number'
          ? (r as HatchCourseListRow).incomplete_module_count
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

export type FetchLibraryCoursesResult = {
  courses: LibraryCourse[]
  error: string | null
  /** Where the list was loaded from (helps debug prod proxy vs direct API). */
  source: 'proxy' | 'direct' | 'none'
}

export const LIBRARY_COURSES_LIST_DEDUPE_KEY = 'library:courses:list'

/** Fresh enough to skip a network round-trip on soft navigation. */
const LIBRARY_LIST_CACHE_MS = 5 * 60_000
let libraryListCache: FetchLibraryCoursesResult | null = null
let libraryListCachedAt = 0
/** Last successful list — always OK to paint on remount even if TTL expired. */
let libraryListLastGood: FetchLibraryCoursesResult | null = null

/** Drop cached library course list after mutations (delete, create, etc.). */
export function invalidateLibraryCoursesListCache(): void {
  libraryListCache = null
  libraryListCachedAt = 0
  libraryListLastGood = null
  clearInflightDedupe(LIBRARY_COURSES_LIST_DEDUPE_KEY)
}

/** After a successful delete — keep sidebar/soft-nav cache in sync so rows do not reappear. */
export function removeCoursesFromLibraryListCache(removedIds: string[]): void {
  const removed = new Set(
    removedIds.map((id) => id.trim().toLowerCase()).filter(Boolean),
  )
  if (removed.size === 0) return

  const strip = (rows: LibraryCourse[]) =>
    rows.filter((c) => !removed.has((c.id || '').trim().toLowerCase()))

  if (libraryListCache?.courses?.length) {
    const next = strip(libraryListCache.courses)
    if (next.length !== libraryListCache.courses.length) {
      libraryListCache = { ...libraryListCache, courses: next }
      libraryListCachedAt = Date.now()
    }
  }
  if (libraryListLastGood?.courses?.length) {
    const next = strip(libraryListLastGood.courses)
    if (next.length !== libraryListLastGood.courses.length) {
      libraryListLastGood = { ...libraryListLastGood, courses: next }
    }
  }
  clearInflightDedupe(LIBRARY_COURSES_LIST_DEDUPE_KEY)
}

/**
 * Recent list fetch (e.g. sidebar prefetch) — lets Library mount without a blank wait.
 * Pass `{ allowStale: false }` when you only want a TTL-fresh hit.
 */
export function peekLibraryCoursesListCache(opts?: {
  allowStale?: boolean
}): FetchLibraryCoursesResult | null {
  const allowStale = opts?.allowStale !== false
  if (
    libraryListCache &&
    Date.now() - libraryListCachedAt <= LIBRARY_LIST_CACHE_MS
  ) {
    return libraryListCache
  }
  if (allowStale && libraryListLastGood) return libraryListLastGood
  return null
}

function rememberLibraryListCache(result: FetchLibraryCoursesResult): void {
  // Never cache failures — sidebar prefetch can run before auth is ready and would
  // otherwise hide courses even after a successful retry.
  if (result.error) return
  libraryListCache = result
  libraryListCachedAt = Date.now()
  libraryListLastGood = result
}

function friendlyLibraryListError(status: number, raw: string | null): string {
  const t = (raw || '').trim()
  if (status === 401) return 'Your session expired. Sign in again to load courses.'
  if (status === 403) return 'You do not have permission to view library courses in this workspace.'
  if (status === 400 && /no organization/i.test(t)) {
    return 'Your account is not linked to a workspace yet. Finish onboarding or ask an admin to invite you.'
  }
  if (t && t !== 'Not Found' && t !== 'Not found') return t
  if (status === 404) return 'Course list API is unavailable. Try refreshing; if this persists, contact support.'
  if (status === 0) return 'Could not reach the server. Check your connection and try again.'
  return 'Could not load courses from your workspace.'
}

/**
 * Loads Hatch-backed courses for the Library “Courses” tab.
 * Uses Hatch `GET /api/hatch/courses/list` directly (prod ALB does not reach Next library proxies).
 * Retries once on timeout so a cold first hit does not strand the user on an empty error state.
 */
export async function fetchHatchCoursesForLibraryWithMeta(
  opts?: { force?: boolean },
): Promise<FetchLibraryCoursesResult> {
  if (!opts?.force) {
    // Only skip network when TTL-fresh — stale lastGood is for UI paint, not as a fetch result.
    const cached = peekLibraryCoursesListCache({ allowStale: false })
    if (cached) return cached
  }

  const runOnce = async (): Promise<FetchLibraryCoursesResult> => {
    try {
      return await dedupeAsync(
        LIBRARY_COURSES_LIST_DEDUPE_KEY,
        async () => {
          const fetchOpts = { timeoutMs: LIBRARY_API_TIMEOUT_MS }

          const direct = await authFetch<unknown>('/api/hatch/courses/list', fetchOpts)
          if (!direct.error && direct.data != null) {
            const hit: FetchLibraryCoursesResult = {
              courses: hatchCourseListRowsToLibraryCourses(direct.data),
              error: null,
              source: 'direct',
            }
            rememberLibraryListCache(hit)
            return hit
          }

          const err = friendlyLibraryListError(direct.status, direct.error)
          return { courses: [], error: err, source: 'none' }
        },
        { timeoutMs: LIBRARY_API_TIMEOUT_MS + 4_000 },
      )
    } catch (e) {
      const timedOut = e instanceof Error && /timed out/i.test(e.message)
      return {
        courses: [],
        error: timedOut
          ? 'Loading courses took too long. Check your connection and tap Retry.'
          : 'Could not load courses from your workspace.',
        source: 'none',
      }
    }
  }

  let last = await runOnce()
  for (let attempt = 1; attempt < LIBRARY_FETCH_RETRIES && last.error; attempt++) {
    // Drop stale inflight so the retry is a clean request (not a timed-out sibling).
    clearInflightDedupe(LIBRARY_COURSES_LIST_DEDUPE_KEY)
    await new Promise((r) => setTimeout(r, 400 * attempt))
    last = await runOnce()
    if (!last.error) break
  }
  return last
}

/** @deprecated Prefer {@link fetchHatchCoursesForLibraryWithMeta} when surfacing errors in UI. */
export async function fetchHatchCoursesForLibrary(): Promise<LibraryCourse[]> {
  const { courses } = await fetchHatchCoursesForLibraryWithMeta()
  return courses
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
    title: formatLibraryCourseTitle((course.title || 'Untitled course').slice(0, 500)),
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
    dna_stale: false,
  }
}
