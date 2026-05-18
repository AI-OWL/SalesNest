'use client'

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { cn } from '@/lib/utils'

type LibraryModulePaginationProps = {
  page: number
  totalPages: number
  totalItems: number
  pageSize: number
  onPageChange: (page: number) => void
}

/** Page indices with gaps as ellipsis when total is large. */
function visiblePageStrip(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 1) return [1]
  if (total <= 9) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }
  const set = new Set<number>([1, total])
  for (let p = current - 2; p <= current + 2; p++) {
    if (p >= 1 && p <= total) set.add(p)
  }
  const sorted = [...set].sort((a, b) => a - b)
  const out: (number | 'ellipsis')[] = []
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i]
    const prev = sorted[i - 1]
    if (i > 0 && p - prev > 1) out.push('ellipsis')
    out.push(p)
  }
  return out
}

function iconButtonClass(disabled: boolean) {
  return cn(
    'inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-[color:var(--t1)]/[0.55] transition-colors',
    disabled
      ? 'cursor-not-allowed opacity-[0.35]'
      : 'hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] active:scale-[0.98]',
  )
}

export function LibraryModulePagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}: LibraryModulePaginationProps) {
  if (totalItems < 1) return null

  const safeTotal = Math.max(1, totalPages)
  const current = Math.min(Math.max(1, page), safeTotal)
  const start = (current - 1) * pageSize + 1
  const end = Math.min(current * pageSize, totalItems)
  const multiPage = totalItems > pageSize
  const strip = multiPage ? visiblePageStrip(current, safeTotal) : []

  return (
    <div
      className="mt-6 flex flex-col gap-4 border-t border-[color:var(--line)] pt-6 lg:flex-row lg:items-center lg:justify-between"
      role="navigation"
      aria-label="Course list pagination"
    >
      <div className="min-w-0 space-y-0.5">
        <p className="text-[13px] leading-snug text-[color:var(--t1)]/[0.62]">
          Showing{' '}
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">
            {start}–{end}
          </span>{' '}
          of{' '}
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">{totalItems}</span>
          <span className="text-[color:var(--t1)]/[0.45]"> courses</span>
        </p>
        {!multiPage ? (
          <p className="max-w-xl text-[12px] leading-snug text-[color:var(--t1)]/[0.48]">
            Lists longer than {pageSize} courses split into pages ({pageSize} per page). Controls below appear when needed.
          </p>
        ) : (
          <p className="sr-only">
            Page {current} of {safeTotal}. Use first, previous, page numbers, next, or last to move between pages.
          </p>
        )}
      </div>

      {multiPage ? (
        <div
          className="flex flex-wrap items-center justify-center gap-1 sm:justify-end"
          role="group"
          aria-label="Page controls"
        >
          <button
            type="button"
            aria-label="First page"
            disabled={current <= 1}
            onClick={() => onPageChange(1)}
            className={iconButtonClass(current <= 1)}
          >
            <ChevronsLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Previous page"
            disabled={current <= 1}
            onClick={() => onPageChange(current - 1)}
            className={iconButtonClass(current <= 1)}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>

          <div className="mx-0.5 flex flex-wrap items-center justify-center gap-0.5 px-1">
            {strip.map((item, i) =>
              item === 'ellipsis' ? (
                <span
                  key={`e-${i}`}
                  className="inline-flex min-w-8 select-none items-center justify-center text-[13px] font-medium text-[color:var(--t1)]/[0.42]"
                  aria-hidden
                >
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  aria-label={`Page ${item}`}
                  aria-current={item === current ? 'page' : undefined}
                  onClick={() => onPageChange(item)}
                  className={cn(
                    'inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg px-2 text-[13px] font-semibold tabular-nums transition-colors',
                    item === current
                      ? 'bg-[color:var(--s3)] text-[color:var(--t1)] ring-1 ring-[color:var(--blue)]'
                      : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {item}
                </button>
              ),
            )}
          </div>

          <button
            type="button"
            aria-label="Next page"
            disabled={current >= safeTotal}
            onClick={() => onPageChange(current + 1)}
            className={iconButtonClass(current >= safeTotal)}
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Last page"
            disabled={current >= safeTotal}
            onClick={() => onPageChange(safeTotal)}
            className={iconButtonClass(current >= safeTotal)}
          >
            <ChevronsRight className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
    </div>
  )
}
