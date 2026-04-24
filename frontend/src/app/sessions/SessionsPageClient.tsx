'use client'

import { useCallback, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { DashboardAppFooter } from '@/components/dashboard/DashboardAppFooter'
import type { SessionsPageData } from '@/lib/types/sessions'
import { SessionsMetrics } from '@/components/sessions/SessionsMetrics'
import type { SessionTabId } from '@/components/sessions/sessionFilters'

/** Papa + table chrome load in a separate chunk after first paint. */
const SessionTable = dynamic(
  () => import('@/components/sessions/SessionTable').then((m) => ({ default: m.SessionTable })),
  {
    ssr: false,
    loading: () => (
      <div
        className="overflow-hidden rounded-2xl border border-border/70 p-6 dark:border-white/[0.08]"
        aria-busy
        aria-label="Loading session table"
      >
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="h-9 w-[min(100%,280px)] rounded-lg sn-skeleton" />
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:justify-end">
            <div className="h-10 w-full sn-skeleton rounded-lg sm:max-w-xs" />
            <div className="h-10 w-full sn-skeleton rounded-lg sm:w-[188px]" />
          </div>
        </div>
        <div className="space-y-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-[52px] rounded-lg sn-skeleton" />
          ))}
        </div>
      </div>
    ),
  },
)

export default function SessionsPageClient({ data }: { data: SessionsPageData }) {
  const router = useRouter()
  const [filterTab, setFilterTab] = useState<SessionTabId>('all')
  const exportRef = useRef(() => {})

  const bindExport = useCallback((fn: () => void) => {
    exportRef.current = fn
  }, [])

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className="flex min-h-0 flex-1 flex-col bg-[var(--bg-page)]">
          {/* Toolbar — Command Center style: actions only, no duplicate title */}
          <header className="flex h-14 shrink-0 items-center gap-3 bg-[var(--bg-page)] px-4 sm:px-8">
            <TrainingFlowBackButton href="/home" ariaLabel="Back to dashboard" tone="subtle" />
            <div className="min-w-0 flex-1" />
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="hidden border border-border/80 bg-background/80 font-semibold shadow-none hover:bg-muted/60 hover:text-foreground sm:inline-flex dark:bg-white/[0.03]"
                onClick={() => exportRef.current()}
              >
                Export CSV
              </Button>
              <Button
                type="button"
                size="sm"
                className={cn(
                  'font-semibold shadow-none',
                  /* Command surfaces: flat primary, no glow / lift (matches Hatch owner tone) */
                  'hover:translate-y-0 hover:shadow-none active:translate-y-0',
                  'hover:bg-primary-hover',
                )}
                onClick={() => router.push('/training')}
              >
                Start session
              </Button>
            </div>
          </header>

          <div className="sn-v3-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="mx-auto w-full max-w-[1400px] space-y-8 px-4 py-8 sm:px-8">
              <header className="border-b border-border/50 pb-8">
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-emerald-600/90 dark:text-emerald-400/95">
                  Sessions
                </p>
                <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground sm:text-[1.7rem] sm:leading-[1.2]">
                  Practice history &amp; analysis
                </h1>
                <p className="mt-4 max-w-2xl text-[13px] leading-[1.65] text-muted-foreground sm:text-[14px]">
                  Which reps practiced, how they did, and what needs your attention — scan metrics, then open any row
                  for AI coaching detail.
                </p>
              </header>

              <div className="mt-10 sm:mt-12">
                <SessionsMetrics
                  metrics={data.metrics}
                  onViewNeedsSessions={() => setFilterTab('needs')}
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border border-border/80 bg-background/80 font-semibold shadow-none hover:bg-muted/60 dark:bg-white/[0.03] sm:hidden"
                onClick={() => exportRef.current()}
              >
                Export CSV
              </Button>

              <SessionTable
                sessions={data.sessions}
                filterTab={filterTab}
                onFilterTabChange={setFilterTab}
                registerExport={bindExport}
              />
            </div>

            <DashboardAppFooter variant="sessionsInk" />
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
