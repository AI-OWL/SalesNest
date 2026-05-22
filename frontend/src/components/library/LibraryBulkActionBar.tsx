'use client'

import { Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'

type LibraryBulkActionBarProps = {
  selectedCount: number
  deletableCount: number
  publishedSkippedCount: number
  onClear: () => void
  onDelete: () => void
}

export function LibraryBulkActionBar({
  selectedCount,
  deletableCount,
  publishedSkippedCount,
  onClear,
  onDelete,
}: LibraryBulkActionBarProps) {
  if (selectedCount <= 0) return null

  return (
    <div className="fixed bottom-6 left-1/2 z-40 flex w-[min(100%,42rem)] -translate-x-1/2 items-center justify-between gap-4 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-5 py-3 shadow-lg">
      <div className="min-w-0 text-[13px] text-[color:var(--t1)]">
        <span className="font-semibold">{selectedCount}</span> selected
        {deletableCount > 0 ? (
          <span className="text-[color:var(--t2)]"> · {deletableCount} can be deleted</span>
        ) : null}
        {publishedSkippedCount > 0 ? (
          <span className="text-[color:var(--t3)]">
            {' '}
            · {publishedSkippedCount} published (skipped)
          </span>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={onClear}>
          <X className="mr-1 size-3.5" aria-hidden />
          Clear
        </Button>
        <Button
          type="button"
          size="sm"
          className="rounded-lg bg-red-600 text-white hover:bg-red-700"
          disabled={deletableCount <= 0}
          onClick={onDelete}
        >
          <Trash2 className="mr-1 size-3.5" aria-hidden />
          Delete
        </Button>
      </div>
    </div>
  )
}
