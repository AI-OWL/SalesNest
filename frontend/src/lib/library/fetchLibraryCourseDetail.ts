import { authFetch } from '@/lib/api/authFetch'
import type { CurriculumModule } from '@/components/library/LibraryCourseCurriculum'
import {
  getProgress,
  type ProgressOverview,
} from '@/features/hatch-learning/api'
import {
  getDevMockLibraryCourseDetail,
  isDevMockLibraryCourseId,
} from '@/lib/library/devMockLibraryCourse'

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
    content_blocks?: {
      id: string
      block_type: string
      order_index: number
      title?: string | null
      content?: unknown
    }[]
  }[]
}

function normalizeModules(
  raw: HatchCourseWire['modules'],
  repView: boolean,
): CurriculumModule[] {
  const rows = [...(raw ?? [])].sort(
    (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0),
  )
  const filtered = repView
    ? rows.filter((m) => String(m.status ?? '').toLowerCase() === 'published')
    : rows

  return filtered.map((m) => ({
    id: String(m.id),
    title: m.title || 'Module',
    description: m.description ?? null,
    order_index: m.order_index ?? 0,
    status: m.status ?? 'draft',
    dna_stale: Boolean(m.dna_stale),
    content_blocks: [...(m.content_blocks ?? [])].sort(
      (a, b) => a.order_index - b.order_index,
    ),
  }))
}

export function normalizeHatchCourseDetail(
  raw: HatchCourseWire,
  options?: { repView?: boolean },
): LibraryCourseDetailData {
  const repView = options?.repView ?? false
  const modules = normalizeModules(raw.modules, repView)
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

  if (isDevMockLibraryCourseId(courseId)) {
    const mock = getDevMockLibraryCourseDetail(courseId)
    if (!mock) throw new Error('Mock course not found')
    const course = normalizeHatchCourseDetail(
      {
        id: mock.id,
        title: mock.title,
        description: mock.description,
        status: mock.status,
        library_audience: mock.library_audience,
        updated_at: mock.updated_at,
        modules: mock.modules,
        stale_module_count: mock.stale_module_count,
      },
      { repView },
    )
    return { course, progress: null }
  }

  const courseRes = await authFetch<HatchCourseWire>(
    `/api/library/courses/${encodeURIComponent(courseId)}`,
  )
  if (courseRes.error || !courseRes.data) {
    throw new Error(courseRes.error || 'Could not load course')
  }

  const course = normalizeHatchCourseDetail(courseRes.data, { repView })

  if (!loadProgress) {
    return { course, progress: null }
  }

  const progRes = await getProgress({ courseId })
  if (progRes.status === 404) {
    return { course, progress: null }
  }
  if (progRes.error) {
    throw new Error(progRes.error)
  }

  return { course, progress: progRes.data ?? null }
}
