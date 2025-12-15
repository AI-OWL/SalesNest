/**
 * Training Sessions API Client
 */
import { TrainingSession, CreateTrainingSessionInput, DetailedSessionScore, PracticeSessionDetail } from '@/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

interface ApiOptions {
  token?: string
}

export async function getTrainingSessions(
  userId?: string,
  options: ApiOptions = {}
): Promise<TrainingSession[]> {
  const url = userId
    ? `${API_URL}/api/training/sessions?user_id=${userId}`
    : `${API_URL}/api/training/sessions`

  const headers: Record<string, string> = {}
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`
  }

  const response = await fetch(url, { headers })
  if (!response.ok) {
    throw new Error('Failed to fetch training sessions')
  }
  return response.json()
}

export async function getTrainingSession(
  id: string,
  options: ApiOptions = {}
): Promise<TrainingSession> {
  const headers: Record<string, string> = {}
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`
  }

  const response = await fetch(`${API_URL}/api/training/sessions/${id}`, { headers })
  if (!response.ok) {
    throw new Error('Failed to fetch training session')
  }
  return response.json()
}

export async function createTrainingSession(
  data: CreateTrainingSessionInput,
  options: ApiOptions = {}
): Promise<TrainingSession> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`
  }

  const response = await fetch(`${API_URL}/api/training/sessions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(data),
  })
  if (!response.ok) {
    throw new Error('Failed to create training session')
  }
  return response.json()
}

export async function completeTrainingSession(
  id: string,
  options: ApiOptions = {}
): Promise<void> {
  const headers: Record<string, string> = {}
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`
  }

  const response = await fetch(`${API_URL}/api/training/sessions/${id}/complete`, {
    method: 'POST',
    headers,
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
  options: ApiOptions = {}
): Promise<DetailedSessionScore> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`
  }

  const response = await fetch(`${API_URL}/api/scoring/sessions/${sessionId}/score`, {
    method: 'POST',
    headers,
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
  options: ApiOptions = {}
): Promise<DetailedSessionScore | null> {
  const headers: Record<string, string> = {}
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`
  }

  const response = await fetch(`${API_URL}/api/scoring/sessions/${sessionId}/scores`, {
    headers,
  })

  if (response.status === 404) {
    return null
  }

  if (!response.ok) {
    throw new Error('Failed to fetch session scores')
  }

  return response.json()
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
  options: ApiOptions = {}
): Promise<PracticeGrade[]> {
  const headers: Record<string, string> = {}
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`
  }

  const response = await fetch(`${API_URL}/api/scoring/leads/${leadId}/practice-grades`, {
    headers,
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
  options: ApiOptions = {}
): Promise<PracticeSessionDetail> {
  const headers: Record<string, string> = {}
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`
  }

  const response = await fetch(`${API_URL}/api/scoring/sessions/${sessionId}/detail`, {
    headers,
  })

  if (!response.ok) {
    throw new Error('Failed to fetch session details')
  }

  return response.json()
}
