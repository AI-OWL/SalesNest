/**
 * Workspace coaching alerts API , admin review and course generation.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const BASE = `${API_BASE}/api/workspace/coaching-alerts`

export type CoachingAlert = {
  id: string
  organization_id: string
  status: 'pending' | 'approved' | 'dismissed' | 'course_generated'
  severity: string
  attention_type: string
  pattern_key: string
  title: string
  summary?: string | null
  suggested_focus?: string | null
  signal_count: number
  evidence: Array<{
    snippet?: string
    provider?: string
    channel?: string
    actor?: string
    profile_id?: string
    occurred_at?: string
    tags?: string[]
  }>
  affected_profile_ids: string[]
  providers: string[]
  course_id?: string | null
  generation_job_id?: string | null
  created_at: string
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

export async function listCoachingAlerts(
  { token }: RequestOpts,
  status: string = 'pending',
) {
  return authFetch(`?status=${encodeURIComponent(status)}`, token) as Promise<{
    alerts: CoachingAlert[]
  }>
}

export async function approveCoachingAlert(alertId: string, { token }: RequestOpts) {
  return authFetch(`/${alertId}/approve`, token, { method: 'POST' }) as Promise<CoachingAlert>
}

export async function dismissCoachingAlert(alertId: string, { token }: RequestOpts) {
  return authFetch(`/${alertId}/dismiss`, token, { method: 'POST' })
}

export async function generateCourseFromAlert(alertId: string, { token }: RequestOpts) {
  return authFetch(`/${alertId}/generate-course`, token, { method: 'POST' }) as Promise<{
    course_id: string
    job_id: string
    status: string
    message: string
  }>
}
