'use client'

import { useMemo } from 'react'
import { adaptBlock } from '@/features/hatch-course-rooms/adapter'
import { BlockPreview } from './BlockPreview'
import type { ContentBlock } from '@/store/hatchCourseStore'
import { cn } from '@/lib/utils'
import { moduleEditorLessonCardWidth } from './adminEditorStyles'

type LiveLessonPreviewProps = {
  block: ContentBlock
  draftContent: Record<string, unknown> | null
  moduleId: string
  className?: string
}

/** Clean live learner preview. */
export function LiveLessonPreview({
  block,
  draftContent,
  moduleId,
  className,
}: LiveLessonPreviewProps) {
  const adapted = useMemo(
    () =>
      adaptBlock({
        id: block.id,
        block_type: block.block_type,
        order_index: block.order_index,
        title: null,
        content: draftContent ?? block.content ?? {},
      }),
    [block.id, block.block_type, block.order_index, block.content, draftContent],
  )

  return (
    <aside
      className={cn(
        'flex h-full min-h-0 min-w-0 flex-1 flex-col bg-[color:var(--s2)]',
        className,
      )}
      aria-label="Learner preview"
    >
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-6">
        <div>
          <p className="text-[13px] font-medium text-[color:var(--t1)]">Preview</p>
          <p className="text-[11px] text-[color:var(--t3)]">Updates as you type</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-[color:var(--s3)] px-2 py-1 text-[11px] font-medium text-[color:var(--t2)]">
          <span className="size-1.5 rounded-full bg-[color:var(--g)]" aria-hidden />
          Live
        </span>
      </div>
      <div
        className={cn(
          'sn-v3-scrollbar h-0 min-h-0 flex-1 overflow-y-auto overflow-x-hidden',
          'overscroll-y-auto px-5 py-5 sm:px-7 sm:py-6',
          'touch-pan-y',
        )}
      >
        <div
          className={cn(
            moduleEditorLessonCardWidth,
            'overflow-hidden rounded-2xl bg-[color:var(--s1)] p-6 sm:p-8',
            'shadow-[0_16px_50px_-32px_rgba(16,24,40,0.28)]',
            '[&_button]:pointer-events-none [&_input]:pointer-events-none [&_textarea]:pointer-events-none',
          )}
        >
          <BlockPreview block={adapted} moduleId={moduleId} preview />
        </div>
      </div>
    </aside>
  )
}
