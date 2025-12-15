/**
 * Training Sessions React Hooks
 */
import { useState, useEffect } from 'react'
import { TrainingSession } from '@/types'
import { getTrainingSessions } from '../api'

interface UseTrainingSessionsOptions {
  userId?: string
  token?: string
}

export function useTrainingSessions(options: UseTrainingSessionsOptions = {}) {
  const { userId, token } = options
  const [sessions, setSessions] = useState<TrainingSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    async function fetchSessions() {
      if (!token) {
        setLoading(false)
        return
      }
      try {
        setLoading(true)
        const data = await getTrainingSessions(userId, { token })
        setSessions(data)
      } catch (err) {
        setError(err as Error)
      } finally {
        setLoading(false)
      }
    }

    fetchSessions()
  }, [userId, token])

  return { sessions, loading, error }
}
