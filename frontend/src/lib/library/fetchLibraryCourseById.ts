import { authFetch, type AuthFetchResult } from '@/lib/api/authFetch'
import {
  LIBRARY_COURSE_DETAIL_TIMEOUT_MS,
  LIBRARY_FETCH_RETRIES,
} from '@/lib/library/libraryApiTimeouts'

/**
 * Load a Hatch course for library detail / post-generation "Open course".
 * Calls Hatch directly — `/api/library/courses` is only a Next alias and is not
 * reached in production (ALB routes `/api/*` to the Python API).
 */
export async function fetchLibraryCourseById<T = unknown>(
  courseId: string,
  init?: Parameters<typeof authFetch<T>>[1],
): Promise<AuthFetchResult<T>> {
  const id = courseId.trim()
  if (!id || id === 'undefined' || id === 'null') {
    return { data: null, error: 'Invalid course id', status: 0 }
  }

  const timeoutMs = init?.timeoutMs ?? LIBRARY_COURSE_DETAIL_TIMEOUT_MS
  let last: AuthFetchResult<T> = { data: null, error: 'Could not load course', status: 0 }

  for (let attempt = 0; attempt < LIBRARY_FETCH_RETRIES; attempt++) {
    last = await authFetch<T>(`/api/hatch/courses/${encodeURIComponent(id)}`, {
      ...init,
      timeoutMs,
    })
    if (!last.error && last.data) return last
    // Do not retry auth / permission failures.
    if (last.status === 401 || last.status === 403 || last.status === 404) return last
    if (attempt < LIBRARY_FETCH_RETRIES - 1) {
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)))
    }
  }

  return last
}

/** Confirm a course id resolves in the current workspace before offering navigation. */
export async function verifyLibraryCourseExists(
  courseId: string,
  opts?: { retries?: number; retryDelayMs?: number },
): Promise<{ exists: boolean; error: string | null }> {
  const id = courseId.trim()
  if (!id || id === 'undefined' || id === 'null') {
    return { exists: false, error: 'Invalid course id' }
  }

  const retries = Math.max(1, opts?.retries ?? 4)
  const retryDelayMs = opts?.retryDelayMs ?? 900
  let lastError: string | null = null

  for (let attempt = 0; attempt < retries; attempt++) {
    const res = await authFetch<{ id: string }>(
      `/api/hatch/courses/${encodeURIComponent(id)}/exists`,
      { timeoutMs: 20_000 },
    )
    if (res.data?.id) return { exists: true, error: null }

    lastError =
      res.status === 403
        ? 'This course belongs to another workspace. Switch to the correct organization, or open it from the Library courses tab.'
        : res.error || 'Course not found in your library yet.'

    if (res.status === 403) break
    if (attempt < retries - 1) {
      await new Promise((r) => setTimeout(r, retryDelayMs * (attempt + 1)))
    }
  }

  return { exists: false, error: lastError }
}
