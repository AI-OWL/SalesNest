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

function pageWindow(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages: Array<number | 'ellipsis'> = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  if (start > 2) pages.push('ellipsis')
  for (let page = start; page <= end; page += 1) pages.push(page)
  if (end < total - 1) pages.push('ellipsis')
  pages.push(total)
  return pages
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
          'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
          className,
        )}
      >
        <p className="text-pretty text-sm text-muted-foreground">
          Showing 0 to 0 of 0 entries
        </p>
        <div className="flex items-center gap-1">
          <Button
            aria-label="Previous page"
            className="h-8 w-8"
            disabled
            size="icon"
            variant="outline"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button aria-label="Go to page 1" className="h-8 w-8" disabled size="icon" variant="default">
            1
          </Button>
          <Button
            aria-label="Next page"
            className="h-8 w-8"
            disabled
            size="icon"
            variant="outline"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    )
  }

  const safeItemsPerPage =
    Number.isFinite(itemsPerPage) && itemsPerPage > 0 ? Math.floor(itemsPerPage) : 1

  const pagesFromItems = Math.max(1, Math.ceil(totalItems / safeItemsPerPage))
  const pagesFromProps = Math.max(1, Math.floor(Number.isFinite(totalPages) ? totalPages : 1))
  const effectiveTotalPages = Math.min(pagesFromProps, pagesFromItems)

  const rawPage = Number.isFinite(currentPage) ? Math.floor(currentPage) : 1
  const clampedPage = Math.min(Math.max(1, rawPage), effectiveTotalPages)

  const startItem = (clampedPage - 1) * safeItemsPerPage + 1
  const endItem = Math.min(clampedPage * safeItemsPerPage, totalItems)
  const pages = pageWindow(clampedPage, effectiveTotalPages)

  return (
    <div
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <p className="text-pretty text-sm text-muted-foreground">
        Showing {startItem} to {endItem} of {totalItems} entries
      </p>
      <div className="flex items-center gap-1">
        <Button
          aria-label="Previous page"
          className="h-8 w-8"
          disabled={clampedPage <= 1}
          onClick={() => onPageChange(clampedPage - 1)}
          size="icon"
          variant="outline"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="sr-only">Previous page</span>
        </Button>
        {pages.map((page, index) =>
          page === 'ellipsis' ? (
            <span
              key={`ellipsis-${index}`}
              className="px-1 text-sm text-muted-foreground"
              aria-hidden
            >
              …
            </span>
          ) : (
            <Button
              aria-label={`Go to page ${page}`}
              aria-current={clampedPage === page ? 'page' : undefined}
              className="h-8 w-8"
              key={page}
              onClick={() => onPageChange(page)}
              size="icon"
              variant={clampedPage === page ? 'default' : 'outline'}
            >
              {page}
            </Button>
          ),
        )}
        <Button
          aria-label="Next page"
          className="h-8 w-8"
          disabled={clampedPage >= effectiveTotalPages}
          onClick={() => onPageChange(clampedPage + 1)}
          size="icon"
          variant="outline"
        >
          <ChevronRight className="h-4 w-4" />
          <span className="sr-only">Next page</span>
        </Button>
      </div>
    </div>
  )
}
