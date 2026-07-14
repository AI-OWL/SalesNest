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
  stepIndex,
  totalSteps,
}: ModuleEditorStepHeaderProps) {
  return (
    <p className="text-[12px] text-[color:var(--t3)]">
      Lesson {stepIndex} of {totalSteps}
      <span className="mx-1.5 text-[color:var(--line2)]">·</span>
      <span className="text-[color:var(--t2)]">{blockLabel(blockType)}</span>
    </p>
  )
}
