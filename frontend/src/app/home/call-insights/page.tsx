'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ClipboardList, Loader2, Phone, Video } from 'lucide-react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { useAuthStore } from '@/store/authStore'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import { listPendingReviewSessions, type UnifiedSession } from '@/features/call-capture/sessionsApi'
import { Button } from '@/components/ui/button'

function channelLabel(channel: string) {
  if (channel === 'pstn') return 'Phone call'
  if (channel === 'video') return 'Video call'
  return 'Call'
}

function CallReviewsList() {
  const { getToken } = useAuthStore()
  const [sessions, setSessions] = useState<UnifiedSession[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    setLoading(true)
    try {
      const res = await listPendingReviewSessions({ token })
      setSessions(res.sessions)
    } finally {
      setLoading(false)
    }
  }, [getToken])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-8 sm:px-6">
      <header className="space-y-2">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] text-[color:var(--blue)]">
            <ClipboardList className="size-[18px]" aria-hidden />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--t1)]">
            {CALL_CAPTURE_REVIEW.pageTitle}
          </h1>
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
            <Link href="/home/call-connect">{CALL_CAPTURE_REVIEW.linkCta}</Link>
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
                    {s.client_name || 'Customer call'}
                  </p>
                  <p className="text-[12px] text-[color:var(--t3)]">{channelLabel(s.channel)}</p>
                </div>
              </div>
              <Button size="sm" asChild className="shrink-0">
                <Link href={`/home/call-insights/${s.id}`}>Open review</Link>
              </Button>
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
