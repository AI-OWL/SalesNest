'use client'

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { RotateCcw } from 'lucide-react'
import { adaptBlock } from '@/features/hatch-course-rooms/adapter'
import { supportsInteractiveAdminPreview } from '@/features/hatch-course-rooms/screenFlow/supportsInteractiveAdminPreview'
import { lessonContentNeedsGeneration } from '@/features/hatch-course/lib/moduleContentComplete'
import { hatchGenerateLog, summarizeLessonContent } from '@/lib/hatch/hatchGenerateDebug'
import { BlockPreview } from './BlockPreview'
import type { ContentBlock } from '@/store/hatchCourseStore'
import type { LessonFooterNavHandlers } from '@/features/hatch-course-rooms/screenFlow/screenFlowTypes'
import { cn } from '@/lib/utils'
import { editorGhostBtnClass, moduleEditorPreviewCardWidth } from './adminEditorStyles'

type LiveLessonPreviewProps = {
  block: ContentBlock
  draftContent: Record<string, unknown> | null
  moduleId: string
  courseId?: string
  moduleTitle?: string | null
  onRegisterTutorNav?: (handlers: LessonFooterNavHandlers | null) => void
  /** Refresh editor state after Generate this lesson in the preview pane. */
  onLessonContentGenerated?: () => void | Promise<void>
  className?: string
  style?: CSSProperties
}

/** Clean live learner preview — interactive for multi-step activities. */
export function LiveLessonPreview({
  block,
  draftContent,
  moduleId,
  courseId,
  moduleTitle = null,
  onRegisterTutorNav,
  onLessonContentGenerated,
  className,
  style,
}: LiveLessonPreviewProps) {
  const [remountKey, setRemountKey] = useState(0)

  const previewContent = useMemo(() => {
    const persisted = (block.content ?? {}) as Record<string, unknown>
    if (!draftContent) {
      console.log('[hatch-generate] LiveLessonPreview using persisted', {
        blockId: block.id,
        ...summarizeLessonContent(persisted),
      })
      if (lessonContentNeedsGeneration(persisted)) {
        hatchGenerateLog('preview persisted still empty', {
          blockId: block.id,
          ...summarizeLessonContent(persisted),
        })
      }
      return persisted
    }
    if (
      lessonContentNeedsGeneration(draftContent) &&
      !lessonContentNeedsGeneration(persisted)
    ) {
      console.log('[hatch-generate] LiveLessonPreview ignoring empty draft → persisted', {
        blockId: block.id,
        draft: summarizeLessonContent(draftContent),
        persisted: summarizeLessonContent(persisted),
      })
      hatchGenerateLog('preview ignoring empty draft, using persisted', {
        blockId: block.id,
        draft: summarizeLessonContent(draftContent),
        persisted: summarizeLessonContent(persisted),
      })
      return persisted
    }
    console.log('[hatch-generate] LiveLessonPreview using draft', {
      blockId: block.id,
      ...summarizeLessonContent(draftContent),
    })
    return draftContent
  }, [block.content, block.id, draftContent])

  const adapted = useMemo(
    () =>
      adaptBlock({
        id: block.id,
        block_type: block.block_type,
        order_index: block.order_index,
        title:
          typeof previewContent.title === 'string' && previewContent.title.trim()
            ? previewContent.title.trim()
            : null,
        content: previewContent,
      }),
    [block.id, block.block_type, block.order_index, previewContent],
  )

  const interactive = supportsInteractiveAdminPreview(adapted.type)

  // New lesson / content identity → fresh preview instance
  useEffect(() => {
    setRemountKey(0)
  }, [block.id, adapted.type, block.content])

  return (
    <aside
      className={cn(
        'flex h-full min-h-0 min-w-0 flex-col bg-[color:var(--bg)]',
        className,
      )}
      style={style}
      aria-label="Learner preview"
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-6">
        <p className="text-sn-xs font-medium uppercase tracking-[0.12em] text-[color:var(--t3)]">Preview</p>
        {interactive ? (
          <button
            type="button"
            className={cn(editorGhostBtnClass, 'shrink-0')}
            onClick={() => setRemountKey((k) => k + 1)}
            title="Restart preview"
            aria-label="Restart preview"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Restart
          </button>
        ) : null}
      </div>
      <div
        className="sn-v3-scrollbar h-0 min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-auto px-3 py-5 touch-pan-y sm:px-4 sm:py-6"
      >
        <div
          className={cn(
            moduleEditorPreviewCardWidth,
            'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4 sm:p-5',
            !interactive &&
              '[&_button:not([data-tutor-page-nav]_button)]:pointer-events-none [&_input]:pointer-events-none [&_textarea]:pointer-events-none',
          )}
        >
          <BlockPreview
            key={`${block.id}-${adapted.type}-${remountKey}`}
            block={adapted}
            moduleId={moduleId}
            courseId={courseId}
            moduleTitle={moduleTitle}
            onRegisterTutorNav={onRegisterTutorNav}
            onLessonContentGenerated={onLessonContentGenerated}
            preview={!interactive}
            previewInteractive={interactive}
          />
        </div>
      </div>
    </aside>
  )
}
