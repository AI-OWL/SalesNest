import { authFetch, type AuthFetchResult } from '@/lib/api/authFetch'
import { LIBRARY_API_TIMEOUT_MS } from '@/lib/library/libraryApiTimeouts'

function pickCourseResult<T>(
  proxied: AuthFetchResult<T>,
  direct: AuthFetchResult<T>,
): AuthFetchResult<T> | null {
  if (!proxied.error && proxied.data) return proxied
  if (!direct.error && direct.data) return direct
  return null
}

/**
 * Load a Hatch course for library detail / post-generation "Open course".
 * Fetches proxy + direct API in parallel (whichever responds first wins).
 */
export async function fetchLibraryCourseById<T = unknown>(
  courseId: string,
  init?: Parameters<typeof authFetch<T>>[1],
): Promise<AuthFetchResult<T>> {
  const id = courseId.trim()
  if (!id || id === 'undefined' || id === 'null') {
    return { data: null, error: 'Invalid course id', status: 0 }
  }

  const opts = {
    ...init,
    timeoutMs: init?.timeoutMs ?? LIBRARY_API_TIMEOUT_MS,
  }

  const proxied = `/api/library/courses/${encodeURIComponent(id)}`
  const direct = `/api/hatch/courses/${encodeURIComponent(id)}`

  const [proxiedRes, directRes] = await Promise.all([
    authFetch<T>(proxied, opts),
    authFetch<T>(direct, opts),
  ])

  const hit = pickCourseResult(proxiedRes, directRes)
  if (hit) return hit

  const err =
    proxiedRes.error ||
    directRes.error ||
    (proxiedRes.status === 0 || directRes.status === 0
      ? 'Could not reach the server. Check your connection and try again.'
      : 'Course not found')
  return {
    data: null,
    error: err,
    status: proxiedRes.status || directRes.status || 404,
  }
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
    const res = await fetchLibraryCourseById<{ id: string }>(id)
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
