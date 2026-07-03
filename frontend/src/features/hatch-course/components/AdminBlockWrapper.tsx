'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { blockKind, blockLabel, stepSummary } from './moduleStepLabels'

interface AdminBlockWrapperProps {
  stepIndex: number
  blockType: string
  content: unknown
  isActive: boolean
  onSelect: () => void
  onDelete: () => void
}

export function AdminBlockWrapper({
  stepIndex,
  blockType,
  content,
  isActive,
  onSelect,
  onDelete,
}: AdminBlockWrapperProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const summary = stepSummary(content, blockType)
  const label = blockLabel(blockType)
  const kind = blockKind(blockType)

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (confirmDelete) {
      onDelete()
      setConfirmDelete(false)
    } else {
      setConfirmDelete(true)
    }
  }

  return (
    <div
      className={cn(
        'group relative flex w-full items-start gap-3 rounded-md py-2 pl-3 pr-2 text-left transition-colors',
        isActive
          ? 'bg-[color:var(--s2)] before:absolute before:inset-y-1 before:left-0 before:w-0.5 before:rounded-full before:bg-[color:var(--blue)]'
          : 'hover:bg-[color:var(--s2)]/60',
      )}
    >
      <button type="button" onClick={onSelect} className="flex min-w-0 flex-1 items-start gap-3 text-left">
        <span
          className={cn(
            'mt-0.5 flex size-6 shrink-0 items-center justify-center text-[12px] font-medium tabular-nums',
            isActive ? 'text-[color:var(--blue)]' : 'text-[color:var(--t3)]',
          )}
        >
          {stepIndex}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-medium text-[color:var(--t1)]">{label}</span>
          <span className="mt-0.5 block truncate text-[12px] text-[color:var(--t3)]">
            {summary && summary !== label ? summary : kind}
          </span>
        </span>
      </button>

      <button
        type="button"
        onClick={handleDelete}
        className={cn(
          'mt-0.5 shrink-0 rounded-md p-1 opacity-0 transition-opacity group-hover:opacity-100',
          confirmDelete ? 'text-[color:var(--r)] opacity-100' : 'text-[color:var(--t3)] hover:text-[color:var(--r)]',
        )}
        aria-label={confirmDelete ? 'Confirm delete step' : 'Delete step'}
      >
        <Trash2 className="size-3.5" aria-hidden />
      </button>
    </div>
  )
}
