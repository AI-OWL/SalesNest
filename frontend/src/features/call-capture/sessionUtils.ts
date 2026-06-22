import type { CallCaptureProviderId } from '@/features/call-capture/api'
import { normalizeCoachingScore } from '@/features/call-capture/callCoachingAnalysis'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'

/** Bot may join ~1 min before meeting start — hide until we're close to go-time. */
const FUTURE_CALL_GRACE_MS = 2 * 60 * 1000

export function isFutureScheduledCall(session: UnifiedSession, nowMs = Date.now()): boolean {
  if (session.state !== 'LIVE') return false
  if (!session.started_at) return false
  const start = new Date(session.started_at)
  if (Number.isNaN(start.getTime())) return false
  return start.getTime() > nowMs + FUTURE_CALL_GRACE_MS
}

export function filterActionableCallInsights(sessions: UnifiedSession[]): UnifiedSession[] {
  return sessions.filter((s) => !isFutureScheduledCall(s))
}

export function callInsightTitle(session: UnifiedSession): string {
  if (session.client_name?.trim()) return session.client_name.trim()
  if (session.meeting_url) {
    try {
      const url = new URL(session.meeting_url)
      const meetCode = url.pathname.split('/').filter(Boolean).pop()
      if (meetCode) return `Meet · ${meetCode}`
    } catch {
      /* ignore */
    }
  }
  if (session.channel === 'pstn') return 'Phone call'
  if (session.channel === 'video') return 'Video call'
  return 'Call'
}

export function callInsightProviderId(session: UnifiedSession): CallCaptureProviderId | null {
  const p = session.provider
  if (
    p === 'google_meet' ||
    p === 'zoom' ||
    p === 'webex' ||
    p === 'twilio_voice' ||
    p === 'whatsapp'
  ) {
    return p
  }
  if (session.channel === 'pstn') return 'twilio_voice'
  if (session.channel === 'video') return 'google_meet'
  return null
}

export function formatCallWhen(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60_000)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`

  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24 && now.getDate() === date.getDate()) {
    return `${diffHours}h ago`
  }

  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  if (
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear()
  ) {
    return `Yesterday · ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
  }

  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function sessionSortKey(session: UnifiedSession): number {
  const iso = session.started_at || session.ended_at
  if (!iso) return 0
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? 0 : t
}

export function sortCallInsightsNewestFirst(sessions: UnifiedSession[]): UnifiedSession[] {
  return [...sessions].sort((a, b) => sessionSortKey(b) - sessionSortKey(a))
}

export function callDurationLabel(session: UnifiedSession): string | null {
  if (!session.started_at || !session.ended_at) return null
  const ms = new Date(session.ended_at).getTime() - new Date(session.started_at).getTime()
  if (ms < 0 || Number.isNaN(ms)) return null
  const mins = Math.round(ms / 60_000)
  if (mins < 1) return '<1 min'
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

export function callCoachingScore(session: UnifiedSession): number | null {
  return normalizeCoachingScore(session.ai_analysis?.overall_score)
}

export function callCoachingSummaryPreview(session: UnifiedSession, maxLen = 120): string | null {
  const headline = session.ai_analysis?.headline?.trim()
  const summary = session.ai_analysis?.summary?.trim()
  const text = headline || summary
  if (!text) return null
  if (text.length <= maxLen) return text
  return `${text.slice(0, maxLen).trimEnd()}…`
}
