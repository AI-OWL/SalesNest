import type { LibraryCourse } from '@/types/module'
import type { HatchEnrollmentListItem } from '@/features/hatch-learning/api'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'
import { resolveLibraryCourseModuleCount } from '@/lib/library/resolveCourseModuleOutline'
import { parseEnrollmentsList } from '@/features/home/repHomeEnrollmentParsers'
import { listHatchEnrollments } from '@/features/hatch-learning/api'

export type RepHomeEnrolledCourse = {
  course: LibraryCourse
  enrollmentId: string
  enrollmentStatus: string
  updatedAt: string
  /** From enrollments API — used when library merge would zero out module_ids. */
  moduleCount: number
  firstModuleId: string | null
  completedModules: number
  progressPercent: number
}

function normalizeEnrollmentModuleOutline(
  modules: HatchEnrollmentListItem['modules'],
): { id: string; title: string }[] {
  if (!Array.isArray(modules)) return []
  return modules.flatMap((m) => {
    if (!m || typeof m !== 'object') return []
    const idRaw = (m as { id?: unknown }).id
    const id =
      typeof idRaw === 'string'
        ? idRaw.trim()
        : idRaw != null
          ? String(idRaw).trim()
          : ''
    if (!id) return []
    const titleRaw = (m as { title?: unknown }).title
    const title = typeof titleRaw === 'string' && titleRaw.trim() ? titleRaw.trim() : 'Module'
    return [{ id, title: title.slice(0, 500) }]
  })
}

function courseFromEnrollment(e: HatchEnrollmentListItem): LibraryCourse {
  const outline = normalizeEnrollmentModuleOutline(e.modules)
  const firstModuleId =
    typeof e.first_module_id === 'string' && e.first_module_id.trim()
      ? e.first_module_id.trim()
      : null
  const moduleCount = Math.max(
    typeof e.module_count === 'number' && Number.isFinite(e.module_count) ? e.module_count : 0,
    outline.length,
  )
  const moduleIds =
    outline.length > 0
      ? outline.map((m) => m.id)
      : firstModuleId
        ? [firstModuleId]
        : []
  return {
    id: e.course_id,
    title: e.course_title || 'Training program',
    description: '',
    module_ids: moduleIds,
    status: 'published',
    created_at: e.updated_at,
    updated_at: e.updated_at,
    course_source: 'hatch',
    hatch_module_outline: outline.length > 0 ? outline : undefined,
  }
}

/** Module count for program cards — prefers enrollment API, not admin library list. */
export function resolveRepHomeProgramModuleCount(row: RepHomeEnrolledCourse): number {
  if (row.moduleCount > 0) return row.moduleCount
  return resolveLibraryCourseModuleCount(row.course)
}

export type RepHomeProgramCardProgress = {
  pct: number
  completed: number
  total: number
  modulesLabel: string
}

/** Progress for program cards — uses enrollment API, with status fallbacks. */
export function resolveRepHomeProgramCardProgress(
  row: RepHomeEnrolledCourse,
): RepHomeProgramCardProgress {
  const total = resolveRepHomeProgramModuleCount(row)
  const status = row.enrollmentStatus.trim().toLowerCase()
  const completedFromApi =
    typeof row.completedModules === 'number' && Number.isFinite(row.completedModules)
      ? Math.max(0, Math.round(row.completedModules))
      : null
  const pctFromApi =
    typeof row.progressPercent === 'number' && Number.isFinite(row.progressPercent)
      ? Math.min(100, Math.max(0, Math.round(row.progressPercent)))
      : null

  if (isEnrollmentCompleted(status) || status === 'completed' || status === 'graduated') {
    const completed = total > 0 ? total : completedFromApi ?? 0
    return {
      pct: 100,
      completed,
      total,
      modulesLabel:
        total > 0 ? `${completed} of ${total} modules` : 'Completed',
    }
  }

  const completed = completedFromApi ?? 0
  let pct = pctFromApi
  if (pct == null) {
    pct = total > 0 ? Math.min(100, Math.max(0, Math.round((completed / total) * 100))) : 0
  }

  return {
    pct,
    completed,
    total,
    modulesLabel:
      total > 0 ? `${completed} of ${total} modules` : `${pct}% complete`,
  }
}

const COMPLETED_ENROLLMENT = /complete|graduated/i

export function isEnrollmentCompleted(status: string): boolean {
  return COMPLETED_ENROLLMENT.test(status.trim())
}

export type RepHomeProgramCardPathStatus = 'completed' | 'active' | 'locked'

export type RepHomeProgramCardLearnAction = {
  label: 'Start' | 'Continue' | 'Review'
  moduleId: string | null
  disabled: boolean
}

/** First module on the enrollment path — used for card Start / Continue / Review. */
export function resolveRepHomeProgramFirstModuleId(
  course: LibraryCourse,
  firstModuleId?: string | null,
): string | null {
  const fromOutline = course.hatch_module_outline?.[0]?.id
  if (fromOutline) return fromOutline
  const fromIds = course.module_ids?.[0]
  if (fromIds) return String(fromIds)
  if (typeof firstModuleId === 'string' && firstModuleId.trim()) {
    return firstModuleId.trim()
  }
  return null
}

/** Primary learn CTA copy and availability from enrollment + path lock state. */
export function resolveRepHomeProgramCardLearnAction(
  item: RepHomeEnrolledCourse,
  pathStatus: RepHomeProgramCardPathStatus,
): RepHomeProgramCardLearnAction {
  const status = item.enrollmentStatus.trim().toLowerCase()
  const moduleId = resolveRepHomeProgramFirstModuleId(item.course, item.firstModuleId)
  const completed = isEnrollmentCompleted(status) || pathStatus === 'completed'

  if (pathStatus === 'locked') {
    return { label: 'Start', moduleId, disabled: true }
  }
  if (completed) {
    return { label: 'Review', moduleId, disabled: !moduleId }
  }
  if (status === 'in_progress') {
    return { label: 'Continue', moduleId, disabled: !moduleId }
  }
  return { label: 'Start', moduleId, disabled: !moduleId }
}

export function mergeEnrolledCoursesWithLibrary(
  rows: RepHomeEnrolledCourse[],
  libraryCourses: LibraryCourse[],
): RepHomeEnrolledCourse[] {
  if (!libraryCourses.length) return rows
  const byId = new Map(libraryCourses.map((c) => [c.id, c]))
  return rows.map((row) => {
    const matched = byId.get(row.course.id)
    if (!matched) return row
    const enrollCount = row.moduleCount || resolveLibraryCourseModuleCount(row.course)
    const libraryCount = resolveLibraryCourseModuleCount(matched)
    const keepEnrollmentModules = enrollCount > 0 && enrollCount >= libraryCount
    return {
      ...row,
      course: {
        ...matched,
        title: matched.title || row.course.title,
        module_ids: keepEnrollmentModules ? row.course.module_ids : matched.module_ids,
        hatch_module_outline: keepEnrollmentModules
          ? row.course.hatch_module_outline
          : matched.hatch_module_outline ?? row.course.hatch_module_outline,
      },
      moduleCount: Math.max(row.moduleCount, enrollCount, libraryCount),
    }
  })
}

/** Fast path: enrollments only (used for home course map + resume strip). */
export async function fetchRepHomeEnrolledCourses(): Promise<RepHomeEnrolledCourse[]> {
  const enrollmentsRes = await listHatchEnrollments()
  const enrollments = parseEnrollmentsList(enrollmentsRes)
  return enrollments.map((e) => {
    const course = courseFromEnrollment(e)
    const outlineLen = course.hatch_module_outline?.length ?? 0
    const moduleCount = Math.max(
      typeof e.module_count === 'number' && Number.isFinite(e.module_count) ? e.module_count : 0,
      outlineLen,
      course.module_ids.length,
    )
    const completedModules =
      typeof e.completed_modules === 'number' && Number.isFinite(e.completed_modules)
        ? Math.max(0, Math.round(e.completed_modules))
        : 0
    const progressPercent =
      typeof e.progress_percent === 'number' && Number.isFinite(e.progress_percent)
        ? Math.min(100, Math.max(0, e.progress_percent))
        : moduleCount > 0
          ? (completedModules / moduleCount) * 100
          : 0

    return {
      course,
      enrollmentId: e.enrollment_id,
      enrollmentStatus: e.status,
      updatedAt: e.updated_at,
      moduleCount,
      firstModuleId:
        typeof e.first_module_id === 'string' && e.first_module_id.trim()
          ? e.first_module_id.trim()
          : null,
      completedModules,
      progressPercent,
    }
  })
}

/** Optional enrich for program cards (module counts, descriptions). */
export async function fetchRepHomeEnrolledCoursesWithLibrary(): Promise<RepHomeEnrolledCourse[]> {
  const [rows, libraryCourses] = await Promise.all([
    fetchRepHomeEnrolledCourses(),
    fetchHatchCoursesForLibrary(),
  ])
  return mergeEnrolledCoursesWithLibrary(rows, libraryCourses)
}

export type RepHomeEnrollmentLabelProgress = {
  enrollmentId: string
  completed_modules?: number
  total_modules?: number
  progress_percent?: number
}

export function repHomeEnrollmentCourseTitle(row: RepHomeEnrolledCourse): string {
  return row.course.title?.trim() || 'Program'
}

/** Course title only, plus In progress / Completed when applicable (no enrolled/archived tags). */
export function formatRepHomeEnrollmentLabel(
  row: RepHomeEnrolledCourse,
  activeProgress?: RepHomeEnrollmentLabelProgress | null,
): string {
  const title = row.course.title?.trim() || 'Program'
  const status = row.enrollmentStatus.trim().toLowerCase()

  const progress =
    activeProgress?.enrollmentId === row.enrollmentId ? activeProgress : null
  const total =
    progress?.total_modules ??
    (status === 'completed' ? resolveRepHomeProgramModuleCount(row) : 0)
  const completed =
    progress?.completed_modules ??
    (status === 'completed' ? total : 0)
  const pct = progress?.progress_percent

  const allModulesDone =
    total > 0 &&
    (completed >= total || (typeof pct === 'number' && pct >= 100))

  if (allModulesDone) return `${title} · Completed`
  if (status === 'in_progress') return `${title} · In progress`
  if (status === 'completed') return `${title} · Completed`
  return title
}

export function filterRepHomeCourses(
  items: RepHomeEnrolledCourse[],
  filter: 'all' | 'new' | 'completed' | 'left',
): RepHomeEnrolledCourse[] {
  if (filter === 'all') return items
  if (filter === 'completed') {
    return items.filter((x) => isEnrollmentCompleted(x.enrollmentStatus))
  }
  if (filter === 'left') {
    return items.filter((x) => !isEnrollmentCompleted(x.enrollmentStatus))
  }
  const recent = [...items]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .filter((x) => !isEnrollmentCompleted(x.enrollmentStatus))
    .slice(0, 4)
  const recentIds = new Set(recent.map((x) => x.course.id))
  return items.filter((x) => recentIds.has(x.course.id))
}
