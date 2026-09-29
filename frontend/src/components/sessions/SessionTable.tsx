'use client'

import type { CSSProperties } from 'react'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Papa from 'papaparse'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SessionAnalysisModal } from './SessionAnalysisModal'
import { Input } from '@/components/ui/input'
import { DataTablePagination } from '@/components/ui/data-table-pagination'
import { DataTableToolbar } from '@/components/ui/data-table-toolbar'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { Session } from '@/lib/types/sessions'
import { SessionRow } from './SessionRow'
import {
  type SessionSortId,
  type SessionTabId,
  filterSessionsBySearch,
  filterSessionsByTab,
  sortSessions,
  buildSessionsCsvRows,
} from './sessionFilters'
import { SESSION_ROSTER_GRID_STYLE, SESSION_ROSTER_MIN_WIDTH_PX } from './sessionTableGrid'

const TABS: { id: SessionTabId; label: string }[] = [
  { id: 'all', label: 'All sessions' },
  { id: 'week', label: 'This week' },
  { id: 'needs', label: 'Needs review' },
  { id: 'high', label: 'High scores' },
]


type SessionTableProps = {
  sessions: Session[]
  filterTab: SessionTabId
  onFilterTabChange: (t: SessionTabId) => void
  registerExport?: (fn: () => void) => void
  /** `/team` uses member-oriented column copy. */
  listContext?: 'sessions' | 'team'
}

export function SessionTable({
  sessions,
  filterTab,
  onFilterTabChange,
  registerExport,
  listContext = 'sessions',
}: SessionTableProps) {
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SessionSortId>('newest')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [analysisSession, setAnalysisSession] = useState<Session | null>(null)
  const [pageSize, setPageSize] = useState(10)
  const [page, setPage] = useState(1)

  const rows = useMemo(() => {
    const tabbed = filterSessionsByTab(sessions, filterTab)
    const searched = filterSessionsBySearch(tabbed, search)
    return sortSessions(searched, sort)
  }, [sessions, filterTab, search, sort])

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize) || 1)
  const safePage = Math.min(Math.max(1, page), totalPages)
  const visibleRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize)

  useEffect(() => {
    setPage(1)
  }, [search, filterTab, sort, pageSize, sessions.length])

  const exportCsv = useMemo(() => {
    return () => {
      const data = buildSessionsCsvRows(rows)
      const csv = Papa.unparse(data)
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'sessions-export.csv'
      a.click()
      URL.revokeObjectURL(url)
    }
  }, [rows])

  useEffect(() => {
    registerExport?.(exportCsv)
  }, [registerExport, exportCsv])

  const emptyAll = sessions.length === 0
  const emptyFiltered = !emptyAll && rows.length === 0
  const gridStyle = SESSION_ROSTER_GRID_STYLE as CSSProperties
  const rosterAria =
    listContext === 'team' ? 'Team practice sessions roster' : 'Practice sessions roster'

  return (
    <div
      className={cn(
        'space-y-0 overflow-hidden rounded-2xl border border-[color:color-mix(in_oklab,var(--line2)_88%,transparent)] bg-[color:var(--s1)] p-0',
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.045),0_24px_60px_-32px_rgba(0,0,0,0.78)]',
      )}
      id="session-table"
    >
      {analysisSession ? (
        <SessionAnalysisModal
          session={analysisSession}
          open
          onOpenChange={(open) => {
            if (!open) setAnalysisSession(null)
          }}
        />
      ) : null}
      <div className="border-b border-[color:var(--line)] px-4 py-5 sm:px-6 sm:py-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="inline-flex w-fit max-w-full flex-wrap gap-1 rounded-xl bg-[color:var(--s2)]/90 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
            role="tablist"
            aria-label="Session filters"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={filterTab === t.id}
                onClick={() => onFilterTabChange(t.id)}
                className={cn(
                  'rounded-lg px-3.5 py-2 text-xs font-semibold transition-all',
                  filterTab === t.id
                    ? 'bg-[color:var(--s3)] text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line2)]'
                    : 'bg-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-end lg:w-auto">
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--t2)]" />
              <Input
                placeholder="Search by rep or module..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-10 rounded-[var(--r-md)] border-[color:var(--line2)] bg-[color:var(--s2)] pl-9 text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--blue)] focus-visible:ring-0"
              />
            </div>
            <Select value={sort} onValueChange={(v) => setSort(v as SessionSortId)}>
              <SelectTrigger
                style={{ height: '40px' }}
                className="w-full rounded-[var(--r-md)] border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] focus-visible:border-[color:var(--blue)] focus-visible:ring-0 sm:w-[188px]"
              >
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent position="popper" sideOffset={4} className="border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]">
                <SelectItem value="newest" className="focus:bg-[color:var(--s3)] focus:text-[color:var(--t1)]">Newest first</SelectItem>
                <SelectItem value="score_high" className="focus:bg-[color:var(--s3)] focus:text-[color:var(--t1)]">Highest score</SelectItem>
                <SelectItem value="score_low" className="focus:bg-[color:var(--s3)] focus:text-[color:var(--t1)]">Lowest score</SelectItem>
                <SelectItem value="rep" className="focus:bg-[color:var(--s3)] focus:text-[color:var(--t1)]">By rep name</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {!emptyAll ? (
        <div className="border-b border-[color:var(--line)] px-4 py-4 sm:px-6">
          <DataTableToolbar onPageSizeChange={setPageSize} pageSize={pageSize} />
        </div>
      ) : null}

      <div className="overflow-hidden">
        {emptyAll ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <p className="text-sn-base text-[color:var(--t2)]">
              Sessions appear here after your first voice simulation
            </p>
            <Link
              href="/training"
              className="text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
            >
              Start your first session →
            </Link>
          </div>
        ) : (
          <>
            {emptyFiltered ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                No sessions match your filters or search.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div
                  role="grid"
                  aria-label={rosterAria}
                  className="w-full text-left"
                  style={{ minWidth: SESSION_ROSTER_MIN_WIDTH_PX }}
                >
                  <div role="rowgroup" className="bg-[color:color-mix(in_oklab,var(--s2)_35%,var(--s1)_65%)]">
                    <div
                      role="row"
                      className="grid border-b border-[color:color-mix(in_oklab,var(--line2)_75%,transparent)] px-6 py-3"
                      style={gridStyle}
                    >
                      <div
                        role="columnheader"
                        className="h-12 px-4 text-left text-sm font-medium text-muted-foreground"
                      >
                        {listContext === 'team' ? 'Member & module' : 'Rep & module'}
                      </div>
                      <div
                        role="columnheader"
                        className="h-12 px-4 text-left text-sm font-medium text-muted-foreground"
                      >
                        Score
                      </div>
                      <div
                        role="columnheader"
                        className="h-12 px-4 text-left text-sm font-medium text-muted-foreground"
                      >
                        Duration
                      </div>
                      <div
                        role="columnheader"
                        className="h-12 px-4 text-left text-sm font-medium text-muted-foreground"
                      >
                        Trend
                      </div>
                      <div
                        role="columnheader"
                        className="h-12 px-4 text-left text-sm font-medium text-muted-foreground"
                      >
                        Date
                      </div>
                      <div
                        role="columnheader"
                        className="h-12 px-4 text-right text-sm font-medium text-muted-foreground"
                      >
                        Status
                      </div>
                    </div>
                  </div>
                  <div role="rowgroup">
                    {visibleRows.map((s) => (
                      <SessionRow
                        key={s.id}
                        session={s}
                        isExpanded={expandedId === s.id}
                        onToggle={() => setExpandedId((cur) => (cur === s.id ? null : s.id))}
                        onOpenAnalysis={() => setAnalysisSession(s)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {!emptyAll && !emptyFiltered ? (
        <div className="px-4 py-4 sm:px-6">
          <DataTablePagination
            currentPage={safePage}
            itemsPerPage={pageSize}
            onPageChange={setPage}
            totalItems={rows.length}
            totalPages={totalPages}
          />
        </div>
      ) : null}
    </div>
  )
}
