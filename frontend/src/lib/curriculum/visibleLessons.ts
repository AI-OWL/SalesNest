/** Single source of truth for curriculum lesson ordering and outline titles. */

import { filterLessonVideoBlocks } from '@/features/hatch-course/lib/filterLessonVideoBlocks'
import { humanizeDisplayText } from '@/lib/copy/humanize'

export type OutlineLessonBlock = {
  id?: string
  block_type?: string
  order_index?: number
  title?: string | null
  content?: unknown
}

export function sortContentBlocks<T extends { order_index?: number }>(blocks: T[]): T[] {
  return [...blocks].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
}

/**
 * Visible lessons as raw DB content blocks (sorted, lesson_video omitted).
 * Use for block_flow editing / reordering only.
 * For learner-matching outlines, use buildExpandedVisibleLessons.
 */
export function buildVisibleLessons<T extends OutlineLessonBlock>(blocks: T[] | null | undefined): T[] {
  return filterLessonVideoBlocks(sortContentBlocks(blocks ?? []))
}

export {
  buildExpandedVisibleLessons,
  resolveExpandedLessonId,
  parentBlockIdFromLessonId,
  type ExpandedOutlineLesson,
} from '@/lib/curriculum/expandedVisibleLessons'

/** Short kind label for outline rows (curriculum, lesson detail badge, editor). */
export function lessonOutlineKindShort(blockType: string | undefined): string {
  const type = (blockType || '').toLowerCase()
  if (type === 'intro') return 'Intro'
  // Example screens (expanded Learn parts or DNA read_*_examples) before generic Learn.
  if (type.includes('example')) return 'Example'
  if (type.startsWith('read')) return 'Learn'
  if (type.includes('quiz')) return 'Quiz'
  if (type.startsWith('activity_')) return 'Practice'
  if (type.includes('assessment')) return 'Cert'
  if (type === 'complete') return 'Done'
  if (type === 'course_lesson') return 'Lesson'
  return 'Step'
}

/**
 * Outline title shared by curriculum, lesson detail, module editor, and learner landing.
 * Prefers block.title, then falls back to "Lesson N · Kind".
 */
export function lessonOutlineTitle(block: OutlineLessonBlock, index: number): string {
  const titled = typeof block.title === 'string' ? humanizeDisplayText(block.title.trim()) : ''
  if (titled) return titled
  return `Lesson ${index + 1} · ${lessonOutlineKindShort(block.block_type)}`
}

/** Optional secondary line when block.title is set (type · Lesson N). */
export function lessonOutlineHint(block: OutlineLessonBlock, index: number): string | null {
  const titled = typeof block.title === 'string' ? humanizeDisplayText(block.title.trim()) : ''
  if (!titled) return null
  return `${lessonOutlineKindShort(block.block_type)} · Lesson ${index + 1}`
}

export function outlineLessonIndex(
  lessons: { id: string; parentBlockId?: string }[],
  lessonId: string,
): number {
  const exact = lessons.findIndex((lesson) => lesson.id === lessonId)
  if (exact >= 0) return exact
  // Learner flow stores parent DB id as current block; map to first expanded part.
  return lessons.findIndex(
    (lesson) =>
      lesson.parentBlockId === lessonId ||
      lesson.id.startsWith(`${lessonId}__part_`),
  )
}
