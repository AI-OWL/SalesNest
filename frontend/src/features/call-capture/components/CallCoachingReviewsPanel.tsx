'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  ClipboardList,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react'
import { TeamPageEmptyPanel } from '@/features/team/TeamPageEmptyPanel'
import { TeamPageTabLoading } from '@/features/team/TeamPageTabLoading'
import {
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableHeadRow,
  TeamTablePanel,
  teamTableDataRowClass,
  useTeamTablePagination,
} from '@/features/team/TeamTablePanel'
import { CallCoachingReviewsIntro } from '@/features/call-capture/components/CallCoachingReviewsIntro'
import { CallCoachingStatsStrip } from '@/features/call-capture/components/CallCoachingStatsStrip'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import { syncMyRecallCalls } from '@/features/call-capture/api'
import { callCaptureProviderMeta } from '@/features/call-capture/providerMeta'
import {
  callCoachingScore,
  callCoachingSummaryPreview,
  callDurationLabel,
  callInsightProviderId,
  callInsightTitle,
  filterActionableCallInsights,
  formatCallWhen,
  sortCallInsightsNewestFirst,
} from '@/features/call-capture/sessionUtils'
import { listPendingReviewSessions, type UnifiedSession } from '@/features/call-capture/sessionsApi'
import { useAuthStore } from '@/store/authStore'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const REVIEWS_PAGE_SIZE = 10

type ReviewFilter = 'all' | 'ready' | 'active'

function CallStatusBadge({ session }: { session: UnifiedSession }) {
  if (session.state === 'LIVE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
        In call
      </span>
    )
  }
  if (session.state === 'PROCESSING') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-300">
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
        Processing
      </span>
    )
  }
  if (session.state === 'RELEASED_TO_ADMIN') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[color:var(--blue)]">
        <span className="size-2 rounded-full bg-[color:var(--blue)]" aria-hidden />
        Released
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#30d158]">
      <span className="size-2 rounded-full bg-[#30d158]" aria-hidden />
      Ready to review
    </span>
  )
}

function CallReviewTableRow({ session, showRep }: { session: UnifiedSession; showRep?: boolean }) {
  const providerId = callInsightProviderId(session)
  const meta = providerId ? callCaptureProviderMeta(providerId) : null
  const Icon = meta?.icon ?? (session.channel === 'pstn' ? Phone : ClipboardList)
  const isActive = session.state === 'LIVE' || session.state === 'PROCESSING'
  const canReview = !isActive
  const when = formatCallWhen(session.started_at || session.ended_at)
  const duration = callDurationLabel(session)
  const score = callCoachingScore(session)
  const preview = callCoachingSummaryPreview(session, 72)

  return (
    <tr
      className={teamTableDataRowClass({
        emphasis: session.state === 'PENDING_REP_REVIEW' || session.state === 'RELEASED_TO_ADMIN',
      })}
    >
      {showRep ? (
        <TeamTableCell>
          <p className="truncate font-medium text-[color:var(--t1)]">
            {session.sales_rep_name ?? 'Rep'}
          </p>
        </TeamTableCell>
      ) : null}
      <TeamTableCell>
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-lg ring-1 ring-[color:var(--line2)]',
              meta?.iconWrap ?? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))]',
            )}
          >
            <Icon className={cn('size-4', meta?.iconColor ?? 'text-[color:var(--blue)]')} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-[color:var(--t1)]">{callInsightTitle(session)}</p>
            <p className="truncate text-[11px] text-[color:var(--t3)]">
              {meta?.label ?? 'Call'}
              {preview && !isActive ? ` · ${preview}` : ''}
            </p>
          </div>
        </div>
      </TeamTableCell>
      <TeamTableCell className="whitespace-nowrap text-[12px] text-[color:var(--t2)]">
        {when || '—'}
      </TeamTableCell>
      <TeamTableCell className="whitespace-nowrap text-[12px] tabular-nums text-[color:var(--t2)]">
        {duration ?? '—'}
      </TeamTableCell>
      <TeamTableCell>
        <CallStatusBadge session={session} />
      </TeamTableCell>
      <TeamTableCell className="text-center">
        {score != null && !isActive ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[color:var(--t1)]">
            <Sparkles className="size-3 text-violet-300" aria-hidden />
            {score}
          </span>
        ) : (
          <span className="text-[11px] text-[color:var(--t3)]">—</span>
        )}
      </TeamTableCell>
      <TeamTableCell className="text-right">
        {canReview ? (
          <Link
            href={`/home/call-insights/${session.id}`}
            className="inline-flex items-center gap-1 rounded-md border border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] px-2.5 py-1.5 text-[11px] font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s2))]"
          >
            Review
            <ArrowRight className="size-3 opacity-70" aria-hidden />
          </Link>
        ) : (
          <span className="text-[11px] text-[color:var(--t3)]">—</span>
        )}
      </TeamTableCell>
    </tr>
  )
}

export function CallCoachingReviewsPanel({ embedded = false }: { embedded?: boolean }) {
  const { getToken, role } = useAuthStore()
  const isAdmin = role === 'admin'
  const [sessions, setSessions] = useState<UnifiedSession[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState('')
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all')

  const applySessions = useCallback((raw: UnifiedSession[]) => {
    setSessions(sortCallInsightsNewestFirst(filterActionableCallInsights(raw)))
  }, [])

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      const token = await getToken()
      if (!token) return
      if (!opts?.silent) {
        setLoading(true)
      } else {
        setRefreshing(true)
      }
      try {
        await syncMyRecallCalls({ token })
        const res = await listPendingReviewSessions({ token })
        applySessions(res.sessions)
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [getToken, applySessions],
  )

  useEffect(() => {
    void load()
  }, [load])

  const activeSessions = useMemo(
    () => sessions.filter((s) => s.state === 'LIVE' || s.state === 'PROCESSING'),
    [sessions],
  )
  const readySessions = useMemo(
    () =>
      sessions.filter(
        (s) => s.state === 'PENDING_REP_REVIEW' || s.state === 'RELEASED_TO_ADMIN',
      ),
    [sessions],
  )
  const hasSyncing = activeSessions.length > 0

  useEffect(() => {
    if (!hasSyncing || loading) return
    const timer = setInterval(() => {
      void load({ silent: true })
    }, 12_000)
    return () => clearInterval(timer)
  }, [hasSyncing, loading, load])

  const filteredSessions = useMemo(() => {
    let rows = sessions
    if (reviewFilter === 'ready') {
      rows = readySessions
    } else if (reviewFilter === 'active') {
      rows = activeSessions
    }
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((s) => {
      const title = callInsightTitle(s).toLowerCase()
      const client = (s.client_name ?? '').toLowerCase()
      const providerId = callInsightProviderId(s)
      const providerLabel = providerId ? callCaptureProviderMeta(providerId).label.toLowerCase() : ''
      const rep = (s.sales_rep_name ?? '').toLowerCase()
      return title.includes(q) || client.includes(q) || providerLabel.includes(q) || rep.includes(q)
    })
  }, [sessions, readySessions, activeSessions, reviewFilter, search])

  const reviewsPagination = useTeamTablePagination(filteredSessions, REVIEWS_PAGE_SIZE)

  if (loading) {
    return (
      <TeamPageTabLoading
        label="Loading your review queue"
        srDetail="fetching call coaching sessions"
      />
    )
  }

  return (
    <div
      className={cn(
        embedded
          ? 'space-y-6'
          : 'mx-auto w-full max-w-[1400px] space-y-6 px-7 pb-10 pt-0 [font-family:var(--font-inter),system-ui,sans-serif]',
      )}
    >
      {!embedded ? <CallCoachingReviewsIntro readyCount={readySessions.length} isAdmin={isAdmin} /> : null}

      <CallCoachingStatsStrip
        readyCount={readySessions.length}
        activeCount={activeSessions.length}
        sessions={sessions}
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search calls…"
              className="h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-3 text-[13px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/20"
            />
          </div>
          <div className="inline-flex items-center gap-0.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-0.5">
            {(
              [
                { id: 'all' as const, label: 'All calls' },
                { id: 'ready' as const, label: `Ready (${readySessions.length})` },
                { id: 'active' as const, label: `In progress (${activeSessions.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setReviewFilter(f.id)}
                className={cn(
                  'rounded-[8px] px-3 py-1.5 text-[12px] font-semibold transition-colors',
                  reviewFilter === f.id
                    ? 'bg-[color:var(--blue)] text-white'
                    : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => void load({ silent: true })}
          className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 text-[13px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-60"
        >
          {refreshing ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <RefreshCw className="size-4" aria-hidden />
          )}
          Refresh queue
        </button>
      </div>

      {sessions.length === 0 ? (
        <TeamPageEmptyPanel
          icon={ClipboardList}
          title={CALL_CAPTURE_REVIEW.emptyTitle}
          description={CALL_CAPTURE_REVIEW.emptyBody}
          action={
            <Button variant="outline" className="rounded-[10px]" asChild>
              <Link href="/settings/integrations?tab=call-capture">{CALL_CAPTURE_REVIEW.linkCta}</Link>
            </Button>
          }
        />
      ) : (
        <TeamTablePanel
          title={isAdmin ? 'Team call reviews' : 'Call review queue'}
          description={
            isAdmin
              ? 'Review any rep’s AI coaching summary, transcript, and notes — including calls not yet released.'
              : 'Open a finished call to read the AI summary, add notes, and release to your manager.'
          }
          icon={ClipboardList}
          count={filteredSessions.length}
          pageSize={REVIEWS_PAGE_SIZE}
          currentPage={reviewsPagination.page}
          totalPages={reviewsPagination.totalPages}
          totalItems={filteredSessions.length}
          onPageChange={reviewsPagination.setPage}
          minWidth={isAdmin ? '980px' : '880px'}
          thead={
            <TeamTableHeadRow>
              {isAdmin ? (
                <TeamTableHeadCell className="w-[14%] text-left">Rep</TeamTableHeadCell>
              ) : null}
              <TeamTableHeadCell className={cn(isAdmin ? 'w-[28%]' : 'w-[34%]', 'text-left')}>
                Call
              </TeamTableHeadCell>
              <TeamTableHeadCell className="w-[14%] text-left">When</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[10%] text-left">Duration</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[14%] text-left">Status</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[10%] text-center">Score</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[10%] text-right">Action</TeamTableHeadCell>
            </TeamTableHeadRow>
          }
        >
          {reviewsPagination.slice.length === 0 ? (
            <tr>
              <TeamTableCell
                colSpan={isAdmin ? 7 : 6}
                className="py-12 text-center text-[13px] text-[color:var(--t2)]"
              >
                {reviewFilter === 'ready'
                  ? 'No calls ready to review right now.'
                  : reviewFilter === 'active'
                    ? 'No calls in progress.'
                    : search.trim()
                      ? 'No calls match your search.'
                      : 'No calls in your queue.'}
              </TeamTableCell>
            </tr>
          ) : (
            reviewsPagination.slice.map((session) => (
              <CallReviewTableRow key={session.id} session={session} showRep={isAdmin} />
            ))
          )}
        </TeamTablePanel>
      )}
    </div>
  )
}
