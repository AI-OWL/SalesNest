'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  getProgress,
  type ProgressOverview,
} from '@/features/hatch-learning/api'

export function useLibraryCourseLearnProgress(courseId: string, enabled: boolean) {
  const [progress, setProgress] = useState<ProgressOverview | null>(null)
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!enabled || !courseId) {
      setProgress(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await getProgress({ courseId })
      if (res.status === 404) {
        setProgress(null)
        return
      }
      if (res.error) {
        setError(res.error)
        setProgress(null)
        return
      }
      setProgress(res.data ?? null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load progress')
      setProgress(null)
    } finally {
      setLoading(false)
    }
  }, [courseId, enabled])

  useEffect(() => {
    void reload()
  }, [reload])

  return {
    enrollmentId: progress?.enrollment_id ?? null,
    progress,
    progressModules: progress?.modules ?? [],
    loading,
    error,
    reload,
  }
}
