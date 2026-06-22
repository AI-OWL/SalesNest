/**
 * Unified session API — rep review workspace.
 */

import type { CallCoachingAnalysis } from '@/features/call-capture/callCoachingAnalysis'

export type CoachingReport = {
  rep_summary?: string | null
  summary?: string | null
  improvements?: Array<{
    title: string
    body: string
    skill: string
  }> | null
  recommended_course?: {
    name: string
    duration_mins?: number | null
    hatch_url?: string | null
  } | null
}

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
  ai_analysis?: CallCoachingAnalysis | null
  coaching_report?: CoachingReport | null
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
  rep_viewed_at?: string | null
  flagged_for_1on1?: boolean
  manager_score?: number | null
  manager_coaching_notes?: string | null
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

export type CoachingContext = {
  team_dimensions: Array<{
    key: string
    label: string
    rep_average: number | null
    team_average: number | null
  }>
  team_session_count: number
  rep_session_count: number
}

export type ManagerReviewPatch = {
  flagged_for_1on1?: boolean
  manager_score?: number | null
  clear_manager_score?: boolean
  manager_coaching_notes?: string
}

export async function updateManagerReview(
  sessionId: string,
  patch: ManagerReviewPatch,
  { token }: RequestOpts,
) {
  return authFetch(`/${sessionId}/manager-review`, token, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  }) as Promise<UnifiedSession>
}

export async function getCoachingContext(sessionId: string, { token }: RequestOpts) {
  return authFetch(`/${sessionId}/coaching-context`, token) as Promise<CoachingContext>
}

export async function listRepSessionsForAdmin(
  salesRepId: string,
  allSessions: UnifiedSession[],
): Promise<UnifiedSession[]> {
  return allSessions.filter((s) => s.sales_rep_id === salesRepId)
}
