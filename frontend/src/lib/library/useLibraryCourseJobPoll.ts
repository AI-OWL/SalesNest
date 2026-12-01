'use client'

import { useEffect, useRef } from 'react'
import { fetchLibraryCourseJob } from '@/lib/api/companyDna'
import { clearLibraryCourseJob } from '@/lib/library/libraryCourseGenerationJob'
import { verifyLibraryCourseExists } from '@/lib/library/fetchLibraryCourseById'
import type { LibraryCourseJobStatusWire } from '@/types/companyDna'

/** Slower while step 4 runs — each poll hits DB; tight intervals starve content generation. */
const POLL_MS_MIN = 3500
const POLL_MS_MAX = 10_000

function isTransientNetworkError(error: string | null | undefined, status: number): boolean {
  if (status !== 0 || !error) return false
  return /failed to fetch|network|suspended|load failed|timed out|cancelled/i.test(error)
}

export function useLibraryCourseJobPoll(
  jobId: string | null,
  active: boolean,
  onTick: (j: LibraryCourseJobStatusWire) => void,
  onComplete: (j: LibraryCourseJobStatusWire) => void,
  onFailed: (message?: string) => void,
  onConnectionIssue?: (lost: boolean) => void,
) {
  const onTickRef = useRef(onTick)
  const onCompleteRef = useRef(onComplete)
  const onFailedRef = useRef(onFailed)
  const onConnectionIssueRef = useRef(onConnectionIssue)
  onTickRef.current = onTick
  onCompleteRef.current = onComplete
  onFailedRef.current = onFailed
  onConnectionIssueRef.current = onConnectionIssue

  useEffect(() => {
    if (!jobId || !active) return
    let cancelled = false
    let timeoutId: ReturnType<typeof setTimeout> | null = null
    let delayMs = POLL_MS_MIN
    let inFlight = false
    let networkFailStreak = 0

    const stop = () => {
      if (timeoutId != null) {
        clearTimeout(timeoutId)
        timeoutId = null
      }
    }

    const schedule = () => {
      if (cancelled || timeoutId != null) return
      timeoutId = setTimeout(() => {
        timeoutId = null
        void poll()
      }, delayMs)
      delayMs = Math.min(delayMs + 250, POLL_MS_MAX)
    }

    const poll = async () => {
      if (cancelled || inFlight) return
      inFlight = true
      try {
        const r = await fetchLibraryCourseJob(jobId)
        if (cancelled) return
        if (r.error || !r.data) {
          if (isTransientNetworkError(r.error, r.status)) {
            networkFailStreak += 1
            onConnectionIssueRef.current?.(networkFailStreak >= 2)
          }
          schedule()
          return
        }
        networkFailStreak = 0
        onConnectionIssueRef.current?.(false)
        const j = r.data
        onTickRef.current(j)

        if (j.status === 'complete' && j.course_id) {
          stop()
          clearLibraryCourseJob()
          const mc = j.module_count ?? 0
          const ml = j.modules_with_lessons ?? 0
          if (mc > 0 && ml === 0) {
            onFailedRef.current(
              j.content_warning ??
                j.error ??
                'Course outline was saved but no lesson content was generated. Open the course to generate lessons, or try again.',
            )
            return
          }
          const verified = await verifyLibraryCourseExists(j.course_id)
          if (!verified.exists) {
            onFailedRef.current(
              verified.error ??
                j.content_warning ??
                'Generation finished but the course is not in your library yet.',
            )
            return
          }
          onCompleteRef.current(j)
          return
        }

        if (j.status === 'failed') {
          stop()
          clearLibraryCourseJob()
          onFailedRef.current(j.error ?? j.content_warning ?? undefined)
          return
        }

        if (j.status === 'queued' || j.status === 'running') schedule()
      } finally {
        inFlight = false
      }
    }

    const onVisible = () => {
      if (document.visibilityState !== 'visible' || cancelled) return
      delayMs = POLL_MS_MIN
      stop()
      if (!inFlight) void poll()
    }

    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onVisible)

    void poll()
    return () => {
      cancelled = true
      stop()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onVisible)
      onConnectionIssueRef.current?.(false)
    }
  }, [jobId, active])
}
