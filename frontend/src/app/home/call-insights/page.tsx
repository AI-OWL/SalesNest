'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowRight, ClipboardList, Loader2, Phone, RefreshCw } from 'lucide-react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { PageHeader } from '@/components/ui/PageHeader'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { TeamPageEmptyPanel } from '@/features/team/TeamPageEmptyPanel'
import { TeamConnectionsTabContent } from '@/features/team/TeamConnectionsTabContent'
import {
  CallInsightsTabBar,
  parseCallInsightsTab,
  type CallInsightsTabId,
} from '@/features/call-capture/CallInsightsTabBar'
import { useAuthStore } from '@/store/authStore'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import { syncMyRecallCalls } from '@/features/call-capture/api'
import { callCaptureProviderMeta } from '@/features/call-capture/providerMeta'
import {
  callInsightProviderId,
  callInsightTitle,
  filterActionableCallInsights,
  formatCallWhen,
  sortCallInsightsNewestFirst,
} from '@/features/call-capture/sessionUtils'
import { listPendingReviewSessions, type UnifiedSession } from '@/features/call-capture/sessionsApi'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

function CallInsightRow({ session }: { session: UnifiedSession }) {
  const providerId = callInsightProviderId(session)
  const meta = providerId ? callCaptureProviderMeta(providerId) : null
  const Icon = meta?.icon ?? (session.channel === 'pstn' ? Phone : ClipboardList)
  const isActive = session.state === 'LIVE' || session.state === 'PROCESSING'
  const when = formatCallWhen(session.started_at || session.ended_at)

  return (
    <li
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'group flex items-center gap-4 px-5 py-4 transition-[border-color,box-shadow,transform] duration-200',
        'hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
        !isActive && 'hover:-translate-y-px',
      )}
    >
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-[color:var(--line2)]',
          meta?.iconWrap ?? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))]',
        )}
      >
        <Icon className={cn('size-[18px]', meta?.iconColor ?? 'text-[color:var(--blue)]')} aria-hidden />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-[14px] font-semibold tracking-tight text-[color:var(--t1)]">
            {callInsightTitle(session)}
          </p>
          {meta ? (
            <span className="inline-flex shrink-0 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              {meta.label}
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-[12px] text-[color:var(--t3)]">
          {isActive
            ? session.state === 'LIVE'
              ? 'Call in progress — insights appear when the meeting ends'
              : 'Generating insights from your recording'
            : 'Ready for your review'}
          {when ? ` · ${when}` : ''}
        </p>
      </div>

      {isActive ? (
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--t2)]">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          {session.state === 'LIVE' ? 'In call' : 'Processing'}
        </span>
      ) : (
        <Button size="sm" asChild className="shrink-0 gap-1 rounded-[10px]">
          <Link href={`/home/call-insights/${session.id}`}>
            Review
            <ArrowRight className="size-3.5 opacity-70 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </Button>
      )}
    </li>
  )
}

function CallInsightsSection({
  title,
  description,
  sessions,
}: {
  title: string
  description: string
  sessions: UnifiedSession[]
}) {
  if (sessions.length === 0) return null

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            {title}
          </h2>
          <p className="mt-1 text-[12px] text-[color:var(--t3)]">{description}</p>
        </div>
        <span className="text-[11px] font-semibold tabular-nums text-[color:var(--t3)]">
          {sessions.length}
        </span>
      </div>
      <ul className="space-y-2.5">
        {sessions.map((s) => (
          <CallInsightRow key={s.id} session={s} />
        ))}
      </ul>
    </section>
  )
}

function CallInsightsReviewsPanel({
  refreshNonce,
  onBusyChange,
}: {
  refreshNonce: number
  onBusyChange?: (busy: boolean) => void
}) {
  const { getToken } = useAuthStore()
  const [sessions, setSessions] = useState<UnifiedSession[]>([])
  const [loading, setLoading] = useState(true)

  const applySessions = useCallback((raw: UnifiedSession[]) => {
    setSessions(sortCallInsightsNewestFirst(filterActionableCallInsights(raw)))
  }, [])

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      const token = await getToken()
      if (!token) return
      if (!opts?.silent) {
        setLoading(true)
        onBusyChange?.(true)
      }
      try {
        await syncMyRecallCalls({ token })
        const res = await listPendingReviewSessions({ token })
        applySessions(res.sessions)
      } finally {
        if (!opts?.silent) {
          setLoading(false)
          onBusyChange?.(false)
        }
      }
    },
    [getToken, applySessions, onBusyChange],
  )

  useEffect(() => {
    void load()
  }, [load, refreshNonce])

  const activeSessions = useMemo(
    () => sessions.filter((s) => s.state === 'LIVE' || s.state === 'PROCESSING'),
    [sessions],
  )
  const readySessions = useMemo(
    () => sessions.filter((s) => s.state === 'PENDING_REP_REVIEW'),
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

  if (loading) {
    return <RouteMorphLoading label="Loading your calls" variant="embedded" />
  }

  if (sessions.length === 0) {
    return (
      <TeamPageEmptyPanel
        icon={ClipboardList}
        title={CALL_CAPTURE_REVIEW.emptyTitle}
        description={CALL_CAPTURE_REVIEW.emptyBody}
        action={
          <Button variant="outline" className="rounded-[10px]" asChild>
            <Link href="/settings/integrations">{CALL_CAPTURE_REVIEW.linkCta}</Link>
          </Button>
        }
      />
    )
  }

  return (
    <div className="space-y-8">
      {readySessions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
            {readySessions.length} ready to review
          </span>
          {activeSessions.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-[11px] font-semibold text-[color:var(--t2)]">
              <Loader2 className="size-3 animate-spin" aria-hidden />
              {activeSessions.length} in progress
            </span>
          ) : null}
        </div>
      ) : null}

      <CallInsightsSection
        title="In progress"
        description="Calls that are live or still being processed into insights."
        sessions={activeSessions}
      />
      <CallInsightsSection
        title="Ready to review"
        description="Finished calls waiting for your summary review and release."
        sessions={readySessions}
      />
    </div>
  )
}

function CallInsightsPageInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { role } = useAuthStore()
  const isAdmin = role === 'admin'
  const [activeTab, setActiveTab] = useState<CallInsightsTabId>(() =>
    parseCallInsightsTab(searchParams.get('tab')),
  )
  const [refreshNonce, setRefreshNonce] = useState(0)
  const [syncing, setSyncing] = useState(false)

  const switchTab = useCallback(
    (tab: CallInsightsTabId) => {
      setActiveTab(tab)
      router.replace(tab === 'connections' ? '/home/call-insights?tab=connections' : '/home/call-insights', {
        scroll: false,
      })
    },
    [router],
  )

  useEffect(() => {
    const tab = parseCallInsightsTab(searchParams.get('tab'))
    setActiveTab(tab)
  }, [searchParams])

  const refreshReviews = useCallback(() => {
    setRefreshNonce((n) => n + 1)
  }, [])

  const header =
    isAdmin && activeTab === 'connections'
      ? {
          overline: 'Call capture',
          title: 'Workspace connections',
          description:
            'See which reps have linked Slack, Gmail, Google Calendar, and other team tools. Send reminders to reps who still need to connect.',
        }
      : {
          overline: 'Call capture',
          title: CALL_CAPTURE_REVIEW.pageTitle,
          description: CALL_CAPTURE_REVIEW.pageSubtitle,
        }

  return (
    <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
      <PageHeader
        className="border-b border-[color:var(--line)] bg-transparent"
        relaxedTitleSpacing
        overline={header.overline}
        title={header.title}
        description={header.description}
        actions={
          activeTab === 'reviews' ? (
            <Button
              variant="outline"
              size="sm"
              disabled={syncing}
              className="gap-1.5 rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s2)] shadow-none"
              onClick={refreshReviews}
            >
              {syncing ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <RefreshCw className="size-3.5" aria-hidden />
              )}
              Refresh
            </Button>
          ) : null
        }
      />

      {isAdmin ? (
        <div className="mx-auto w-full max-w-[1400px] px-7 pb-2 pt-1">
          <CallInsightsTabBar active={activeTab} onChange={switchTab} />
        </div>
      ) : null}

      <div
        className={cn(
          activeTab !== 'reviews' && 'hidden',
          'mx-auto w-full max-w-[960px] px-7 pb-12 pt-4',
        )}
        aria-hidden={activeTab !== 'reviews'}
      >
        <CallInsightsReviewsPanel refreshNonce={refreshNonce} onBusyChange={setSyncing} />
      </div>

      {isAdmin ? (
        <div className={cn(activeTab !== 'connections' && 'hidden')} aria-hidden={activeTab !== 'connections'}>
          <TeamConnectionsTabContent />
        </div>
      ) : null}
    </div>
  )
}

export default function CallInsightsPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense fallback={<RouteMorphLoading label="Loading call insights" variant="embedded" />}>
          <CallInsightsPageInner />
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  )
}
