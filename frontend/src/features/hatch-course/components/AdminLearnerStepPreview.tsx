'use client'

import { useMemo } from 'react'
import { adaptBlock } from '@/features/hatch-course-rooms/adapter'
import { ScreenContent } from '@/features/hatch-course-rooms/screenFlow/screens/ScreenContent'
import type { Screen } from '@/features/hatch-course-rooms/screenFlow/screenFlowTypes'
import type { ContentBlock } from '@/store/hatchCourseStore'

const LEARNER_PREVIEW_ONLY_BLOCK_TYPES = new Set([
  'module_assessment',
  'module_assessment_report',
  'complete',
])

export function isLearnerPreviewOnlyBlock(blockType: string): boolean {
  return LEARNER_PREVIEW_ONLY_BLOCK_TYPES.has(blockType)
}

type AdminLearnerStepPreviewProps = {
  block: ContentBlock
  moduleId: string
}

/**
 * Read-only learner-facing preview for curriculum-fixed step types (certification, debrief, complete).
 * Reuses ScreenContent — same components as the learner flow, with preview mode enabled.
 */
export function AdminLearnerStepPreview({ block, moduleId }: AdminLearnerStepPreviewProps) {
  const isMentorDebrief = block.block_type === 'module_assessment_report'
  const screen = useMemo(
    () =>
      adaptBlock({
        id: block.id,
        block_type: block.block_type,
        order_index: block.order_index,
        title: null,
        content: block.content ?? {},
      }) as Screen,
    [block],
  )

  return (
    <div
      className={
        isMentorDebrief
          ? 'overflow-hidden'
          : 'overflow-hidden rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)]'
      }
    >
      <div className="relative max-h-[min(72vh,680px)] min-h-[420px] overflow-y-auto sn-scrollbar-none">
        <div className="flex min-h-[420px] flex-col [&_button]:pointer-events-none [&_input]:pointer-events-none [&_textarea]:pointer-events-none">
          <ScreenContent
            screen={screen}
            preview
            moduleId={moduleId}
            onStepComplete={() => {}}
            onContinue={() => {}}
          />
        </div>
      </div>
    </div>
  )
}
