/**
 * Training Sessions API Client
 *
 * All functions require authentication token.
 * Uses centralized auth-aware fetch for consistent token handling.
 */
import { TrainingSession, CreateTrainingSessionInput, DetailedSessionScore, PracticeSessionDetail } from '@/types'
import { api, getAuthToken } from '@/lib/api'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

/**
 * Required options for all API calls
 */
interface ApiOptions {
  /** Authentication token - required for all calls */
  token: string
}

/**
 * Get all training sessions for a user
 */
export async function getTrainingSessions(
  options: ApiOptions & { userId?: string } = { token: '' }
): Promise<TrainingSession[]> {
  const { userId } = options
  const endpoint = userId
    ? `/api/training/sessions?user_id=${userId}`
    : `/api/training/sessions`

  const { data, error } = await api.get<TrainingSession[]>(endpoint)

  if (error) {
    throw new Error(error)
  }

  return data || []
}

/**
 * Get a specific training session by ID
 */
export async function getTrainingSession(
  id: string,
  options: ApiOptions
): Promise<TrainingSession> {
  const { data, error } = await api.get<TrainingSession>(`/api/training/sessions/${id}`)

  if (error) {
    throw new Error(error)
  }

  if (!data) {
    throw new Error('Training session not found')
  }

  return data
}

/**
 * Create a new training session
 */
export async function createTrainingSession(
  data: CreateTrainingSessionInput,
  options: ApiOptions
): Promise<TrainingSession> {
  const { data: result, error } = await api.post<TrainingSession>(
    '/api/training/sessions',
    data
  )

  if (error) {
    throw new Error(error)
  }

  if (!result) {
    throw new Error('Failed to create training session')
  }

  return result
}

/**
 * Mark a training session as completed
 */
export async function completeTrainingSession(
  id: string,
  options: ApiOptions
): Promise<void> {
  const { error } = await api.post(`/api/training/sessions/${id}/complete`)

  if (error) {
    throw new Error(error)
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
  const { data, error } = await api.post<DetailedSessionScore>(
    `/api/scoring/sessions/${sessionId}/score`
  )

  if (error) {
    throw new Error(error)
  }

  if (!data) {
    throw new Error('Failed to score session')
  }

  return data
}

/**
 * Get existing scores for a session.
 */
export async function getSessionScores(
  sessionId: string,
  options: ApiOptions
): Promise<DetailedSessionScore | null> {
  const { data, error, status } = await api.get<DetailedSessionScore>(
    `/api/scoring/sessions/${sessionId}/scores`
  )

  if (status === 404) {
    return null
  }

  if (error) {
    throw new Error(error)
  }

  return data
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
  const { data, error } = await api.get<PracticeGrade[]>(
    `/api/scoring/leads/${leadId}/practice-grades`
  )

  if (error) {
    throw new Error(error)
  }

  return data || []
}

/**
 * Get full details of a practice session including transcript and feedback.
 */
export async function getPracticeSessionDetail(
  sessionId: string,
  options: ApiOptions
): Promise<PracticeSessionDetail> {
  const { data, error } = await api.get<PracticeSessionDetail>(
    `/api/scoring/sessions/${sessionId}/detail`
  )

  if (error) {
    throw new Error(error)
  }

  if (!data) {
    throw new Error('Failed to fetch session details')
  }

  return data
}
