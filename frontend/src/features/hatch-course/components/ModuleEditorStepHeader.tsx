'use client'

import { blockLabel } from './moduleStepLabels'
import { ModuleEditorStepActions } from './ModuleEditorStepActions'
import { moduleEditorStepTypeLabel } from './adminEditorStyles'

type ModuleEditorStepHeaderProps = {
  blockType: string
  title: string
  stepIndex: number
  totalSteps: number
  onDeleteRequest?: () => void
}

export function ModuleEditorStepHeader({
  blockType,
  stepIndex,
  totalSteps,
  onDeleteRequest,
}: ModuleEditorStepHeaderProps) {
  return (
    <header className="mb-5 flex items-center justify-between gap-3 border-b border-[color:var(--line2)] pb-4">
      <p className={moduleEditorStepTypeLabel}>
        Lesson {stepIndex} of {totalSteps} · {blockLabel(blockType)}
      </p>
      <ModuleEditorStepActions onDeleteRequest={onDeleteRequest} />
    </header>
  )
}
