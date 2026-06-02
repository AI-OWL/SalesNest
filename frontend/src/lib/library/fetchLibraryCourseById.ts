import { authFetch, type AuthFetchResult } from '@/lib/api/authFetch'

const RETRY_DELAYS_MS = [0, 400, 900]

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Load a Hatch course for library detail / post-generation "Open course".
 * Tries the Next proxy (`/api/library/courses/*`) with short retries, then
 * falls back to the Python API (`/api/hatch/courses/*`) if the proxy 404s.
 */
export async function fetchLibraryCourseById<T = unknown>(
  courseId: string,
  init?: Parameters<typeof authFetch<T>>[1],
): Promise<AuthFetchResult<T>> {
  const id = courseId.trim()
  if (!id || id === 'undefined' || id === 'null') {
    return { data: null, error: 'Invalid course id', status: 0 }
  }

  const proxied = `/api/library/courses/${encodeURIComponent(id)}`
  const direct = `/api/hatch/courses/${encodeURIComponent(id)}`

  let last: AuthFetchResult<T> = { data: null, error: 'Course not found', status: 404 }

  for (let i = 0; i < RETRY_DELAYS_MS.length; i++) {
    if (RETRY_DELAYS_MS[i] > 0) await sleep(RETRY_DELAYS_MS[i])
    const res = await authFetch<T>(proxied, init)
    if (!res.error && res.data) return res
    last = res
    if (res.status !== 404) break
  }

  if (last.status === 404) {
    const fallback = await authFetch<T>(direct, init)
    if (!fallback.error && fallback.data) return fallback
    if (fallback.status !== 404) return fallback
    last = fallback
  }

  return last
}
