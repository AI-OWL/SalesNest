'use client'

import { useMemo } from 'react'
import { adaptBlock } from '@/features/hatch-course-rooms/adapter'
import { BlockPreview } from './BlockPreview'
import type { ContentBlock } from '@/store/hatchCourseStore'
import { cn } from '@/lib/utils'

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
      <div className="flex h-11 shrink-0 items-center border-b border-[color:var(--line)] px-5">
        <p className="text-[13px] font-medium text-[color:var(--t2)]">Preview</p>
      </div>
      {/* h-0 + flex-1 is the reliable flex scroll pattern */}
      <div
        className={cn(
          'sn-v3-scrollbar h-0 min-h-0 flex-1 overflow-y-auto overflow-x-hidden',
          'overscroll-y-auto px-5 py-5 sm:px-7 sm:py-6',
          'touch-pan-y',
        )}
      >
        <div className="mx-auto w-full max-w-[480px] pb-20 [&_button]:pointer-events-none [&_input]:pointer-events-none [&_textarea]:pointer-events-none">
          <BlockPreview block={adapted} moduleId={moduleId} preview />
        </div>
      </div>
    </aside>
  )
}
