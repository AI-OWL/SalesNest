'use client'

import { useMemo } from 'react'
import { adaptBlock } from '@/features/hatch-course-rooms/adapter'
import { BlockPreview } from './BlockPreview'
import type { ContentBlock } from '@/store/hatchCourseStore'
import { cn } from '@/lib/utils'
import {
  moduleEditorPreviewCardWidth,
} from './adminEditorStyles'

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
        'flex h-full min-h-0 min-w-0 flex-1 flex-col bg-[color:var(--bg)]',
        className,
      )}
      aria-label="Learner preview"
    >
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-6">
        <div>
          <p className="text-[13px] font-medium text-[color:var(--t1)]">Preview</p>
          <p className="text-[11px] text-[color:var(--t3)]">Updates as you type</p>
        </div>
      </div>
      <div
        className={cn(
          'sn-v3-scrollbar h-0 min-h-0 flex-1 overflow-y-auto overflow-x-hidden',
          'overscroll-y-auto px-3 py-5 sm:px-4 sm:py-6',
          'touch-pan-y',
        )}
      >
        <div
          className={cn(
            moduleEditorPreviewCardWidth,
            'overflow-hidden rounded-2xl bg-[color:var(--s2)] p-5 sm:p-6',
            'border border-[color:var(--line)] shadow-[var(--shadow-card)] transition-[max-width] duration-200',
            '[&_button]:pointer-events-none [&_input]:pointer-events-none [&_textarea]:pointer-events-none',
          )}
        >
          <BlockPreview block={adapted} moduleId={moduleId} preview />
        </div>
      </div>
    </aside>
  )
}
