'use client'

import { useEffect, useRef } from 'react'
import { invalidateTrainingDashboard } from './dashboardQuery'

/**
 * Invalidate the home training dashboard cache once per distinct (session, rounded overall score).
 * Prevents duplicate refetches when React re-renders or multiple paths surface the same scores.
 */
export function useInvalidateTrainingDashboardOnScores(
  sessionId: string | null | undefined,
  overallScore: number | null | undefined
) {
  const lastKeyRef = useRef<string>('')

  useEffect(() => {
    if (!sessionId) return
    if (overallScore == null || Number.isNaN(overallScore)) return
    const overall = Math.round(overallScore)
    const key = `${sessionId}:${overall}`
    if (lastKeyRef.current === key) return
    lastKeyRef.current = key
    void invalidateTrainingDashboard()
  }, [sessionId, overallScore])
}
