import type { LibraryCourse } from '@/types/module'
import type { HatchEnrollmentListItem } from '@/features/hatch-learning/api'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'
import { resolveLibraryCourseModuleCount } from '@/lib/library/resolveCourseModuleOutline'
import { parseEnrollmentsList } from '@/features/home/repHomeEnrollmentParsers'
import { listHatchEnrollments } from '@/features/hatch-learning/api'

export type RepHomeEnrolledCourse = {
  course: LibraryCourse
  enrollmentId: string
  enrollmentStatus: string
  updatedAt: string
  /**
   * From enrollments API. Set when the course was genuinely finished via
   * complete_module; null when status was only flipped to graduated by reassignment.
   */
  completedAt: string | null
  /** From enrollments API — used when library merge would zero out module_ids. */
  moduleCount: number
  firstModuleId: string | null
  completedModules: number
  progressPercent: number
}

export type EnrollmentCompletionInput = {
  enrollmentStatus: string
  completedAt?: string | null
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
    title: formatLibraryCourseTitle(e.course_title || 'Training program'),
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

/**
 * Single display formula for course % / bar across program cards, course detail,
 * and workspace: prefer completed÷total (same as the API), force 100% when genuinely done.
 */
export function resolveLearnerCourseProgressDisplay(input: {
  completedModules?: number | null
  totalModules?: number | null
  progressPercent?: number | null
  enrollmentStatus?: string | null
  completedAt?: string | null
}): { pct: number; completed: number; total: number } {
  const total =
    typeof input.totalModules === 'number' && Number.isFinite(input.totalModules)
      ? Math.max(0, Math.round(input.totalModules))
      : 0
  const completed =
    typeof input.completedModules === 'number' && Number.isFinite(input.completedModules)
      ? Math.max(0, Math.round(input.completedModules))
      : 0
  const status = (input.enrollmentStatus ?? '').trim()
  const done =
    Boolean(status) &&
    isEnrollmentCompleted(status, input.completedAt ?? null)

  if (done && total > 0) {
    return { pct: 100, completed: total, total }
  }
  if (done) {
    return { pct: 100, completed, total }
  }
  if (total > 0) {
    const pct = Math.min(100, Math.max(0, Math.round((completed / total) * 100)))
    return { pct, completed: Math.min(completed, total), total }
  }
  if (typeof input.progressPercent === 'number' && Number.isFinite(input.progressPercent)) {
    return {
      pct: Math.min(100, Math.max(0, Math.round(input.progressPercent))),
      completed,
      total,
    }
  }
  return { pct: 0, completed: 0, total: 0 }
}

/** Progress for program cards — uses enrollment API, with status fallbacks. */
export function resolveRepHomeProgramCardProgress(
  row: RepHomeEnrolledCourse,
): RepHomeProgramCardProgress {
  const total = resolveRepHomeProgramModuleCount(row)
  const { pct, completed } = resolveLearnerCourseProgressDisplay({
    completedModules: row.completedModules,
    totalModules: total,
    progressPercent: row.progressPercent,
    enrollmentStatus: row.enrollmentStatus,
    completedAt: row.completedAt,
  })

  if (isEnrollmentCompleted(row)) {
    const doneCount = total > 0 ? total : completed
    return {
      pct: 100,
      completed: doneCount,
      total,
      modulesLabel: total > 0 ? `${doneCount} of ${total} modules` : 'Completed',
    }
  }

  if (isEnrollmentPreviousProgram(row)) {
    return {
      pct,
      completed,
      total,
      modulesLabel:
        total > 0 ? `${completed} of ${total} modules · Previous program` : 'Previous program',
    }
  }

  return {
    pct,
    completed,
    total,
    modulesLabel:
      total > 0 ? `${completed} of ${total} modules` : `${pct}% complete`,
  }
}

function hasCompletedAt(completedAt?: string | null): boolean {
  return typeof completedAt === 'string' && completedAt.trim().length > 0
}

/**
 * Genuine course completion only.
 * - status === 'completed', or
 * - status === 'graduated' AND completed_at is set (normal graduate() after finish).
 * Reassignment marks other enrollments graduated without completed_at — those are not complete.
 */
export function isEnrollmentCompleted(
  statusOrRow: string | EnrollmentCompletionInput,
  completedAt?: string | null,
): boolean {
  if (typeof statusOrRow === 'string') {
    const status = statusOrRow.trim().toLowerCase()
    if (status === 'completed') return true
    if (status === 'graduated') return hasCompletedAt(completedAt)
    return false
  }
  return isEnrollmentCompleted(statusOrRow.enrollmentStatus, statusOrRow.completedAt)
}

/** Reassigned-away unfinished program: graduated without a real completion timestamp. */
export function isEnrollmentPreviousProgram(
  statusOrRow: string | EnrollmentCompletionInput,
  completedAt?: string | null,
): boolean {
  if (typeof statusOrRow === 'string') {
    return statusOrRow.trim().toLowerCase() === 'graduated' && !hasCompletedAt(completedAt)
  }
  return isEnrollmentPreviousProgram(statusOrRow.enrollmentStatus, statusOrRow.completedAt)
}

export type RepHomeProgramCardPathStatus = 'completed' | 'active' | 'locked' | 'previous'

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
  const completed = isEnrollmentCompleted(item) || pathStatus === 'completed'

  if (pathStatus === 'locked' || pathStatus === 'previous') {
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

/**
 * One card per course_id. Prefer a real completion (completedAt set), else the
 * most recently created/updated enrollment — mirrors the DB dedupe rule.
 */
export function dedupeRepHomeEnrolledCoursesByCourseId(
  rows: RepHomeEnrolledCourse[],
): RepHomeEnrolledCourse[] {
  const byCourse = new Map<string, RepHomeEnrolledCourse>()
  for (const row of rows) {
    const courseId = row.course.id?.trim()
    if (!courseId) continue
    const prev = byCourse.get(courseId)
    if (!prev) {
      byCourse.set(courseId, row)
      continue
    }
    const prevDone = Boolean(prev.completedAt)
    const nextDone = Boolean(row.completedAt)
    if (nextDone && !prevDone) {
      byCourse.set(courseId, row)
      continue
    }
    if (prevDone && !nextDone) continue
    const prevTs = Date.parse(prev.updatedAt) || 0
    const nextTs = Date.parse(row.updatedAt) || 0
    if (nextTs >= prevTs) byCourse.set(courseId, row)
  }
  return Array.from(byCourse.values())
}

function mapEnrollmentToRepHomeRow(e: HatchEnrollmentListItem): RepHomeEnrolledCourse {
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
    completedAt:
      typeof e.completed_at === 'string' && e.completed_at.trim() ? e.completed_at.trim() : null,
    moduleCount,
    firstModuleId:
      typeof e.first_module_id === 'string' && e.first_module_id.trim()
        ? e.first_module_id.trim()
        : null,
    completedModules,
    progressPercent,
  }
}

/** Fast path: enrollments only (used for home course map + resume strip). */
export async function fetchRepHomeEnrolledCourses(): Promise<RepHomeEnrolledCourse[]> {
  const enrollmentsRes = await listHatchEnrollments()
  const enrollments = parseEnrollmentsList(enrollmentsRes)
  return dedupeRepHomeEnrolledCoursesByCourseId(enrollments.map(mapEnrollmentToRepHomeRow))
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
  return formatLibraryCourseTitle(row.course.title?.trim() || 'Program')
}

/** Course title only, plus In progress / Completed when applicable (no enrolled/archived tags). */
export function formatRepHomeEnrollmentLabel(
  row: RepHomeEnrolledCourse,
  activeProgress?: RepHomeEnrollmentLabelProgress | null,
): string {
  const title = formatLibraryCourseTitle(row.course.title?.trim() || 'Program')
  const status = row.enrollmentStatus.trim().toLowerCase()

  if (isEnrollmentPreviousProgram(row)) return `${title} · Previous program`

  const progress =
    activeProgress?.enrollmentId === row.enrollmentId ? activeProgress : null
  const total =
    progress?.total_modules ??
    (isEnrollmentCompleted(row) ? resolveRepHomeProgramModuleCount(row) : 0)
  const completed =
    progress?.completed_modules ??
    (isEnrollmentCompleted(row) ? total : 0)
  const pct = progress?.progress_percent

  const allModulesDone =
    total > 0 &&
    (completed >= total || (typeof pct === 'number' && pct >= 100))

  if (allModulesDone || isEnrollmentCompleted(row)) return `${title} · Completed`
  if (status === 'in_progress') return `${title} · In progress`
  return title
}

export function filterRepHomeCourses(
  items: RepHomeEnrolledCourse[],
  filter: 'all' | 'new' | 'completed' | 'left',
): RepHomeEnrolledCourse[] {
  if (filter === 'all') return items
  if (filter === 'completed') {
    return items.filter((x) => isEnrollmentCompleted(x))
  }
  if (filter === 'left') {
    return items.filter((x) => !isEnrollmentCompleted(x) && !isEnrollmentPreviousProgram(x))
  }
  const recent = [...items]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .filter((x) => !isEnrollmentCompleted(x) && !isEnrollmentPreviousProgram(x))
    .slice(0, 4)
  const recentIds = new Set(recent.map((x) => x.course.id))
  return items.filter((x) => recentIds.has(x.course.id))
}
