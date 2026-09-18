'use client'

import { useMemo } from 'react'
import { BlockPreview } from '@/features/hatch-course/components/BlockPreview'
import { adaptBlock } from '@/features/hatch-course-rooms/adapter'
import type { Block } from '@/features/hatch-course-rooms/types'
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

import { normalizeBlockContent } from '@/lib/hatch/normalizeBlockContent'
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
  // Keep expanded Learn parts locked so preview matches learner pagination.
  const raw = lesson.content && typeof lesson.content === 'object' && !Array.isArray(lesson.content)
    ? (lesson.content as Record<string, unknown>)
    : null
  if (raw?.__tutorLessonLocked === true && Array.isArray(raw.__tutorLessonSections)) {
    payload.__tutorLessonLocked = true
    payload.__tutorLessonSections = raw.__tutorLessonSections
    if (typeof raw.__parentBlockId === 'string') payload.__parentBlockId = raw.__parentBlockId
    if (typeof raw.__lessonPartIndex === 'number') payload.__lessonPartIndex = raw.__lessonPartIndex
    if (typeof raw.__lessonPartCount === 'number') payload.__lessonPartCount = raw.__lessonPartCount
  }
  return { ...block, payload } as Block
}

type LibraryLessonBlockPreviewProps = {
  lesson: LessonBlock
  lessonIndex: number
  moduleId: string
  courseId?: string
  onLessonContentGenerated?: () => void | Promise<void>
}

/**
 * Library admin preview: same learner UI as other blocks (IntroCard, reads, activities).
 * Curriculum-aligned headings for non-intro blocks (not internal Lesson 1/2 DNA labels).
 */
export function LibraryLessonBlockPreview({
  lesson,
  lessonIndex,
  moduleId,
  courseId,
  onLessonContentGenerated,
}: LibraryLessonBlockPreviewProps) {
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

  const block =
    blockType === 'intro' ? adapted : patchBlockForLibraryPreview(adapted, lesson, lessonIndex)

  const isVoiceAssessmentStep =
    block.type === 'module_assessment' || block.type === 'module_assessment_report'

  return (
    <div className="library-lesson-preview w-full text-foreground [&_.max-w-6xl]:max-w-none">
      {isVoiceAssessmentStep ? (
        <p className="mb-3 rounded-lg bg-[color:var(--s3)]/60 px-3 py-2 text-[12px] leading-relaxed text-[color:var(--t2)]">
          Use <span className="font-semibold text-[color:var(--t1)]">Review as learner</span> or{' '}
          <span className="font-semibold text-[color:var(--t1)]">Start lesson</span> above to launch the live voice
          certification.
        </p>
      ) : null}
      <BlockPreview
        block={block}
        moduleId={moduleId}
        courseId={courseId}
        preview={isVoiceAssessmentStep}
        onLessonContentGenerated={onLessonContentGenerated}
      />
    </div>
  )
}
