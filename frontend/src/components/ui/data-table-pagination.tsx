'use client'

import { Button } from '@/components/ui/button'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface DataTablePaginationProps {
  currentPage: number
  totalPages: number
  totalItems: number
  itemsPerPage: number
  onPageChange: (page: number) => void
  className?: string
  /** When true, render disabled controls for 0 items instead of hiding. */
  showWhenEmpty?: boolean
}

export function DataTablePagination({
  currentPage,
  totalPages,
  totalItems,
  itemsPerPage,
  onPageChange,
  className,
  showWhenEmpty = false,
}: DataTablePaginationProps) {
  if (totalItems === 0) {
    if (!showWhenEmpty) return null
    return (
      <div
        className={cn(
          'not-italic flex flex-col gap-3 border-t border-[color:color-mix(in_oklab,var(--line2)_24%,transparent)] bg-[color:var(--s2)]/45 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between rounded-b-[inherit]',
          className
        )}
      >
        <p className="text-sm text-muted-foreground">
          Showing{' '}
          <span className="font-medium text-foreground tabular-nums">0</span> of{' '}
          <span className="font-medium text-foreground tabular-nums">0</span>
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled className="h-9 rounded-lg px-3">
            <ChevronLeft className="mr-1 h-4 w-4" />
            Previous
          </Button>
          <span className="min-w-[7.5rem] text-center text-sm text-muted-foreground tabular-nums">
            Page 1 of 1
          </span>
          <Button variant="outline" size="sm" disabled className="h-9 rounded-lg px-3">
            Next
            <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </div>
    )
  }

  const safeItemsPerPage =
    Number.isFinite(itemsPerPage) && itemsPerPage > 0
      ? Math.floor(itemsPerPage)
      : 1

  const pagesFromItems = Math.max(1, Math.ceil(totalItems / safeItemsPerPage))
  const pagesFromProps = Math.max(
    1,
    Math.floor(Number.isFinite(totalPages) ? totalPages : 1)
  )
  // Respect caller `totalPages` but cap by item-derived count so we never show e.g. "11 to 10"
  // when `currentPage` or `totalPages` is briefly stale after async updates.
  const effectiveTotalPages = Math.min(pagesFromProps, pagesFromItems)

  const rawPage = Number.isFinite(currentPage) ? Math.floor(currentPage) : 1
  const clampedPage = Math.min(Math.max(1, rawPage), effectiveTotalPages)

  const startItem = (clampedPage - 1) * safeItemsPerPage + 1
  const endItem = Math.min(clampedPage * safeItemsPerPage, totalItems)

  // All records fit on one page , hide Previous/Next/page-count chrome entirely.
  const fitsOnePage = effectiveTotalPages <= 1
  if (fitsOnePage) {
    return null
  }

  const rangeLabel =
    startItem === endItem
      ? String(startItem)
      : `${startItem}, ${endItem}`

  return (
    <div
      className={cn(
        'not-italic flex flex-col gap-3 border-t border-[color:color-mix(in_oklab,var(--line2)_24%,transparent)] bg-[color:var(--s2)]/45 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between rounded-b-[inherit]',
        className
      )}
    >
      <p className="text-sm text-muted-foreground">
        Showing{' '}
        <span className="font-medium text-foreground tabular-nums">{rangeLabel}</span> of{' '}
        <span className="font-medium text-foreground tabular-nums">{totalItems}</span>
      </p>

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(clampedPage - 1)}
          disabled={clampedPage <= 1}
          className="h-9 rounded-lg px-3"
        >
          <ChevronLeft className="mr-1 h-4 w-4" />
          Previous
        </Button>
        <span className="min-w-[7.5rem] text-center text-sm text-muted-foreground tabular-nums">
          Page {clampedPage} of {effectiveTotalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(clampedPage + 1)}
          disabled={clampedPage >= effectiveTotalPages}
          className="h-9 rounded-lg px-3"
        >
          Next
          <ChevronRight className="ml-1 h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
