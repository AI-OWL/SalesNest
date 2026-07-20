'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  BookOpen,
  ClipboardCheck,
  Flag,
  Headphones,
  MessageSquareText,
  Phone,
  Plus,
  Search,
  Target,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { MODULE_EDITOR_ADD_STEP_GROUPS, type AddStepGroup } from './moduleEditorStepTypes'

type AddLessonPopoverProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (blockType: string) => void
  disabled?: boolean
  triggerClassName?: string
}

function groupLabel(label: string): string {
  if (label === 'Lesson types') return 'Core lesson'
  if (label === 'Activities') return 'Practice & activities'
  return label
}

function ItemIcon({ group, blockType }: { group: string; blockType: string }) {
  const type = blockType.toLowerCase()

  if (group === 'Quiz' || group === 'Checkpoints' || type.includes('quiz') || type.includes('assessment')) {
    return <ClipboardCheck className="size-4" aria-hidden />
  }
  if (group === 'Completion' || type === 'complete') {
    return <Flag className="size-4" aria-hidden />
  }
  if (group === 'Simulations' || type.startsWith('arena_') || type.startsWith('situation_')) {
    if (type.includes('call')) return <Phone className="size-4" aria-hidden />
    if (type.includes('mentor')) return <MessageSquareText className="size-4" aria-hidden />
    return <Headphones className="size-4" aria-hidden />
  }
  if (group === 'Activities' || type.startsWith('activity_')) {
    return <Target className="size-4" aria-hidden />
  }
  return <BookOpen className="size-4" aria-hidden />
}

export function AddLessonPopover({
  open,
  onOpenChange,
  onAdd,
  disabled = false,
  triggerClassName,
}: AddLessonPopoverProps) {
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  const groups = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return MODULE_EDITOR_ADD_STEP_GROUPS
    return MODULE_EDITOR_ADD_STEP_GROUPS.map(
      (group): AddStepGroup => ({
        ...group,
        items: group.items.filter((item) => item.label.toLowerCase().includes(normalized)),
      }),
    ).filter((group) => group.items.length > 0)
  }, [query])

  if (!open) {
    return (
      <Button
        type="button"
        disabled={disabled}
        onClick={() => onOpenChange(true)}
        className={cn(
          'h-9 gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 text-[13px] font-semibold text-[color:var(--color-primary-text)] outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
          triggerClassName,
        )}
      >
        <Plus className="size-3.5" aria-hidden />
        Add lesson
      </Button>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 pb-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t2)]" aria-hidden />
          <span className="sr-only">Search lesson types</span>
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search lesson types"
            className="h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] pl-9 pr-3 text-[13px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t2)] focus:border-[color:var(--bb)] focus:ring-2 focus:ring-[color:var(--bb)]"
          />
        </label>
      </div>
      <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-y-auto">
        {groups.map((group) => (
          <section key={group.label} className="py-1" aria-labelledby={`add-group-${group.label}`}>
            <h3
              id={`add-group-${group.label}`}
              className="px-2 py-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]"
            >
              {groupLabel(group.label)}
            </h3>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => {
                    onAdd(item.type)
                    onOpenChange(false)
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left text-[13px] text-[color:var(--t1)] outline-none transition-colors hover:bg-[color:var(--s4)] focus-visible:bg-[color:var(--s4)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)]"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s2)] text-[color:var(--blue)]">
                    <ItemIcon group={group.label} blockType={item.type} />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
        {groups.length === 0 ? (
          <p className="px-3 py-8 text-center text-[13px] text-[color:var(--t2)]">
            No lesson types match “{query}”.
          </p>
        ) : null}
      </div>
    </div>
  )
}
