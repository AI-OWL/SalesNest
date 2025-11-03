/**
 * Training Sessions API Client
 */
import { TrainingSession, CreateTrainingSessionInput } from '@/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export async function getTrainingSessions(userId?: string): Promise<TrainingSession[]> {
  const url = userId
    ? `${API_URL}/api/training/sessions?user_id=${userId}`
    : `${API_URL}/api/training/sessions`

  const response = await fetch(url)
  if (!response.ok) {
    throw new Error('Failed to fetch training sessions')
  }
  return response.json()
}

export async function getTrainingSession(id: string): Promise<TrainingSession> {
  const response = await fetch(`${API_URL}/api/training/sessions/${id}`)
  if (!response.ok) {
    throw new Error('Failed to fetch training session')
  }
  return response.json()
}

export async function createTrainingSession(
  data: CreateTrainingSessionInput
): Promise<TrainingSession> {
  const response = await fetch(`${API_URL}/api/training/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
  if (!response.ok) {
    throw new Error('Failed to create training session')
  }
  return response.json()
}

export async function completeTrainingSession(id: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/training/sessions/${id}/complete`, {
    method: 'POST',
  })
  if (!response.ok) {
    throw new Error('Failed to complete training session')
  }
}
