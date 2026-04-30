'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Papa from 'papaparse'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HATCH_COMMAND_FLAT_PANEL_CLASS } from '@/components/hatch/hatchUiTokens'
import { Input } from '@/components/ui/input'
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

const TABS: { id: SessionTabId; label: string }[] = [
  { id: 'all', label: 'All sessions' },
  { id: 'week', label: 'This week' },
  { id: 'needs', label: 'Needs review' },
  { id: 'high', label: 'High scores' },
]

function GhostRows() {
  return (
    <div className="divide-y divide-[color:var(--line)] px-[18px]">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex h-[60px] items-center gap-4 py-2">
          <div className="h-[34px] w-[34px] shrink-0 rounded-full sn-skeleton" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-36 max-w-[55%] rounded sn-skeleton" />
            <div className="h-3 w-48 max-w-[70%] rounded sn-skeleton" />
          </div>
          <div className="h-9 w-9 shrink-0 rounded-full border border-[color:var(--line2)] sn-skeleton" />
          <div className="hidden h-6 w-16 gap-0.5 sm:flex">
            {[1, 2, 3, 4, 5].map((b) => (
              <div key={b} className="w-1.5 self-end rounded-sm sn-skeleton" style={{ height: 8 + b * 2 }} />
            ))}
          </div>
          <div className="h-3 w-24 shrink-0 rounded sn-skeleton" />
          <div className="h-6 w-20 shrink-0 rounded-full sn-skeleton" />
        </div>
      ))}
    </div>
  )
}

type SessionTableProps = {
  sessions: Session[]
  filterTab: SessionTabId
  onFilterTabChange: (t: SessionTabId) => void
  registerExport?: (fn: () => void) => void
}

export function SessionTable({
  sessions,
  filterTab,
  onFilterTabChange,
  registerExport,
}: SessionTableProps) {
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SessionSortId>('newest')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const rows = useMemo(() => {
    const tabbed = filterSessionsByTab(sessions, filterTab)
    const searched = filterSessionsBySearch(tabbed, search)
    return sortSessions(searched, sort)
  }, [sessions, filterTab, search, sort])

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

  return (
    <div
      className={cn(HATCH_COMMAND_FLAT_PANEL_CLASS, 'space-y-0 overflow-hidden p-0')}
      id="session-table"
    >
      <div className="border-b border-[color:var(--line)] px-4 py-5 sm:px-6 sm:py-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="inline-flex w-fit max-w-full flex-wrap gap-0.5 rounded-[var(--r-md)] border border-[color:var(--line2)] bg-[color:var(--s3)]/50 p-0.5"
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
                  'rounded-[calc(var(--r-md)-2px)] px-3.5 py-2 text-xs font-semibold transition-all',
                  filterTab === t.id
                    ? 'bg-[color:var(--s2)] text-[color:var(--t1)] ring-1 ring-[color:var(--line2)]'
                    : 'bg-transparent text-[color:var(--t3)] hover:text-[color:var(--t1)]',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-end lg:w-auto">
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by rep or module..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-10 rounded-[var(--r-md)] border-[color:var(--line2)] bg-[color:var(--s2)] pl-9 text-sm text-[color:var(--t1)]"
              />
            </div>
            <Select value={sort} onValueChange={(v) => setSort(v as SessionSortId)}>
              <SelectTrigger className="h-10 w-full rounded-[var(--r-md)] border-[color:var(--line2)] bg-[color:var(--s2)] sm:w-[188px] text-[color:var(--t1)]">
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="score_high">Highest score</SelectItem>
                <SelectItem value="score_low">Lowest score</SelectItem>
                <SelectItem value="rep">By rep name</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden">
        {emptyAll ? (
          <div className="min-h-[280px]">
            <GhostRows />
            <div className="border-t border-[color:var(--line)] px-[18px] py-6 text-center">
              <p className="text-[13px] text-muted-foreground">
                Sessions appear here after your first voice simulation
              </p>
              <Link
                href="/training"
                className="mt-2 inline-block text-[13px] font-semibold text-primary hover:underline"
              >
                Start your first session →
              </Link>
            </div>
          </div>
        ) : (
          <>
            {emptyFiltered ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                No sessions match your filters or search.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] table-fixed border-collapse text-left">
                  <thead className="sticky top-0 z-[1] bg-[color:var(--s2)]/95 backdrop-blur-md">
                    <tr className="h-11 border-b border-[color:var(--line)]">
                      <th className="px-5 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-[color:var(--t3)] sm:px-6">
                        Rep &amp; module
                      </th>
                      <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-[color:var(--t3)] sm:px-5">
                        Score
                      </th>
                      <th className="w-[88px] px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-[color:var(--t3)] sm:px-5">
                        Duration
                      </th>
                      <th className="w-[108px] px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-[color:var(--t3)] sm:px-5">
                        Trend
                      </th>
                      <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-[color:var(--t3)] sm:px-5">
                        Date
                      </th>
                      <th className="w-[108px] px-4 py-3 text-right text-[10px] font-bold uppercase tracking-[0.14em] text-[color:var(--t3)] sm:px-5">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color:var(--line)]">
                    {rows.map((s) => (
                      <SessionRow
                        key={s.id}
                        session={s}
                        isExpanded={expandedId === s.id}
                        onToggle={() => setExpandedId((cur) => (cur === s.id ? null : s.id))}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
