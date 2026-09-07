import type { ContentBlock, ModuleSummary } from '@/features/hatch-learning/api';

export type LessonAccess = 'completed' | 'current' | 'locked';

export function isModuleUnlocked(
  module: ModuleSummary,
  modulesInOrder: ModuleSummary[],
): boolean {
  if (module.is_locked === false) return true;
  if (module.is_locked === true) return false;
  const idx = modulesInOrder.findIndex((m) => m.id === module.id);
  if (idx <= 0) return true;
  return modulesInOrder[idx - 1]?.progress_status === 'completed';
}

export function getLessonAccess(
  block: ContentBlock,
  blocksInOrder: ContentBlock[],
): LessonAccess {
  if (block.is_completed) return 'completed';
  if (block.is_locked === true) return 'locked';
  if (block.is_locked === false) {
    const sorted = sortBlocks(blocksInOrder);
    const firstIncomplete = sorted.find((b) => !b.is_completed);
    return firstIncomplete?.id === block.id ? 'current' : 'locked';
  }
  const sorted = sortBlocks(blocksInOrder);
  const firstIncomplete = sorted.find((b) => !b.is_completed);
  if (!firstIncomplete) return 'completed';
  if (firstIncomplete.id === block.id) return 'current';
  const idx = sorted.findIndex((b) => b.id === block.id);
  const firstIdx = sorted.findIndex((b) => b.id === firstIncomplete.id);
  return idx < firstIdx ? 'completed' : 'locked';
}

/**
 * Lesson access from enrollment progress counts (course outline has no per-block flags).
 * Assumes sequential completion: first N lessons done, next is current, rest locked.
 */
export function getOutlineLessonAccess(opts: {
  lessonIndex: number
  lessonCount: number
  blocksCompleted: number
  moduleProgressStatus?: string | null
  moduleUnlocked: boolean
}): LessonAccess {
  if (!opts.moduleUnlocked) return 'locked'
  const status = (opts.moduleProgressStatus ?? '').toLowerCase()
  if (status === 'completed' || opts.lessonCount <= 0) return 'completed'
  const done = Math.max(0, Math.min(opts.lessonCount, Math.floor(opts.blocksCompleted)))
  if (opts.lessonIndex < done) return 'completed'
  if (opts.lessonIndex === done) return 'current'
  return 'locked'
}

/**
 * Learner course-structure access: merge local learn progress (completed block ids +
 * saved outline block id) with API counts so the outline matches the workspace.
 */
export function getLearnerOutlineLessonAccess(opts: {
  lessonId: string
  lessonIndex: number
  lessons: { id: string; parentBlockId?: string }[]
  completedBlockIds: Set<string>
  /** @deprecated Prefer currentBlockId — screen index drifts from outline when tutor_welcome / read parts exist. */
  flowIndex?: number
  currentBlockId?: string | null
  apiBlocksCompleted: number
  moduleProgressStatus?: string | null
  moduleUnlocked: boolean
}): LessonAccess {
  if (!opts.moduleUnlocked) return 'locked'
  const status = (opts.moduleProgressStatus ?? '').toLowerCase()
  if (status === 'completed' || opts.lessons.length <= 0) return 'completed'

  const hasLocalProgress =
    Boolean(opts.currentBlockId) ||
    (typeof opts.flowIndex === 'number' && opts.flowIndex > 0) ||
    opts.completedBlockIds.size > 0

  // No local learn progress — fall back to API completed-block count.
  if (!hasLocalProgress && opts.apiBlocksCompleted > 0) {
    return getOutlineLessonAccess({
      lessonIndex: opts.lessonIndex,
      lessonCount: opts.lessons.length,
      blocksCompleted: opts.apiBlocksCompleted,
      moduleProgressStatus: opts.moduleProgressStatus,
      moduleUnlocked: opts.moduleUnlocked,
    })
  }

  const lessonCompleted = (lessonId: string) => {
    if (opts.completedBlockIds.has(lessonId)) return true
    const sep = '__part_'
    const idx = lessonId.lastIndexOf(sep)
    if (idx > 0 && opts.completedBlockIds.has(lessonId.slice(0, idx))) return true
    const lesson = opts.lessons.find((row) => row.id === lessonId) as
      | { id: string; parentBlockId?: string }
      | undefined
    if (lesson?.parentBlockId && opts.completedBlockIds.has(lesson.parentBlockId)) {
      return true
    }
    return false
  }

  // Explicit completion wins so reps can reopen finished lessons after flow index resets.
  if (lessonCompleted(opts.lessonId)) return 'completed'

  const currentBlockId = opts.currentBlockId?.trim() || null
  if (currentBlockId) {
    let currentIdx = opts.lessons.findIndex((lesson) => lesson.id === currentBlockId)
    if (currentIdx < 0) {
      currentIdx = opts.lessons.findIndex(
        (lesson) =>
          (lesson as { parentBlockId?: string }).parentBlockId === currentBlockId ||
          lesson.id.startsWith(`${currentBlockId}__part_`),
      )
    }
    if (currentIdx >= 0) {
      if (opts.lessonIndex < currentIdx) return 'completed'
      if (opts.lessonIndex === currentIdx) return 'current'
      return 'locked'
    }
  }

  const firstIncompleteIdx = opts.lessons.findIndex((lesson) => !lessonCompleted(lesson.id))
  if (firstIncompleteIdx < 0) return 'completed'
  if (opts.lessonIndex < firstIncompleteIdx) return 'completed'
  if (opts.lessonIndex === firstIncompleteIdx) return 'current'
  return 'locked'
}

export function sortBlocks(blocks: ContentBlock[]): ContentBlock[] {
  return [...blocks].sort((a, b) => a.order_index - b.order_index);
}

export function firstIncompleteBlockId(blocks: ContentBlock[]): string | null {
  const sorted = sortBlocks(blocks);
  return sorted.find((b) => !b.is_completed)?.id ?? null;
}

export function allLessonsComplete(blocks: ContentBlock[]): boolean {
  const sorted = sortBlocks(blocks);
  return sorted.length > 0 && sorted.every((b) => b.is_completed);
}

export function isVoiceTrainingUnlocked(blocks: ContentBlock[]): boolean {
  return allLessonsComplete(blocks);
}

/** First module that is not completed and is unlocked (or first in course). */
export function firstActiveModuleId(modulesInOrder: ModuleSummary[]): string | null {
  const next = modulesInOrder.find(
    (m) => m.progress_status !== 'completed' && isModuleUnlocked(m, modulesInOrder),
  );
  return next?.id ?? modulesInOrder[0]?.id ?? null;
}
