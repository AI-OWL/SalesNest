'use client'

import { Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { editorSecondaryBtnClass } from './adminEditorStyles'

type ModuleEditorStepActionsProps = {
  onDeleteRequest?: () => void
  className?: string
}

export function ModuleEditorStepActions({
  onDeleteRequest,
  className,
}: ModuleEditorStepActionsProps) {
  if (!onDeleteRequest) return null

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      <button
        type="button"
        className={cn(
          editorSecondaryBtnClass,
          'hover:border-[color:var(--line2)] hover:bg-[color:var(--rt)]/10 hover:text-[color:var(--rt)]',
        )}
        onClick={onDeleteRequest}
      >
        <Trash2 className="size-3.5 opacity-70" aria-hidden />
        Delete
      </button>
    </div>
  )
}
