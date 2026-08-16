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
  /** Single-column layout (video screens): no split chrome, wider player. */
  fullBleed?: boolean
  onVideoGenerated?: () => void | Promise<void>
}

/** Clean live learner preview — interactive for multi-step activities. */
export function LiveLessonPreview({
  block,
  draftContent,
  moduleId,
  className,
  style,
  fullBleed = false,
  onVideoGenerated,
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
      {!fullBleed ? (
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
      ) : null}
      <div
        className={cn(
          'min-h-0 flex-1 overflow-x-hidden',
          fullBleed
            ? 'flex flex-col overflow-hidden px-5 pb-5 pt-1 sm:px-8 sm:pb-6'
            : 'sn-v3-scrollbar h-0 overflow-y-auto overscroll-y-auto px-3 py-5 touch-pan-y sm:px-4 sm:py-6',
        )}
      >
        <div
          className={cn(
            fullBleed
              ? 'mx-auto flex min-h-0 w-full max-w-[920px] flex-1 flex-col overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[#111113]'
              : cn(
                  moduleEditorPreviewCardWidth,
                  'rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5 shadow-[var(--shadow-card)] sm:p-6',
                ),
            !interactive &&
              !fullBleed &&
              '[&_button]:pointer-events-none [&_input]:pointer-events-none [&_textarea]:pointer-events-none',
          )}
        >
          <BlockPreview
            key={`${block.id}-${adapted.type}-${remountKey}`}
            block={adapted}
            moduleId={moduleId}
            preview={!interactive}
            previewInteractive={interactive}
            onVideoGenerated={onVideoGenerated}
          />
        </div>
      </div>
    </aside>
  )
}
