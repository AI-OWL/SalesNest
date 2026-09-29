'use client'

import { useEffect, useMemo, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DataTablePagination } from '@/components/ui/data-table-pagination'
import { DataTableToolbar } from '@/components/ui/data-table-toolbar'
import {
  AnimatedTableRow,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table'
import { TABLE_BODY_TEXT_CLASS } from '@/components/hatch/hatchUiTokens'

export const TEAM_TABLE_ROW_HEIGHT_PX = 56
export const TEAM_TABLE_ROW_HEIGHT_COMPACT_PX = 48

export const TEAM_TABLE_PAGINATION_CLASS = ''

export function teamTableBodyHeightPx(pageSize: number, compact = false) {
  return pageSize * (compact ? TEAM_TABLE_ROW_HEIGHT_COMPACT_PX : TEAM_TABLE_ROW_HEIGHT_PX)
}

type TeamTablePanelProps = {
  title: string
  description?: string
  icon: LucideIcon
  count: number
  pageSize: number
  currentPage: number
  totalPages: number
  totalItems: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
  searchValue?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string
  minWidth?: string
  thead: ReactNode
  children: ReactNode
  className?: string
  hideTitleBar?: boolean
  /** Shorter rows + smaller fixed body — for managers/admins. */
  compact?: boolean
  /**
   * Size the body to its rows instead of reserving pageSize * rowHeight.
   * Use for short leader rosters so a single row does not leave empty space.
   */
  fitContent?: boolean
  /** Optional content below the description (e.g. summary badges). */
  headerExtra?: ReactNode
  /** When set, replaces the default count pill in the header. */
  trailing?: ReactNode
}

export function TeamTablePanel({
  title,
  description,
  icon: Icon,
  count,
  pageSize,
  currentPage,
  totalPages,
  totalItems,
  onPageChange,
  onPageSizeChange,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  minWidth = '640px',
  thead,
  children,
  className,
  hideTitleBar = false,
  compact = false,
  fitContent = false,
  headerExtra,
  trailing,
}: TeamTablePanelProps) {
  const rowHeight = compact ? TEAM_TABLE_ROW_HEIGHT_COMPACT_PX : TEAM_TABLE_ROW_HEIGHT_PX
  const bodyHeightPx = pageSize * rowHeight
  const tableMinHeightPx = bodyHeightPx + 40

  return (
    <div className={cn('w-full space-y-4', className)}>
      {hideTitleBar ? null : (
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--blue)]">
            <Icon className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {title}
            </h3>
            <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--t2)]">
              {description ?? `${count} member${count !== 1 ? 's' : ''} on this roster`}
            </p>
            {headerExtra ? <div className="mt-3">{headerExtra}</div> : null}
          </div>
          {trailing ?? (
            <span className="shrink-0 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-1 text-sn-xs font-semibold tabular-nums text-[color:var(--t2)]">
              {count}
            </span>
          )}
        </div>
      )}

      <DataTableToolbar
        onPageSizeChange={onPageSizeChange}
        onSearchChange={onSearchChange}
        pageSize={pageSize}
        search={searchValue}
        searchPlaceholder={searchPlaceholder}
      />

      <div
        className="sn-table-05 flex min-h-0 flex-col overflow-hidden rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)]/20"
        style={fitContent ? undefined : { minHeight: tableMinHeightPx }}
      >
        <Table
          className="table-fixed text-left text-sm text-[color:var(--t1)]"
          style={{ minWidth }}
          containerClassName="min-h-0 flex-1"
        >
          <TableHeader>{thead}</TableHeader>
          <TableBody>{children}</TableBody>
        </Table>
      </div>

      {totalItems > 0 ? (
        <DataTablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemsPerPage={pageSize}
          onPageChange={onPageChange}
          className={TEAM_TABLE_PAGINATION_CLASS}
        />
      ) : null}
    </div>
  )
}

export function TeamTableHeadRow({ children }: { children: ReactNode }) {
  return <TableRow className="hover:bg-transparent">{children}</TableRow>
}

export function TeamTableHeadCell({
  children,
  className,
  style,
  title,
}: {
  children: ReactNode
  className?: string
  style?: CSSProperties
  title?: string
}) {
  // Match Branches table headers: keep TableHead uppercase + tracking, bright --t1.
  return (
    <TableHead
      style={style}
      title={title}
      className={cn(
        'h-12 px-4 py-0 text-sn-sm font-semibold',
        TABLE_BODY_TEXT_CLASS,
        className,
      )}
    >
      {children}
    </TableHead>
  )
}

export function teamTableDataRowClass(opts?: { emphasis?: boolean }) {
  return cn(
    'group',
    opts?.emphasis && 'bg-[color:var(--blue)]/10 hover:bg-[color:var(--blue)]/14',
  )
}

export function TeamTableDataRow({
  children,
  className,
  index = 0,
  emphasis,
  ...props
}: HTMLAttributes<HTMLTableRowElement> & {
  index?: number
  emphasis?: boolean
}) {
  return (
    <AnimatedTableRow
      index={index}
      className={cn(teamTableDataRowClass({ emphasis }), className)}
      {...props}
    >
      {children}
    </AnimatedTableRow>
  )
}

export function TeamTableCell({
  children,
  className,
  compact,
  colSpan,
}: {
  children: ReactNode
  className?: string
  compact?: boolean
  colSpan?: number
}) {
  return (
    <TableCell
      colSpan={colSpan}
      className={cn(
        // Branches body cells: px-4 py-3.5, ~15px type
        'px-4 text-sn-base tracking-[-0.01em]',
        compact ? 'py-3' : 'py-3.5',
        className,
        TABLE_BODY_TEXT_CLASS,
      )}
    >
      {children}
    </TableCell>
  )
}

export function useTeamTablePagination<T>(
  items: T[],
  initialPageSize: number,
  /** Bump when search/filter/sort changes so page resets even if length is unchanged. */
  resetKey?: string | number,
) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(initialPageSize)
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize) || 1)

  const slice = useMemo(() => {
    const start = (page - 1) * pageSize
    return items.slice(start, start + pageSize)
  }, [items, page, pageSize])

  useEffect(() => {
    setPage(1)
  }, [items.length, pageSize, resetKey])

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  return { page, setPage, pageSize, setPageSize, totalPages, slice, totalItems: items.length }
}
