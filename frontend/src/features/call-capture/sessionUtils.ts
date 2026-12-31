import type { CallCaptureProviderId } from '@/features/call-capture/api'
import { normalizeCoachingScore } from '@/features/call-capture/callCoachingAnalysis'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import { noHyphens } from '@/lib/utils'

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
  const name = noHyphens(session.client_name)
  if (name) return name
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

export type CallIssue = {
  kind: 'missed' | 'unscored'
  short: string
  reason: string
  next: string
  canRetry?: boolean
}

const ADMIT = 'When the AI notetaker asks to join, the host should click Admit. For recurring calls, let guests join directly in the meeting settings.'
const RESEND = 'Before the next call, paste the meeting link in Integrations and send the notetaker.'

const MISSED: Record<string, Omit<CallIssue, 'kind'>> = {
  timeout_exceeded_waiting_room: {
    short: 'Notetaker was left in the waiting room',
    reason: 'The AI notetaker waited in the waiting room and left because nobody let it in.',
    next: ADMIT,
  },
  bot_kicked_from_waiting_room: {
    short: 'Notetaker was denied entry',
    reason: 'Someone declined the AI notetaker’s request to join the meeting.',
    next: ADMIT,
  },
  bot_kicked_from_call: {
    short: 'Notetaker was removed from the call',
    reason: 'The AI notetaker joined but was removed before anything was recorded.',
    next: 'Let everyone on the call know the notetaker will be there, and keep it in the meeting.',
  },
  timeout_exceeded_max_duration: {
    short: 'Meeting ran past the time limit',
    reason: 'The meeting hit the platform time limit before the recording could be saved.',
    next: 'Keep recorded meetings within your meeting plan’s time limit.',
  },
  timeout_exceeded_noone_joined: {
    short: 'Nobody joined the meeting',
    reason: 'The AI notetaker joined, waited, and left because nobody else showed up.',
    next: 'Nothing to fix if the meeting did not happen.',
  },
}

/** Why a finished call has no score. The backend stores these with a placeholder score. */
export function callIssue(session: UnifiedSession): CallIssue | null {
  if (session.state === 'LIVE' || session.state === 'PROCESSING') return null
  const ai = session.ai_analysis
  const rep = ai?.rep_coaching ?? ai
  const summary = (rep?.summary || ai?.summary || '').trim()
  const hasTranscript = Boolean(session.corrected_transcript?.length || session.raw_transcript?.length)
  const missed = (issue: Omit<CallIssue, 'kind'>): CallIssue => ({ kind: 'missed', ...issue })

  if (ai && ('capture_failure' in ai || ai.headline === 'Call not captured')) {
    return missed(
      MISSED[ai.capture_failure ?? ''] ?? {
        short: 'Nothing was recorded',
        reason: 'The AI notetaker did not record this meeting. It may not have been let in, or the meeting ended early.',
        next: ADMIT,
      },
    )
  }
  if (summary.startsWith('This meeting was not captured')) {
    return missed({ short: 'No notetaker was sent', reason: 'No AI notetaker was sent to this meeting.', next: RESEND })
  }
  if (summary.includes('OPENAI_API_KEY')) {
    return {
      kind: 'unscored',
      short: 'Recorded, but analysis did not finish',
      reason: 'This call was recorded, but the AI analysis did not finish, so there is no score or coaching yet.',
      next: 'You can still read the transcript below.',
    }
  }
  if (summary === 'No transcript captured.' || (!hasTranscript && !rep?.overall_score)) {
    return missed({
      short: 'No conversation was captured',
      reason: 'We did not receive a transcript for this call. Nobody may have spoken, or the recording is still arriving.',
      next: 'Try fetching the transcript again. If it is still empty, check that call capture is connected in Integrations.',
      canRetry: session.state === 'PENDING_REP_REVIEW',
    })
  }
  if (!rep?.overall_score && !rep?.dimension_scores?.length) {
    return {
      kind: 'unscored',
      short: 'Recorded, but not scored',
      reason: noHyphens(summary) || 'This call was recorded, but there was not enough conversation to score it.',
      next: 'You can still read the transcript below.',
    }
  }
  return null
}

export function callDurationLabel(session: UnifiedSession): string | null {
  if (callIssue(session)?.kind === 'missed') return null
  const span = new Date(session.ended_at ?? '').getTime() - new Date(session.started_at ?? '').getTime()
  const spoken = Math.max(0, ...(session.corrected_transcript ?? []).map((l) => l.end_ms ?? l.start_ms ?? 0))
  // Older rows stored the sync time as ended_at, so trust the transcript when the span runs long.
  const ms = spoken > 0 && !(span > 0 && span - spoken < 10 * 60_000) ? spoken : span
  if (!(ms > 0)) return null
  const mins = Math.round(ms / 60_000)
  if (mins < 1) return 'Under 1 min'
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

export function callCoachingScore(session: UnifiedSession): number | null {
  if (callIssue(session)) return null
  const ai = session.ai_analysis
  return normalizeCoachingScore(session.manager_score) ?? normalizeCoachingScore(ai?.rep_coaching?.overall_score ?? ai?.overall_score)
}

export function callCoachingSummaryPreview(session: UnifiedSession, maxLen = 120): string | null {
  const text = noHyphens(session.ai_analysis?.headline || session.ai_analysis?.summary)
  if (!text) return null
  if (text.length <= maxLen) return text
  return `${text.slice(0, maxLen).trimEnd()}…`
}
