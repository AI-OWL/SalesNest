'use client'

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DataTablePagination } from '@/components/ui/data-table-pagination'
import { HATCH_LEARN_LIST_PANEL_CLASS } from '@/components/hatch/hatchUiTokens'

export const TEAM_TABLE_ROW_HEIGHT_PX = 56
export const TEAM_TABLE_ROW_HEIGHT_COMPACT_PX = 48

export const TEAM_TABLE_PAGINATION_CLASS =
  '!rounded-none border-t border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-5 py-3 sm:flex-row [&_p]:text-[12px] [&_p]:text-[color:var(--t2)]'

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
  minWidth?: string
  thead: ReactNode
  children: ReactNode
  className?: string
  hideTitleBar?: boolean
  /** Shorter rows + smaller fixed body , for managers/admins. */
  compact?: boolean
  /**
   * Size the body to its rows instead of reserving pageSize * rowHeight.
   * Use for short leader rosters so a single row does not leave empty space.
   */
  fitContent?: boolean
  /** Optional toolbar below the title bar (search / filters). */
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
    <div
      className={cn(
        hideTitleBar ? 'flex min-h-0 flex-col overflow-hidden' : HATCH_LEARN_LIST_PANEL_CLASS,
        !hideTitleBar && 'flex min-h-0 flex-col overflow-hidden',
        className,
      )}
    >
      {hideTitleBar ? null : (
        <div className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--blue)]">
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                {title}
              </h3>
              <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
                {description ?? `${count} member${count !== 1 ? 's' : ''} on this roster`}
              </p>
            </div>
            {trailing ?? (
              <span className="shrink-0 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[color:var(--t2)]">
                {count}
              </span>
            )}
          </div>
        </div>
      )}

      {headerExtra ? (
        <div className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-5 py-3 sm:px-6">
          {headerExtra}
        </div>
      ) : null}

      <div
        className="flex min-h-0 flex-col bg-[color:var(--s1)]/20"
        style={fitContent ? undefined : { minHeight: tableMinHeightPx }}
      >
        <div className="min-h-0 flex-1 overflow-x-auto">
          <table
            className="w-full table-fixed border-collapse text-left text-[13px] text-[color:var(--t1)]"
            style={{ minWidth }}
          >
            <thead className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/55">
              {thead}
            </thead>
            <tbody>{children}</tbody>
          </table>
        </div>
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
  return <tr>{children}</tr>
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
  return (
    <th
      style={style}
      title={title}
      className={cn(
        'px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]',
        className,
      )}
    >
      {children}
    </th>
  )
}

export function teamTableDataRowClass(opts?: { emphasis?: boolean }) {
  return cn(
    'group border-b border-[color:var(--line2)] transition-colors last:border-b-0',
    'hover:bg-[color:var(--s2)]/55',
    // Rows stay default/white , do not reintroduce full-row or edge status tinting.
    opts?.emphasis && 'bg-[color:var(--blue)]/10 hover:bg-[color:var(--blue)]/14',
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
    <td
      colSpan={colSpan}
      className={cn(
        'px-5 align-middle',
        compact ? 'py-2.5' : 'py-3.5',
        className,
      )}
    >
      {children}
    </td>
  )
}

export function useTeamTablePagination<T>(
  items: T[],
  pageSize: number,
  /** Bump when search/filter/sort changes so page resets even if length is unchanged. */
  resetKey?: string | number,
) {
  const [page, setPage] = useState(1)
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

  return { page, setPage, totalPages, slice }
}
