/**
 * Training Sessions API Client
 */
import { authFetch } from '@/lib/api/authFetch'
import type { GamificationSummary } from '@/features/gamification/api'
import { invalidateTrainingDashboard } from '@/features/training/dashboardQuery'
import { TrainingSession, CreateTrainingSessionInput, DetailedSessionScore, PracticeSessionDetail } from '@/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

/** Aggregated payload for home dashboard (one round-trip). */
export interface TrainingDashboardResponse {
  recent_sessions: Record<string, unknown>[]
  /** Null when summary failed — never treat missing/null as xp_total: 0. */
  gamification: GamificationSummary | null
  leaderboard_top?: Array<{
    user_id: string
    name: string
    xp_total: number
    rank: number
    streak_current?: number
    total_sessions?: number
  }>
}

export async function getTrainingDashboard(
  signal?: AbortSignal,
  options?: { view?: 'home' | 'full' },
): Promise<TrainingDashboardResponse> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 20_000)
  const onAbort = () => {
    clearTimeout(timeoutId)
    controller.abort()
  }
  signal?.addEventListener('abort', onAbort, { once: true })

  const view = options?.view ?? 'home'
  const path = view === 'home' ? '/api/training/dashboard?view=home' : '/api/training/dashboard'

  try {
    const result = await authFetch<TrainingDashboardResponse>(path, {
      signal: controller.signal,
      timeoutMs: 20_000,
    })
    if (result.error || !result.data) {
      throw new Error(result.error || 'Failed to load training dashboard')
    }
    return result.data
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener('abort', onAbort)
  }
}

interface ApiOptions {
  token: string
}

export async function getTrainingSessions(
  options: ApiOptions & { userId?: string }
): Promise<TrainingSession[]> {
  const { token, userId } = options
  const url = userId
    ? `${API_URL}/api/training/sessions?user_id=${userId}`
    : `${API_URL}/api/training/sessions`

  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    throw new Error('Failed to fetch training sessions')
  }
  return response.json()
}

export async function getTrainingSession(
  id: string,
  options: ApiOptions
): Promise<TrainingSession> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/training/sessions/${id}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    throw new Error('Failed to fetch training session')
  }
  return response.json()
}

export async function createTrainingSession(
  data: CreateTrainingSessionInput,
  options: ApiOptions
): Promise<TrainingSession> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/training/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  })
  if (!response.ok) {
    throw new Error('Failed to create training session')
  }
  const created = await response.json()
  void invalidateTrainingDashboard()
  return created
}

export async function completeTrainingSession(
  id: string,
  options: ApiOptions
): Promise<void> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/training/sessions/${id}/complete`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    throw new Error('Failed to complete training session')
  }
  void invalidateTrainingDashboard()
}

export async function abandonTrainingSession(
  id: string,
  options: ApiOptions
): Promise<void> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/training/sessions/${id}/abandon`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    throw new Error('Failed to abandon training session')
  }
  void invalidateTrainingDashboard()
}

/**
 * Score a completed training session using AI analysis.
 * This triggers transcript + audio analysis and returns detailed scores.
 */
export async function scoreSession(
  sessionId: string,
  options: ApiOptions
): Promise<DetailedSessionScore> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/scoring/sessions/${sessionId}/score`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Failed to score session' }))
    throw new Error(error.detail || 'Failed to score session')
  }

  const scores = await response.json()
  void invalidateTrainingDashboard()
  return scores
}

/**
 * Get existing scores for a session.
 */
export async function getSessionScores(
  sessionId: string,
  options: ApiOptions
): Promise<DetailedSessionScore | null> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/scoring/sessions/${sessionId}/scores`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    throw new Error('Failed to fetch session scores')
  }

  const data = await response.json()
  if (data?.status === 'ready' && data?.scores) {
    return data.scores
  }
  return null
}

export interface PracticeGrade {
  session_id: string
  persona_name: string
  scores: {
    tonality: number
    pacing: number
    objection_handling: number
    talk_listen_ratio: number
    overall: number
  }
  completed_at: string
  duration_seconds: number
}

/**
 * Get practice grades for a specific lead.
 */
export async function getPracticeGrades(
  leadId: string,
  options: ApiOptions
): Promise<PracticeGrade[]> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/scoring/leads/${leadId}/practice-grades`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    throw new Error('Failed to fetch practice grades')
  }

  return response.json()
}

/**
 * Get full details of a practice session including transcript and feedback.
 */
export async function getPracticeSessionDetail(
  sessionId: string,
  options: ApiOptions
): Promise<PracticeSessionDetail> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/scoring/sessions/${sessionId}/detail`, {
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    throw new Error('Failed to fetch session details')
  }

  return response.json()
}
