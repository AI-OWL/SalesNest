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

/** Visible lessons: sorted DB blocks with legacy lesson_video rows omitted. */
export function buildVisibleLessons<T extends OutlineLessonBlock>(blocks: T[] | null | undefined): T[] {
  return filterLessonVideoBlocks(sortContentBlocks(blocks ?? []))
}

/** Short kind label for outline rows (curriculum, lesson detail badge, editor). */
export function lessonOutlineKindShort(blockType: string | undefined): string {
  const type = (blockType || '').toLowerCase()
  if (type === 'intro') return 'Intro'
  if (type.startsWith('read')) return 'Learn'
  if (type.includes('quiz')) return 'Quiz'
  if (type.startsWith('activity_')) return 'Practice'
  if (type.includes('assessment')) return 'Cert'
  if (type === 'complete') return 'Done'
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
  lessons: { id: string }[],
  lessonId: string,
): number {
  return lessons.findIndex((lesson) => lesson.id === lessonId)
}
