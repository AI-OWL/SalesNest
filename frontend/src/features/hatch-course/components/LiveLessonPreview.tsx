'use client'

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { RotateCcw } from 'lucide-react'
import { adaptBlock } from '@/features/hatch-course-rooms/adapter'
import { supportsInteractiveAdminPreview } from '@/features/hatch-course-rooms/screenFlow/supportsInteractiveAdminPreview'
import { BlockPreview } from './BlockPreview'
import type { ContentBlock } from '@/store/hatchCourseStore'
import { cn } from '@/lib/utils'
import { editorGhostBtnClass, moduleEditorPreviewCardWidth } from './adminEditorStyles'

type LiveLessonPreviewProps = {
  block: ContentBlock
  draftContent: Record<string, unknown> | null
  moduleId: string
  className?: string
  style?: CSSProperties
}

/** Clean live learner preview — interactive for multi-step activities. */
export function LiveLessonPreview({
  block,
  draftContent,
  moduleId,
  className,
  style,
}: LiveLessonPreviewProps) {
  const [remountKey, setRemountKey] = useState(0)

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

  const interactive = supportsInteractiveAdminPreview(adapted.type)

  // New lesson / content identity → fresh preview instance
  useEffect(() => {
    setRemountKey(0)
  }, [block.id, adapted.type])

  return (
    <aside
      className={cn(
        'flex h-full min-h-0 min-w-0 flex-col bg-[color:var(--bg)]',
        className,
      )}
      style={style}
      aria-label="Learner preview"
    >
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-6">
        <div>
          <p className="text-[13px] font-medium text-[color:var(--t1)]">Preview</p>
          <p className="text-[11px] text-[color:var(--t3)]">
            {interactive ? 'Click through like a learner · updates as you type' : 'Updates as you type'}
          </p>
        </div>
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
            !interactive &&
              '[&_button]:pointer-events-none [&_input]:pointer-events-none [&_textarea]:pointer-events-none',
          )}
        >
          <BlockPreview
            key={`${block.id}-${adapted.type}-${remountKey}`}
            block={adapted}
            moduleId={moduleId}
            preview={!interactive}
            previewInteractive={interactive}
          />
        </div>
      </div>
    </aside>
  )
}
