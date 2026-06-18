/**
 * Unified session API — rep review workspace.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const BASE = `${API_BASE}/api/call-capture/sessions`

export type UnifiedSession = {
  id: string
  sales_rep_id: string
  sales_rep_name?: string | null
  client_name?: string | null
  channel: string
  provider?: string | null
  state: 'LIVE' | 'PROCESSING' | 'PENDING_REP_REVIEW' | 'RELEASED_TO_ADMIN'
  raw_transcript: Array<Record<string, unknown>>
  corrected_transcript: Array<{
    speaker: string
    text: string
    start_ms?: number
    end_ms?: number
  }>
  transcript_corrections: Array<{
    original: string
    corrected: string
    start_ms?: number
    reason?: string
  }>
  ai_analysis?: {
    summary?: string
    overall_score?: number
    strengths?: string[]
    improvements?: string[]
  } | null
  tactical_corrections: Array<{
    passage: string
    issue: string
    better_approach: string
    start_ms?: number
  }>
  rep_feedback?: string | null
  meeting_url?: string | null
  started_at?: string | null
  ended_at?: string | null
  released_at?: string | null
}

type RequestOpts = { token: string }

async function authFetch(path: string, token: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { detail?: string }).detail || res.statusText)
  }
  return res.json()
}

export async function listUnifiedSessions({ token }: RequestOpts) {
  return authFetch('', token) as Promise<{ sessions: UnifiedSession[] }>
}

export async function listPendingReviewSessions({ token }: RequestOpts) {
  return authFetch('/pending-review', token) as Promise<{ sessions: UnifiedSession[] }>
}

export async function getUnifiedSession(sessionId: string, { token }: RequestOpts) {
  return authFetch(`/${sessionId}`, token) as Promise<UnifiedSession>
}

export async function releaseSessionToAdmin(
  sessionId: string,
  repFeedback: string | undefined,
  { token }: RequestOpts,
) {
  return authFetch(`/${sessionId}/release`, token, {
    method: 'POST',
    body: JSON.stringify({ rep_feedback: repFeedback || null }),
  }) as Promise<UnifiedSession>
}
