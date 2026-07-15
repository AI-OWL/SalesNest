'use client'

import { blockLabel } from './moduleStepLabels'

type ModuleEditorStepHeaderProps = {
  blockType: string
  title: string
  stepIndex: number
  totalSteps: number
  onDeleteRequest?: () => void
  onPrevLesson?: () => void
  onNextLesson?: () => void
}

export function ModuleEditorStepHeader({
  blockType,
  title,
  stepIndex,
  totalSteps,
}: ModuleEditorStepHeaderProps) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">
        {title.trim() || blockLabel(blockType)}
      </p>
      <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">
        Lesson {stepIndex} of {totalSteps}
        <span className="mx-1.5 text-[color:var(--line2)]">·</span>
        <span className="text-[color:var(--t2)]">{blockLabel(blockType)}</span>
      </p>
    </div>
  )
}
