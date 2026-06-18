'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ClipboardList, Loader2, Phone, Video } from 'lucide-react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { useAuthStore } from '@/store/authStore'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import { syncMyRecallCalls } from '@/features/call-capture/api'
import { listPendingReviewSessions, type UnifiedSession } from '@/features/call-capture/sessionsApi'
import { Button } from '@/components/ui/button'

function channelLabel(channel: string) {
  if (channel === 'pstn') return 'Phone call'
  if (channel === 'video') return 'Video call'
  return 'Call'
}

function sessionTitle(session: UnifiedSession) {
  if (session.client_name) return session.client_name
  if (session.meeting_url) {
    try {
      const url = new URL(session.meeting_url)
      const meetCode = url.pathname.split('/').filter(Boolean).pop()
      if (meetCode) return `Meet · ${meetCode}`
    } catch {
      /* ignore */
    }
  }
  return 'Video call'
}

function sessionStatusLabel(state: UnifiedSession['state']) {
  if (state === 'LIVE') return 'Waiting for call to finish…'
  if (state === 'PROCESSING') return 'Generating insights…'
  return 'Ready to review'
}

function formatWhen(iso?: string | null) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function CallReviewsList() {
  const { getToken } = useAuthStore()
  const [sessions, setSessions] = useState<UnifiedSession[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    setLoading(true)
    try {
      await syncMyRecallCalls({ token })
      const res = await listPendingReviewSessions({ token })
      setSessions(res.sessions)
    } finally {
      setLoading(false)
    }
  }, [getToken])

  const refresh = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    setSyncing(true)
    try {
      await syncMyRecallCalls({ token })
      const res = await listPendingReviewSessions({ token })
      setSessions(res.sessions)
    } finally {
      setSyncing(false)
    }
  }, [getToken])

  useEffect(() => {
    void load()
  }, [load])

  const hasSyncing = sessions.some((s) => s.state === 'LIVE' || s.state === 'PROCESSING')

  useEffect(() => {
    if (!hasSyncing || loading) return
    const timer = setInterval(() => {
      void refresh()
    }, 12_000)
    return () => clearInterval(timer)
  }, [hasSyncing, loading, refresh])

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-8 sm:px-6">
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] text-[color:var(--blue)]">
              <ClipboardList className="size-[18px]" aria-hidden />
            </span>
            <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--t1)]">
              {CALL_CAPTURE_REVIEW.pageTitle}
            </h1>
          </div>
          <Button variant="outline" size="sm" disabled={loading || syncing} onClick={() => void refresh()}>
            {syncing ? <Loader2 className="size-3.5 animate-spin" /> : 'Refresh'}
          </Button>
        </div>
        <p className="text-[14px] leading-relaxed text-[color:var(--t2)]">
          {CALL_CAPTURE_REVIEW.pageSubtitle}
        </p>
      </header>

      {loading ? (
        <div className="flex items-center gap-2 text-[13px] text-[color:var(--t2)]">
          <Loader2 className="size-4 animate-spin" />
          Loading your calls…
        </div>
      ) : sessions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[color:var(--line)] bg-[color:var(--s2)] px-6 py-10 text-center">
          <p className="text-[15px] font-medium text-[color:var(--t1)]">
            {CALL_CAPTURE_REVIEW.emptyTitle}
          </p>
          <p className="mx-auto mt-2 max-w-sm text-[13px] text-[color:var(--t2)]">
            {CALL_CAPTURE_REVIEW.emptyBody}
          </p>
          <Button variant="outline" className="mt-6" asChild>
            <Link href="/settings/integrations">{CALL_CAPTURE_REVIEW.linkCta}</Link>
          </Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {sessions.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between gap-4 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] px-4 py-4"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s3)] text-[color:var(--t2)]">
                  {s.channel === 'pstn' ? (
                    <Phone className="size-4" aria-hidden />
                  ) : (
                    <Video className="size-4" aria-hidden />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-medium text-[color:var(--t1)]">
                    {sessionTitle(s)}
                  </p>
                  <p className="text-[12px] text-[color:var(--t3)]">
                    {sessionStatusLabel(s.state)}
                    {s.started_at ? ` · ${formatWhen(s.started_at)}` : ''}
                  </p>
                </div>
              </div>
              {s.state === 'LIVE' || s.state === 'PROCESSING' ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] text-[color:var(--t2)]">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  {s.state === 'LIVE' ? 'Syncing' : 'Processing'}
                </span>
              ) : (
                <Button size="sm" asChild className="shrink-0">
                  <Link href={`/home/call-insights/${s.id}`}>Open review</Link>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function CallInsightsPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <CallReviewsList />
      </AppShell>
    </ProtectedRoute>
  )
}
