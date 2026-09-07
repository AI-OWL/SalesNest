/**
 * Outline lessons that match the real learner screen list for read blocks.
 * Uses the same expandReadBlocksIntoLessons path as useModuleFlow.
 */

import { adaptBlock } from '@/features/hatch-course-rooms/adapter'
import {
  expandReadBlocksIntoLessons,
  parseReadLessonPartId,
  parentBlockIdOfScreen,
  READ_LESSON_PART_SUFFIX,
} from '@/features/hatch-course-rooms/screenFlow/expandReadLessons'
import type { Screen } from '@/features/hatch-course-rooms/screenFlow/screenFlowTypes'
import { filterLessonVideoBlocks } from '@/features/hatch-course/lib/filterLessonVideoBlocks'
import { normalizeBlockContent } from '@/lib/hatch/normalizeBlockContent'

export type ExpandedOutlineLesson = {
  id: string
  block_type: string
  order_index: number
  title?: string | null
  content?: unknown
  /** DB content_block id this screen came from. */
  parentBlockId: string
  partIndex: number | null
  partCount: number | null
  /** Say this / Not this (or other example) page split from a Learn block. */
  isExamplePart: boolean
}

type SourceBlock = {
  id: string
  block_type: string
  order_index?: number
  title?: string | null
  content?: unknown
}

function sortByOrderIndex<T extends { order_index?: number }>(blocks: T[]): T[] {
  return [...blocks].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function sectionFromPayload(payload: Record<string, unknown>): {
  heading?: string
  isExample: boolean
} {
  const sections = Array.isArray(payload.__tutorLessonSections)
    ? payload.__tutorLessonSections
    : []
  const section = asRecord(sections[0])
  const heading = typeof section.heading === 'string' ? section.heading.trim() : ''
  const goodBad = asRecord(section.goodBad)
  const hasGoodBad = Boolean(
    (typeof goodBad.good === 'string' && goodBad.good.trim()) ||
      (typeof goodBad.bad === 'string' && goodBad.bad.trim()),
  )
  const headingLooksExample = /(?:^|\s·\s)example$/i.test(heading) || /^example$/i.test(heading)
  return {
    heading: heading || undefined,
    isExample: hasGoodBad || headingLooksExample,
  }
}

function screenToOutlineLesson(
  screen: Screen,
  sourceById: Map<string, SourceBlock>,
  orderIndex: number,
): ExpandedOutlineLesson {
  const payload = asRecord(screen.payload)
  const parentBlockId = parentBlockIdOfScreen(screen) ?? screen.id
  const source = sourceById.get(parentBlockId)
  const parsed = parseReadLessonPartId(screen.id)
  const partIndex =
    typeof payload.__lessonPartIndex === 'number'
      ? payload.__lessonPartIndex
      : parsed?.partIndex ?? null
  const { heading, isExample } = sectionFromPayload(payload)

  const sourceTitle =
    typeof source?.title === 'string' && source.title.trim() ? source.title.trim() : null
  const payloadTitle =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim()
      : typeof payload.__blockTitle === 'string' && payload.__blockTitle.trim()
        ? payload.__blockTitle.trim()
        : null

  let title: string | null = sourceTitle ?? payloadTitle
  if (isExample) {
    title = heading || 'Example'
  } else if (heading && parsed) {
    title = heading !== sourceTitle ? heading : sourceTitle ?? heading
  }

  const blockType = isExample
    ? 'read_example'
    : source?.block_type || String(screen.type || 'read')

  const content =
    parsed || payload.__tutorLessonLocked === true
      ? {
          ...payload,
          __tutorLessonLocked: true,
          ...(Array.isArray(payload.__tutorLessonSections)
            ? { __tutorLessonSections: payload.__tutorLessonSections }
            : {}),
        }
      : (source?.content ?? payload)

  return {
    id: screen.id,
    block_type: blockType,
    order_index: orderIndex,
    title,
    content,
    parentBlockId,
    partIndex,
    partCount:
      typeof payload.__lessonPartCount === 'number' && Number.isFinite(payload.__lessonPartCount)
        ? payload.__lessonPartCount
        : null,
    isExamplePart: isExample,
  }
}

/**
 * Same read-expansion as learner useModuleFlow (without tutor_welcome / assessment injects).
 * Modules with no expandable read content stay 1:1 with DB blocks (minus lesson_video).
 */
export function buildExpandedVisibleLessons(
  blocks: SourceBlock[] | null | undefined,
): ExpandedOutlineLesson[] {
  const sorted = filterLessonVideoBlocks(
    sortByOrderIndex(
      (blocks ?? []).filter(
        (b): b is SourceBlock =>
          Boolean(b && typeof b.id === 'string' && typeof b.block_type === 'string'),
      ),
    ),
  )

  if (sorted.length === 0) return []

  const sourceById = new Map(sorted.map((b) => [b.id, b] as const))
  const screens = expandReadBlocksIntoLessons(
    sorted.map((b) =>
      adaptBlock({
        id: b.id,
        block_type: b.block_type,
        order_index: b.order_index ?? 0,
        title: typeof b.title === 'string' ? b.title : null,
        content: normalizeBlockContent(b.content),
      }),
    ),
  )

  return screens.map((screen, index) => screenToOutlineLesson(screen, sourceById, index))
}

/** Resolve a deep-linked id (DB block or `__part_N`) onto the expanded outline list. */
export function resolveExpandedLessonId(
  lessons: ExpandedOutlineLesson[],
  targetId: string | null | undefined,
): string | null {
  if (!lessons.length) return null
  if (!targetId) return lessons[0]!.id
  const exact = lessons.find((l) => l.id === targetId)
  if (exact) return exact.id
  const firstPart = lessons.find(
    (l) =>
      l.parentBlockId === targetId ||
      l.id.startsWith(`${targetId}${READ_LESSON_PART_SUFFIX}`),
  )
  return firstPart?.id ?? lessons[0]!.id
}

export function parentBlockIdFromLessonId(lessonId: string): string {
  return parseReadLessonPartId(lessonId)?.parentId ?? lessonId
}
