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
  title,
  stepIndex,
  totalSteps,
  onDeleteRequest,
}: ModuleEditorStepHeaderProps) {
  return (
    <header className="mb-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className={moduleEditorStepTypeLabel}>
            Lesson {stepIndex} of {totalSteps} · {blockLabel(blockType)}
          </p>
          <h2 className="mt-1 text-[18px] font-semibold leading-snug text-[color:var(--t1)]">
            {title}
          </h2>
        </div>
        <ModuleEditorStepActions
          className="shrink-0"
          onDeleteRequest={onDeleteRequest}
        />
      </div>
    </header>
  )
}
