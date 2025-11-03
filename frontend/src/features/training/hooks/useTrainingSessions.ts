/**
 * Training Sessions React Hooks
 */
import { useState, useEffect } from 'react'
import { TrainingSession } from '@/types'
import { getTrainingSessions } from '../api'

export function useTrainingSessions(userId?: string) {
  const [sessions, setSessions] = useState<TrainingSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    async function fetchSessions() {
      try {
        setLoading(true)
        const data = await getTrainingSessions(userId)
        setSessions(data)
      } catch (err) {
        setError(err as Error)
      } finally {
        setLoading(false)
      }
    }

    fetchSessions()
  }, [userId])

  return { sessions, loading, error }
}
