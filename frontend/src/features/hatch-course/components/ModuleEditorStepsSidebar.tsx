'use client'

import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { editorGhostBtnClass, editorOutlineBtnClass } from './adminEditorStyles'
import { blockLabel } from './moduleStepLabels'
import { MODULE_EDITOR_ADD_STEP_TYPES, stepDisplayTitle } from './moduleEditorStepTypes'

type StepRow = {
  id: string
  block_type: string
  content: unknown
}

type ModuleEditorStepsSidebarProps = {
  steps: StepRow[]
  activeStepId: string | null
  onSelect: (stepId: string) => void
  onAdd: (blockType: string) => void
  onDeleteRequest: (stepId: string) => void
  className?: string
}

export function ModuleEditorStepsSidebar({
  steps,
  activeStepId,
  onSelect,
  onAdd,
  onDeleteRequest,
  className,
}: ModuleEditorStepsSidebarProps) {
  return (
    <aside
      className={cn(
        'flex w-[240px] shrink-0 flex-col border-r border-[color:var(--line)] bg-[color:var(--bg)]',
        className,
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[color:var(--line)] px-4 py-3">
        <span className="text-[13px] font-medium text-[color:var(--t1)]">Lessons</span>
        <span className="text-[12px] tabular-nums text-[color:var(--t2)]">{steps.length}</span>
      </div>

      <nav
        className="flex-1 overflow-y-auto px-3 pb-2 pt-3 sn-scrollbar-none"
        aria-label="Module lessons"
      >
        <ul className="space-y-1.5">
          {steps.map((step, index) => {
            const isActive = activeStepId === step.id
            const title = stepDisplayTitle(step.content, step.block_type)
            const typeLabel = blockLabel(step.block_type)

            return (
              <li key={step.id}>
                <div
                  className={cn(
                    'group flex items-start gap-2 rounded-md px-2 py-2.5',
                    isActive && 'bg-[color:var(--s2)]',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(step.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="flex items-baseline gap-2">
                      <span
                        className={cn(
                          'text-[11px] font-medium tabular-nums',
                          isActive ? 'text-[color:var(--blue)]' : 'text-[color:var(--t2)]',
                        )}
                      >
                        {index + 1}
                      </span>
                      <span
                        className={cn(
                          'block truncate text-[13px] leading-snug',
                          isActive
                            ? 'font-semibold text-[color:var(--t1)]'
                            : 'font-medium text-[color:var(--t1)]/90',
                        )}
                      >
                        {title}
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate pl-5 text-[11px] text-[color:var(--t2)]">
                      {typeLabel}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDeleteRequest(step.id)
                    }}
                    className={cn(
                      'shrink-0 rounded p-1 text-[color:var(--t2)] opacity-0 transition-opacity hover:text-[color:var(--rt)] group-hover:opacity-100',
                      isActive && 'opacity-100',
                    )}
                    aria-label="Delete lesson"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="shrink-0 border-t border-[color:var(--line)] p-3">
        <AddStepMenu onAdd={onAdd} />
      </div>
    </aside>
  )
}

function AddStepMenu({ onAdd }: { onAdd: (blockType: string) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={cn(editorOutlineBtnClass, 'h-8 w-full text-[12px]')}>
          <Plus className="size-3.5" />
          Add lesson
          <ChevronDown className="size-3 opacity-50" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="start"
        sideOffset={4}
        collisionPadding={12}
        className="z-[500] max-h-[min(360px,60vh)] w-[min(320px,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-1 shadow-lg sn-scrollbar-none"
      >
        {MODULE_EDITOR_ADD_STEP_TYPES.map(({ type, label }) => (
          <DropdownMenuItem
            key={type}
            className="cursor-pointer rounded-md px-2.5 py-2 text-[13px] focus:bg-[color:var(--s3)]"
            onSelect={() => onAdd(type)}
          >
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export { AddStepMenu }
