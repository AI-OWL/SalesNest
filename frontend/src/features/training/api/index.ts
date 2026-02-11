/**
 * Training Sessions API Client
 */
import { TrainingSession, CreateTrainingSessionInput, DetailedSessionScore, PracticeSessionDetail } from '@/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

/**
 * Pre-open PersonaPlex connection in the background so the next voice session starts with no delay.
 * Call after login or when user lands on app (e.g. home).
 */
export async function warmVoice(options: ApiOptions): Promise<void> {
  const { token } = options
  const response = await fetch(`${API_URL}/api/training/warm-voice`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
    },
  })
  if (!response.ok) {
    return // non-blocking; ignore errors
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
  return response.json()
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

  return response.json()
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
