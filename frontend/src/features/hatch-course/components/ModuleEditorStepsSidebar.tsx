'use client'

import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
        'flex h-full min-h-0 w-[200px] shrink-0 flex-col border-r border-[color:var(--line)] bg-[color:var(--s1)]',
        className,
      )}
    >
      <div className="shrink-0 px-4 pb-1 pt-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
          Lessons
        </p>
      </div>

      <nav
        className="sn-v3-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2"
        aria-label="Lesson outline"
      >
        <ul className="space-y-0.5">
          {steps.map((step, index) => {
            const isActive = activeStepId === step.id
            const title = stepDisplayTitle(step.content, step.block_type)

            return (
              <li key={step.id}>
                <div
                  className={cn(
                    'group relative flex items-center rounded-md',
                    isActive && 'bg-[color:var(--s1)]',
                  )}
                >
                  {isActive ? (
                    <span
                      className="absolute inset-y-1.5 left-0 w-[2px] rounded-full bg-[color:var(--blue)]"
                      aria-hidden
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onSelect(step.id)}
                    className="min-w-0 flex-1 px-2.5 py-2 text-left"
                    title={blockLabel(step.block_type)}
                  >
                    <span className="flex items-baseline gap-2">
                      <span
                        className={cn(
                          'w-4 shrink-0 text-[11px] tabular-nums',
                          isActive ? 'font-medium text-[color:var(--blue)]' : 'text-[color:var(--t3)]',
                        )}
                      >
                        {index + 1}
                      </span>
                      <span
                        className={cn(
                          'block truncate text-[13px] leading-snug',
                          isActive ? 'font-medium text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
                        )}
                      >
                        {title}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDeleteRequest(step.id)
                    }}
                    className="mr-1 shrink-0 rounded p-1 text-[color:var(--t3)] opacity-0 transition-opacity hover:text-[color:var(--r)] group-hover:opacity-100 focus:opacity-100"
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

      <div className="shrink-0 border-t border-[color:var(--line)] p-2.5">
        <AddStepMenu onAdd={onAdd} />
      </div>
    </aside>
  )
}

function AddStepMenu({ onAdd }: { onAdd: (blockType: string) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[color:var(--line2)] text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)]"
        >
          <Plus className="size-3.5" />
          Add lesson
          <ChevronDown className="size-3 opacity-40" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="start"
        sideOffset={4}
        collisionPadding={12}
        className="z-[500] max-h-[min(360px,60vh)] w-[240px] overflow-y-auto rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] p-1 shadow-lg sn-v3-scrollbar"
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
