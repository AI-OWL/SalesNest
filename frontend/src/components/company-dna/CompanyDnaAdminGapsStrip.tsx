'use client'

import { useMemo } from 'react'
import { Plus } from 'lucide-react'
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'
import { cn } from '@/lib/utils'

export type CompanyDnaAdminGapsStripProps = {
  gaps: string[]
  onAddUrl: () => void
  onAddFile: () => void
}

/** Compact suggestions — one action per row, readable titles (no slug underscores). */
export function CompanyDnaAdminGapsStrip({ gaps, onAddUrl, onAddFile }: CompanyDnaAdminGapsStripProps) {
  const lines = useMemo(
    () =>
      gaps
        .map((g) => formatLibraryCourseTitle(g.trim()))
        .filter(Boolean)
        .slice(0, 4),
    [gaps],
  )
  if (lines.length === 0) return null

  return (
    <div
      className="mb-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.06)] sm:px-5"
      aria-label="Suggested adds"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Suggested adds</p>
          <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">Optional evidence for sharper training</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onAddFile}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 text-sn-xs font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s4)]"
          >
            <Plus className="size-3.5" aria-hidden />
            Upload
          </button>
          <button
            type="button"
            onClick={onAddUrl}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[color:var(--blue)] px-3 text-sn-xs font-semibold text-white hover:opacity-90"
          >
            <Plus className="size-3.5" aria-hidden />
            Add link
          </button>
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {lines.map((g) => (
          <li
            key={g}
            className={cn(
              'inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1 text-sn-xs font-medium text-[color:var(--t1)]',
            )}
          >
            {g}
          </li>
        ))}
      </ul>
    </div>
  )
}
