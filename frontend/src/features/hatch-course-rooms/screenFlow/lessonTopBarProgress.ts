/**
 * Measured learner progress for the lesson/module top bar.
 * Uses completed work only — never invents percentages from decorative screen counts.
 */

import type { Module, Course } from '@/features/hatch-course-rooms/types'
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'

const SYNTHETIC_SCREEN_TYPES = new Set([
  'module_complete',
  'complete',
  'celebration',
  'tutor_welcome',
])

function isWorkBlock(block: { id?: string; type?: string }): boolean {
  const id = block.id?.trim()
  if (!id) return false
  const t = (block.type ?? '').toLowerCase()
  if (SYNTHETIC_SCREEN_TYPES.has(t)) return false
  return true
}

/**
 * Module-scoped % = completed content blocks / total content blocks.
 * Includes local + API completed IDs. Counts the current incomplete block
 * once the learner has started it (flow index > 0 or any completion).
 */
export function resolveModuleWorkProgressPercent(input: {
  module: Module
  completedBlockIds: string[]
  /** Current flow index within this module's screen list (0-based). */
  currentFlowIndex?: number
  /** Screen/block id currently open. */
  currentBlockId?: string | null
}): number {
  const workBlocks = (input.module.blocks ?? []).filter(isWorkBlock)
  const total = workBlocks.length
  if (total <= 0) {
    if ((input.module.progressStatus ?? '').toLowerCase() === 'completed') return 100
    return 0
  }

  if ((input.module.progressStatus ?? '').toLowerCase() === 'completed') return 100

  const done = new Set(
    (input.completedBlockIds ?? []).map((id) => id.trim()).filter(Boolean),
  )
  let completed = workBlocks.filter((b) => done.has(b.id.trim())).length

  const currentId = input.currentBlockId?.trim()
  const flowIdx = input.currentFlowIndex ?? 0
  if (
    currentId &&
    !done.has(currentId) &&
    workBlocks.some((b) => b.id.trim() === currentId) &&
    (flowIdx > 0 || completed > 0)
  ) {
    // Learner is mid-lesson: count the active block as started (not finished).
    // Half-credit avoids jumping the bar to "done" before Continue persists completion.
    completed += 0.5
  }

  return Math.min(100, Math.max(0, Math.round((completed / total) * 100)))
}

/**
 * Prefer this module's completed work for the in-lesson top bar.
 * Course-wide % is shown on the course landing; using incomplete sibling
 * payloads here would under- or over-count and look invented.
 */
export function resolveLessonTopBarProgressPercent(input: {
  courseId: string
  course: Course | null | undefined
  module: Module
  completedBlockIds: string[]
  currentFlowIndex?: number
  currentBlockId?: string | null
}): number {
  void input.courseId
  void input.course
  return resolveModuleWorkProgressPercent({
    module: input.module,
    completedBlockIds: input.completedBlockIds,
    currentFlowIndex: input.currentFlowIndex,
    currentBlockId: input.currentBlockId,
  })
}

export function formatModuleHeaderTitle(moduleTitle: string, moduleOrder?: number | null): string {
  const title = formatLibraryCourseTitle(moduleTitle.trim() || 'Module')
  if (moduleOrder != null && moduleOrder > 0) {
    return `Module ${moduleOrder}: ${title}`
  }
  return title
}
