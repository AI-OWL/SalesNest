import { fetchLibraryCourseById } from '@/lib/library/fetchLibraryCourseById'
import type { CurriculumModule } from '@/components/library/LibraryCourseCurriculum'
import {
  getProgress,
  type ModuleSummary,
  type ProgressOverview,
} from '@/features/hatch-learning/api'
export type LibraryCourseDetailData = {
  id: string
  title: string
  description: string | null
  status: string
  library_audience: string | null
  modules: CurriculumModule[]
  created_at: string
  updated_at: string
  stale_module_count: number
}

export type LibraryCourseDetailBundle = {
  course: LibraryCourseDetailData
  progress: ProgressOverview | null
}

/** In-memory cache so course detail does not skeleton on every navigation back. */
export const LIBRARY_COURSE_DETAIL_STALE_MS = 5 * 60_000
export const LIBRARY_COURSE_DETAIL_GC_MS = 30 * 60_000

export type LibraryCourseDetailQueryMode = 'rep' | 'admin'

export function libraryCourseDetailQueryKey(
  courseId: string,
  mode: LibraryCourseDetailQueryMode,
) {
  return ['library-course-detail', courseId, mode] as const
}

type HatchCourseWire = {
  id?: string
  title?: string
  description?: string | null
  status?: string
  library_audience?: string | null
  created_at?: string
  updated_at?: string
  stale_module_count?: number
  modules?: {
    id: string
    title: string
    description?: string | null
    order_index?: number
    status?: string
    dna_stale?: boolean
    block_flow?: string[] | null
    needs_lessons?: boolean
    module_metadata?: Record<string, unknown> | null
    content_blocks?: {
      id: string
      block_type: string
      order_index: number
      title?: string | null
      content?: unknown
    }[]
  }[]
}

function normalizeModules(raw: HatchCourseWire['modules']): CurriculumModule[] {
  const rows = [...(raw ?? [])].sort(
    (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0),
  )

  return rows.map((m) => ({
    id: String(m.id),
    title: m.title || 'Module',
    description: m.description ?? null,
    order_index: m.order_index ?? 0,
    status: m.status ?? 'draft',
    dna_stale: Boolean(m.dna_stale),
    block_flow: Array.isArray(m.block_flow) ? m.block_flow : null,
    needs_lessons: typeof m.needs_lessons === 'boolean' ? m.needs_lessons : undefined,
    module_metadata:
      m.module_metadata && typeof m.module_metadata === 'object' ? m.module_metadata : null,
    content_blocks: [...(m.content_blocks ?? [])].sort(
      (a, b) => a.order_index - b.order_index,
    ),
  }))
}

function curriculumFromProgressSummaries(
  summaries: ModuleSummary[],
  rawById: Map<string, NonNullable<HatchCourseWire['modules']>[number]>,
): CurriculumModule[] {
  return [...summaries]
    .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
    .map((pm, idx) => {
      const raw = rawById.get(String(pm.id))
      if (raw) {
        return normalizeModules([raw])[0]!
      }
      return {
        id: String(pm.id),
        title: pm.title || 'Module',
        description: pm.description ?? null,
        order_index: pm.order_index ?? idx,
        status: pm.status ?? 'ready',
        dna_stale: false,
        content_blocks: [],
      }
    })
}

/**
 * Reps should see the same module path as GET /hatch/learn/progress.
 */
function alignRepCourseModulesWithProgress(
  course: LibraryCourseDetailData,
  rawModules: HatchCourseWire['modules'],
  progress: ProgressOverview | null,
): LibraryCourseDetailData {
  const rawById = new Map(
    [...(rawModules ?? [])].map((m) => [String(m.id), m] as const),
  )

  if (progress?.modules?.length) {
    const aligned = curriculumFromProgressSummaries(progress.modules, rawById)
    if (aligned.length > 0) {
      return { ...course, modules: aligned }
    }
  }

  const fallback = normalizeModules(rawModules)
  return fallback.length > 0 ? { ...course, modules: fallback } : course
}

export function normalizeHatchCourseDetail(
  raw: HatchCourseWire,
  _options?: { repView?: boolean },
): LibraryCourseDetailData {
  const modules = normalizeModules(raw.modules)
  const stale_module_count =
    typeof raw.stale_module_count === 'number'
      ? raw.stale_module_count
      : modules.filter((m) => m.status === 'draft' && m.dna_stale).length

  return {
    id: String(raw.id ?? ''),
    title: (raw.title || 'Untitled course').trim(),
    description: raw.description?.trim() ? raw.description.trim() : null,
    status: String(raw.status ?? 'draft'),
    library_audience: raw.library_audience ?? null,
    modules,
    created_at: raw.created_at ?? new Date().toISOString(),
    updated_at: raw.updated_at ?? new Date().toISOString(),
    stale_module_count,
  }
}

/** Load Hatch course + optional learner progress for library detail / about. */
export async function fetchLibraryCourseDetailBundle(
  courseId: string,
  options: { loadProgress?: boolean; repView?: boolean } = {},
): Promise<LibraryCourseDetailBundle> {
  const { loadProgress = false, repView = false } = options

  if (!loadProgress) {
    const courseRes = await fetchLibraryCourseById<HatchCourseWire>(courseId)
    if (courseRes.error || !courseRes.data) {
      throw new Error(courseRes.error || 'Could not load course')
    }
    return {
      course: normalizeHatchCourseDetail(courseRes.data, { repView }),
      progress: null,
    }
  }

  // Parallelize — sequential course→progress doubled cold-start wait.
  const [courseRes, progRes] = await Promise.all([
    fetchLibraryCourseById<HatchCourseWire>(courseId),
    getProgress({ courseId }),
  ])

  if (courseRes.error || !courseRes.data) {
    throw new Error(courseRes.error || 'Could not load course')
  }

  let course = normalizeHatchCourseDetail(courseRes.data, { repView })

  if (progRes.status === 404) {
    if (repView) {
      course = alignRepCourseModulesWithProgress(course, courseRes.data.modules, null)
    }
    return { course, progress: null }
  }
  if (progRes.error) {
    // Course still usable without progress — prefer showing curriculum over a hard fail.
    if (repView) {
      course = alignRepCourseModulesWithProgress(course, courseRes.data.modules, null)
    }
    return { course, progress: null }
  }

  const progress = progRes.data ?? null
  if (repView) {
    course = alignRepCourseModulesWithProgress(course, courseRes.data.modules, progress)
  }

  return { course, progress }
}
