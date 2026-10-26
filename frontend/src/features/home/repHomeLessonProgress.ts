import type { ModuleSummary } from '@/features/hatch-learning/api'
import {
  getCompletedBlocks,
  getModuleFlowBlockId,
  getModuleFlowTotal,
} from '@/features/hatch-course-rooms/progressStorage'
import { outlineLessonIndex } from '@/lib/curriculum/visibleLessons'
import { buildExpandedVisibleLessons } from '@/lib/curriculum/expandedVisibleLessons'
import { isEnrollmentCompleted } from '@/features/home/repHomeEnrolledCourses'

export type LearnerLessonProgressDisplay = {
  /** 0–100, lesson-weighted across the course (includes in-progress modules). */
  pct: number
  /** 0–100, finished modules only. Learner-facing course progress uses this. */
  modulePct: number
  completedLessons: number
  totalLessons: number
  completedModules: number
  totalModules: number
}

type OutlineModule = {
  id: string
  content_blocks?: { id: string; block_type?: string; order_index?: number; title?: string | null; content?: unknown }[] | null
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
  const outline: OutlineModule[] =
    input.outlineModules.length > 0
      ? [...input.outlineModules]
      : (input.progressModules ?? []).map((m) => ({
          id: m.id,
          content_blocks: Array.from({ length: Math.max(0, m.blocks_total || 0) }, (_, i) => ({
            id: `${m.id}-slot-${i}`,
            block_type: undefined,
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
    const rawBlocks = mod.content_blocks ?? []
    const canExpand = rawBlocks.some((b) => typeof b.block_type === 'string')
    const visibleLessons = canExpand
      ? buildExpandedVisibleLessons(
          rawBlocks.filter(
            (b): b is { id: string; block_type: string; order_index?: number; title?: string | null; content?: unknown } =>
              typeof b.block_type === 'string',
          ),
        )
      : rawBlocks.map((b, index) => ({
          id: b.id,
          block_type: 'read',
          order_index: index,
          parentBlockId: b.id,
          partIndex: null,
          partCount: null,
          isExamplePart: false,
        }))
    const outlineCount = visibleLessons.length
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
    const currentBlockId = getModuleFlowBlockId(mod.id)
    let reached = Math.max(apiDone, localDone)
    if (currentBlockId) {
      const currentIdx = outlineLessonIndex(visibleLessons, currentBlockId)
      if (currentIdx >= 0) {
        reached = Math.max(reached, currentIdx + 1)
      }
    }
    completedLessons += Math.min(lessonTotal, reached)
  }

  if (enrollmentDone && totalModules > 0) {
    return {
      pct: 100,
      modulePct: 100,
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
  const modulePct =
    totalModules > 0
      ? Math.min(100, Math.max(0, Math.round((completedModules / totalModules) * 100)))
      : 0

  return {
    pct,
    modulePct,
    completedLessons,
    totalLessons,
    completedModules,
    totalModules,
  }
}
