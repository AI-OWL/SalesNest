'use client'

import { useEffect, useRef, useState } from 'react'
import { Search, ArrowDownUp, Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export type LibrarySort = 'recent' | 'name' | 'status'

type FilterRowProps = {
  search: string
  onSearchChange: (v: string) => void
  activeFilter: string
  onFilterChange: (k: string) => void
  sortOrder: LibrarySort
  onSortChange: (s: LibrarySort) => void
}

const PILLS: { key: string; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'new_hire', label: 'New hire' },
  { key: 'enterprise', label: 'Enterprise' },
  { key: 'objections', label: 'Objections' },
  { key: 'custom', label: 'Custom' },
]

export function FilterRow({
  search,
  onSearchChange,
  activeFilter,
  onFilterChange,
  sortOrder,
  onSortChange,
}: FilterRowProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  return (
    <div className="border-b border-[color:var(--line)] px-7 py-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-center">
        <div
          className={cn(
            'flex h-11 w-full max-w-md shrink-0 items-center gap-2.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3.5 transition-colors',
            'focus-within:border-[color:var(--bb)] focus-within:ring-1 focus-within:ring-[color:var(--bb)]',
          )}
        >
          <Search className="size-4 shrink-0 text-[color:var(--t1)]/[0.45]" aria-hidden />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search courses…"
            className="min-w-0 flex-1 border-0 bg-transparent text-[14px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t1)]/[0.38]"
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          {PILLS.map((p) => {
            const on = activeFilter === p.key
            return (
              <button
                key={p.key}
                type="button"
                role="radio"
                aria-checked={on}
                className={cn(
                  'rounded-lg border px-3 py-2 text-[13px] font-medium transition-colors duration-150',
                  on
                    ? 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]'
                    : 'border-[color:var(--line)] bg-[color:var(--s3)] text-[color:var(--t1)]/[0.72] hover:border-[color:var(--line2)] hover:text-[color:var(--t1)]',
                )}
                onClick={() => onFilterChange(p.key)}
              >
                {p.label}
              </button>
            )
          })}
        </div>

        <div className="relative shrink-0 lg:ml-auto" ref={rootRef}>
          <button
            type="button"
            className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3.5 text-[13px] font-semibold text-[color:var(--t1)]/[0.85] transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]"
            onClick={() => setOpen((v) => !v)}
          >
            <ArrowDownUp className="size-3.5 shrink-0 text-[color:var(--t1)]/[0.45]" aria-hidden />
            Sort
          </button>
          {open ? (
            <div className="absolute right-0 top-[calc(100%+6px)] z-50 min-w-[200px] rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-1.5 shadow-lg">
              {(
                [
                  ['recent', 'Recently edited'],
                  ['name', 'Name A, Z'],
                  ['status', 'By status'],
                ] as const
              ).map(([k, label]) => {
                const sel = sortOrder === k
                return (
                  <button
                    key={k}
                    type="button"
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-2.5 text-left text-[14px] transition-colors',
                      sel ? 'bg-[color:var(--bt)] font-medium text-[color:var(--blue)]' : 'text-[color:var(--t1)] hover:bg-[color:var(--s2)]',
                    )}
                    onClick={() => {
                      onSortChange(k)
                      setOpen(false)
                    }}
                  >
                    {label}
                    {sel ? <Check className="size-3.5 shrink-0" aria-hidden /> : <span className="size-3.5" />}
                  </button>
                )
              })}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
