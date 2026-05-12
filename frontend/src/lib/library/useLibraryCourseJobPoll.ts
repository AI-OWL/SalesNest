'use client'

import { useEffect, useRef } from 'react'
import { fetchLibraryCourseJob } from '@/lib/api/companyDna'
import type { LibraryCourseJobStatusWire } from '@/types/companyDna'

export function useLibraryCourseJobPoll(
  jobId: string | null,
  active: boolean,
  onTick: (j: LibraryCourseJobStatusWire) => void,
  onComplete: (courseId: string, moduleCount: number) => void,
  onFailed: (message?: string) => void,
) {
  const onTickRef = useRef(onTick)
  const onCompleteRef = useRef(onComplete)
  const onFailedRef = useRef(onFailed)
  onTickRef.current = onTick
  onCompleteRef.current = onComplete
  onFailedRef.current = onFailed

  useEffect(() => {
    if (!jobId || !active) return
    let cancelled = false
    let intervalId: ReturnType<typeof setInterval> | null = null

    const stop = () => {
      if (intervalId != null) {
        clearInterval(intervalId)
        intervalId = null
      }
    }

    const poll = async () => {
      const r = await fetchLibraryCourseJob(jobId)
      if (cancelled) return
      if (r.error || !r.data) return
      const j = r.data
      onTickRef.current(j)
      if (j.status === 'complete' && j.course_id) {
        stop()
        onCompleteRef.current(j.course_id, j.module_count ?? 0)
        return
      }
      if (j.status === 'failed') {
        stop()
        onFailedRef.current(j.error ?? undefined)
      }
    }

    void poll()
    intervalId = setInterval(poll, 1400)
    return () => {
      cancelled = true
      stop()
    }
  }, [jobId, active])
}
