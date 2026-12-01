'use client'

import { useEffect, useRef, useState } from 'react'
import { fetchLibraryCourseJob } from '@/lib/api/companyDna'
import { clearLibraryCourseJob, loadLibraryCourseJob } from '@/lib/library/libraryCourseGenerationJob'

/** Resume polling when user returns to Library after starting generation elsewhere. */
export function useResumeLibraryCourseJob(onCoursesChanged: () => void) {
  const [generatingCourseId, setGeneratingCourseId] = useState<string | null>(null)
  const [progressPct, setProgressPct] = useState(0)
  const started = useRef(false)

  useEffect(() => {
    const stored = loadLibraryCourseJob()
    if (!stored || started.current) return
    started.current = true
    setGeneratingCourseId(stored.courseId)

    let cancelled = false
    let delayMs = 4000
    const poll = async () => {
      const r = await fetchLibraryCourseJob(stored.jobId)
      if (cancelled) return
      if (!r.data) return
      setProgressPct(r.data.progress_pct ?? 0)
      if (r.data.status === 'complete' || r.data.status === 'failed') {
        clearLibraryCourseJob()
        setGeneratingCourseId(null)
        onCoursesChanged()
        window.dispatchEvent(
          new CustomEvent('library-course-generation-complete', {
            detail: {
              courseId: r.data.course_id,
              success:
                r.data.status === 'complete' &&
                (r.data.module_count ?? 0) > 0 &&
                (r.data.modules_with_lessons ?? 0) >= (r.data.module_count ?? 0),
            },
          }),
        )
        return
      }
      delayMs = Math.min(delayMs + 500, 12_000)
      window.setTimeout(poll, delayMs)
    }
    void poll()
    return () => {
      cancelled = true
    }
  }, [onCoursesChanged])

  return { generatingCourseId, progressPct }
}
