import type { ModuleSummary } from '@/features/hatch-learning/api'
import {
  getCompletedBlocks,
  getModuleFlowIndex,
  getModuleFlowTotal,
} from '@/features/hatch-course-rooms/progressStorage'
import { isEnrollmentCompleted } from '@/features/home/repHomeEnrolledCourses'

export type LearnerLessonProgressDisplay = {
  /** 0 to 100, lesson-weighted across the course (includes in-progress modules). */
  pct: number
  completedLessons: number
  totalLessons: number
  completedModules: number
  totalModules: number
}

type OutlineModule = {
  id: string
  content_blocks?: { id: string }[] | null
}

/**
 * Course bar progress from lessons (not only finished modules), so 4/10 in module 1
 * moves the bar. Merges API block counts with local learn flow position ("4 / 10").
 */
export function resolveLearnerLessonProgressDisplay(input: {
  courseId: string
  outlineModules: OutlineModule[]
  progressModules?: ModuleSummary[] | null
  enrollmentStatus?: string | null
  completedAt?: string | null
}): LearnerLessonProgressDisplay {
  const progressById = new Map(
    (input.progressModules ?? []).map((m) => [String(m.id), m] as const),
  )
  const outline =
    input.outlineModules.length > 0
      ? [...input.outlineModules]
      : (input.progressModules ?? []).map((m) => ({
          id: m.id,
          content_blocks: Array.from({ length: Math.max(0, m.blocks_total || 0) }, (_, i) => ({
            id: `${m.id}-slot-${i}`,
          })),
        }))

  const totalModules = outline.length
  let completedModules = 0
  let completedLessons = 0
  let totalLessons = 0

  const enrollmentDone =
    Boolean(input.enrollmentStatus) &&
    isEnrollmentCompleted(input.enrollmentStatus!, input.completedAt ?? null)

  for (const mod of outline) {
    const prog = progressById.get(String(mod.id))
    const outlineCount = Array.isArray(mod.content_blocks) ? mod.content_blocks.length : 0
    const flowTotal = getModuleFlowTotal(mod.id)
    const lessonTotal = Math.max(
      outlineCount,
      typeof prog?.blocks_total === 'number' ? prog.blocks_total : 0,
      flowTotal,
      0,
    )
    totalLessons += lessonTotal

    const moduleDone =
      enrollmentDone || (prog?.progress_status ?? '').toLowerCase() === 'completed'
    if (moduleDone) {
      completedModules += 1
      completedLessons += lessonTotal > 0 ? lessonTotal : 0
      continue
    }

    if (lessonTotal <= 0) continue

    const apiDone =
      typeof prog?.blocks_completed === 'number' && Number.isFinite(prog.blocks_completed)
        ? Math.max(0, prog.blocks_completed)
        : 0
    const localDone = getCompletedBlocks(input.courseId, mod.id).size
    const flowIdx = getModuleFlowIndex(mod.id)
    let reached = Math.max(apiDone, localDone)
    // Match workspace "N / total": once the learner has moved past the first screen,
    // count the current screen toward progress (index 3 → 4 lessons).
    if (flowIdx > 0 || reached > 0) {
      reached = Math.max(reached, flowIdx + 1)
    }
    completedLessons += Math.min(lessonTotal, reached)
  }

  if (enrollmentDone && totalModules > 0) {
    return {
      pct: 100,
      completedLessons: totalLessons,
      totalLessons,
      completedModules: totalModules,
      totalModules,
    }
  }

  const pct =
    totalLessons > 0
      ? Math.min(100, Math.max(0, Math.round((completedLessons / totalLessons) * 100)))
      : totalModules > 0
        ? Math.min(100, Math.max(0, Math.round((completedModules / totalModules) * 100)))
        : 0

  return {
    pct,
    completedLessons,
    totalLessons,
    completedModules,
    totalModules,
  }
}
