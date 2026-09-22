'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Calendar, Loader2, RefreshCw, Video } from 'lucide-react'
import {
  fetchUpcomingCalendarMeetings,
  type UpcomingCalendarMeeting,
  type UpcomingCalendarMeetingsResponse,
} from '@/features/call-capture/api'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'

function formatMeetingWhen(startIso: string, endIso: string) {
  const start = new Date(startIso)
  const end = new Date(endIso)
  if (Number.isNaN(start.getTime())) return '0'
  const datePart = start.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
  const timePart = start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  const endPart = Number.isNaN(end.getTime())
    ? ''
    : ` – ${end.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
  return `${datePart} · ${timePart}${endPart}`
}

function MeetingRow({ meeting }: { meeting: UpcomingCalendarMeeting }) {
  const cancelled = meeting.status === 'cancelled'
  return (
    <li
      className={cn(
        'rounded-lg border px-4 py-3',
        cancelled
          ? 'border-[color:var(--line2)] bg-[color:var(--s2)]/40 opacity-70'
          : meeting.has_conflict
            ? 'border-amber-500/30 bg-amber-500/5'
            : 'border-[color:var(--line2)] bg-[color:var(--s2)]/60',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">{meeting.title}</p>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">
            {formatMeetingWhen(meeting.start_at, meeting.end_at)}
          </p>
          {meeting.location ? (
            <p className="mt-1 truncate text-[11px] text-[color:var(--t3)]">{meeting.location}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {cancelled ? (
            <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              Cancelled
            </span>
          ) : null}
          {meeting.has_conflict && !cancelled ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
              <AlertTriangle className="size-3" aria-hidden />
              Conflict
            </span>
          ) : null}
          {meeting.meet_url ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
              <Video className="size-3" aria-hidden />
              Meet
            </span>
          ) : null}
        </div>
      </div>
    </li>
  )
}

type UpcomingMeetingsPanelProps = {
  days?: number
  className?: string
  /** Bump to refetch after external sync (e.g. workspace calendar sync). */
  refreshKey?: number
  /** When provided, render inline without outer card chrome (for modals). */
  embedded?: boolean
}

export function UpcomingMeetingsPanel({
  days = 7,
  className,
  refreshKey = 0,
  embedded = false,
}: UpcomingMeetingsPanelProps) {
  const { getToken } = useAuthStore()
  const [data, setData] = useState<UpcomingCalendarMeetingsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetchUpcomingCalendarMeetings({ token }, days)
      setData(res)
      if (res.message && !res.meetings.length) {
        setError(res.message)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load calendar meetings')
    } finally {
      setLoading(false)
    }
  }, [getToken, days])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  const shellClass = embedded
    ? className
    : cn(
        'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-5',
        className,
      )

  return (
    <section className={shellClass} aria-label="Upcoming calendar meetings">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-[14px] font-semibold text-[color:var(--t1)]">
            <Calendar className="size-4 text-[color:var(--blue)]" aria-hidden />
            Upcoming meetings
          </h3>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">
            From today through the next {days} days on your primary Google Calendar — including overlapping
            events.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 text-[11px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)] disabled:opacity-60"
        >
          {loading ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
          Refresh
        </button>
      </div>

      {loading && !data ? (
        <div className="flex items-center gap-2 py-6 text-[13px] text-[color:var(--t2)]">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Loading your calendar…
        </div>
      ) : null}

      {!loading && data && !data.connected ? (
        <p className="rounded-lg border border-dashed border-[color:var(--line2)] px-4 py-5 text-[12px] leading-relaxed text-[color:var(--t2)]">
          {data.message ||
            'Connect Google Calendar (Workspace) or Google Meet (Call capture) to see your upcoming meetings here.'}
        </p>
      ) : null}

      {error && !data?.meetings.length ? (
        <p className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
          {error}
        </p>
      ) : null}

      {data?.connected && data.meetings.length === 0 && !loading ? (
        <p className="rounded-lg border border-dashed border-[color:var(--line2)] px-4 py-5 text-[12px] text-[color:var(--t2)]">
          No meetings on your primary calendar for the next {days} days.
        </p>
      ) : null}

      {data?.meetings.length ? (
        <ul className="max-h-[min(420px,50vh)] space-y-2 overflow-y-auto">
          {data.meetings.map((meeting) => (
            <MeetingRow key={meeting.event_id} meeting={meeting} />
          ))}
        </ul>
      ) : null}

      {data?.synced_at ? (
        <p className="mt-3 text-[10px] text-[color:var(--t3)]">
          Last refreshed {new Date(data.synced_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
          {data.source ? ` · via ${data.source === 'google_meet' ? 'Google Meet' : 'Google Calendar'}` : ''}
        </p>
      ) : null}
    </section>
  )
}
