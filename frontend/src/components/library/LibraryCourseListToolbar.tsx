'use client'

import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  LIBRARY_AUDIENCE_FILTER_OPTIONS,
  type LibraryAudienceScope,
} from '@/lib/library/libraryAudienceFilters'

type LibraryCourseSearchInputProps = {
  value: string
  onChange: (value: string) => void
  className?: string
  placeholder?: string
}

export function LibraryCourseSearchInput({
  value,
  onChange,
  className,
  placeholder = 'Search courses…',
}: LibraryCourseSearchInputProps) {
  return (
    <div
      className={cn(
        'relative flex h-10 w-full min-w-[12rem] items-center rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] shadow-sm transition-colors focus-within:border-[color:var(--bb)] focus-within:ring-2 focus-within:ring-[color:var(--blue)]/20 sm:max-w-sm',
        className,
      )}
    >
      <Search
        className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t3)]"
        aria-hidden
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-full w-full rounded-xl border-0 bg-transparent py-0 pl-10 pr-3 text-[13px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
        aria-label={placeholder}
      />
    </div>
  )
}

type LibraryCourseListToolbarProps = {
  showResultsCount?: boolean
  totalInView: number
  filteredCount: number
  selectedCount: number
  selectableCount: number
  allInViewSelected: boolean
  onSelectAll: () => void
  onClearSelection: () => void
  audienceScope: LibraryAudienceScope
  onAudienceScopeChange: (scope: LibraryAudienceScope) => void
  audienceCounts: Partial<Record<LibraryAudienceScope, number>>
  showBulkSelect?: boolean
}

export function LibraryCourseListToolbar({
  showResultsCount = true,
  totalInView,
  filteredCount,
  selectedCount,
  selectableCount,
  allInViewSelected,
  onSelectAll,
  onClearSelection,
  audienceScope,
  onAudienceScopeChange,
  audienceCounts,
  showBulkSelect = true,
}: LibraryCourseListToolbarProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-[color:var(--t3)]">
          Audience
        </span>
        <div className="flex flex-wrap gap-1.5">
          {LIBRARY_AUDIENCE_FILTER_OPTIONS.map((opt) => {
            const on = audienceScope === opt.key
            const count = audienceCounts[opt.key]
            return (
              <button
                key={opt.key}
                type="button"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-medium transition-all',
                  on
                    ? 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-1 ring-[color:var(--bb)]'
                    : 'bg-[color:var(--s2)] text-[color:var(--t2)] ring-1 ring-[color:var(--line)] hover:bg-[color:var(--s3)]',
                )}
                onClick={() => onAudienceScopeChange(opt.key)}
              >
                {opt.label}
                {typeof count === 'number' ? (
                  <span className="text-[10px] opacity-70">({count})</span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>

      {showResultsCount && totalInView > 0 ? (
      <div className="flex flex-wrap items-center justify-between gap-3 text-[12px] text-[color:var(--t2)]">
        <span>
          {filteredCount === totalInView
            ? `${filteredCount} course${filteredCount === 1 ? '' : 's'}`
            : `${filteredCount} of ${totalInView} course${totalInView === 1 ? '' : 's'}`}
          {selectedCount > 0 ? ` · ${selectedCount} selected` : ''}
        </span>
        {showBulkSelect && selectableCount > 0 ? (
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="font-semibold text-[color:var(--blue)] hover:underline"
              onClick={allInViewSelected ? onClearSelection : onSelectAll}
            >
              {allInViewSelected ? 'Deselect all' : 'Select deletable'}
            </button>
            {selectedCount > 0 ? (
              <button
                type="button"
                className="font-semibold text-[color:var(--t2)] hover:underline"
                onClick={onClearSelection}
              >
                Clear
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      ) : null}
    </div>
  )
}
