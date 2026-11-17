'use client'

import { blockLabel } from './moduleStepLabels'

type ModuleEditorStepHeaderProps = {
  blockType: string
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
    <p className="min-w-0 text-sn-sm text-[color:var(--t2)]">
      <span className="tabular-nums text-[color:var(--t1)]">
        {stepIndex}
        <span className="text-[color:var(--t3)]"> / {totalSteps}</span>
      </span>
      <span className="text-[color:var(--t3)]"> · </span>
      <span className="text-[color:var(--t2)]">{blockLabel(blockType)}</span>
    </p>
  )
}
