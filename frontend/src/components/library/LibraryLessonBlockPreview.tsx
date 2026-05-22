'use client'

import { useMemo } from 'react'
import { BlockPreview } from '@/features/hatch-course/components/BlockPreview'
import { adaptBlock } from '@/features/hatch-course-rooms/adapter'
import type { Block } from '@/features/hatch-course-rooms/types'
import { LessonContentPreview } from '@/components/library/LessonContentPreview'
import {
  lessonDisplayTitle,
  lessonListPrimary,
} from '@/lib/library/libraryCurriculumContent'

type LessonBlock = {
  id: string
  block_type: string
  order_index: number
  title?: string | null
  content?: unknown
}

function normalizeBlockContent(
  content: unknown,
): Record<string, unknown> | string | null {
  if (content == null) return null
  if (typeof content === 'string') return content
  if (typeof content === 'object' && !Array.isArray(content)) {
    return content as Record<string, unknown>
  }
  return null
}

/** DNA payloads use internal "Lesson 1 — …" labels; map to this curriculum step's topic. */
export function previewContentTitle(lesson: LessonBlock, lessonIndex: number): string {
  const raw = lessonDisplayTitle(lesson)
  const stripped = raw.replace(/^Lesson\s+\d+\s*[—–-]\s*/i, '').trim()
  if (stripped && stripped.length > 2) return stripped
  const fromList = lessonListPrimary(lesson, lessonIndex)
  const part = fromList.split('·')[1]?.trim()
  return part || raw || 'Lesson content'
}

function patchBlockForLibraryPreview(block: Block, lesson: LessonBlock, lessonIndex: number): Block {
  const heading = previewContentTitle(lesson, lessonIndex)
  const payload = { ...(block.payload as Record<string, unknown>) }
  payload.title = heading
  if ('lessonLabel' in payload) {
    payload.lessonLabel = `Step ${lessonIndex + 1}`
  }
  return { ...block, payload } as Block
}

type LibraryLessonBlockPreviewProps = {
  lesson: LessonBlock
  lessonIndex: number
}

/**
 * Library admin preview: intro = readable overview (no "Enter module" gamer shell).
 * Other blocks = learner UI with curriculum-aligned headings (not internal Lesson 1/2 DNA labels).
 */
export function LibraryLessonBlockPreview({ lesson, lessonIndex }: LibraryLessonBlockPreviewProps) {
  const blockType = lesson.block_type.toLowerCase()

  const adapted = useMemo(
    () =>
      adaptBlock({
        id: lesson.id,
        block_type: lesson.block_type,
        order_index: lesson.order_index,
        title: lesson.title ?? null,
        content: normalizeBlockContent(lesson.content),
      }),
    [lesson],
  )

  if (blockType === 'intro') {
    return (
      <LessonContentPreview
        content={lesson.content}
        blockType={lesson.block_type}
        className="px-1 py-2"
      />
    )
  }

  const patched = patchBlockForLibraryPreview(adapted, lesson, lessonIndex)

  return (
    <div className="library-lesson-preview w-full [&_.max-w-6xl]:max-w-none">
      <BlockPreview block={patched} />
    </div>
  )
}
