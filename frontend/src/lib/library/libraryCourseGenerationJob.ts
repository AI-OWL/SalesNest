/** Persist in-flight library course generation so Library can resume polling after navigation. */

const STORAGE_KEY = 'salesnest:library-course-generation-job'

export type StoredLibraryCourseJob = {
  jobId: string
  courseId: string
  startedAt: number
}

export function saveLibraryCourseJob(job: StoredLibraryCourseJob): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(job))
  } catch {
    /* ignore quota */
  }
}

export function loadLibraryCourseJob(): StoredLibraryCourseJob | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredLibraryCourseJob
    if (!parsed?.jobId || !parsed?.courseId) return null
    return parsed
  } catch {
    return null
  }
}

export function clearLibraryCourseJob(): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

/** Stop resume polling when the course row was deleted from the library. */
export function clearLibraryCourseJobForCourse(courseId: string): void {
  const stored = loadLibraryCourseJob()
  if (stored?.courseId === courseId.trim()) {
    clearLibraryCourseJob()
  }
}
