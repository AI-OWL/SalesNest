/** Max wait for library Hatch API calls (prevents infinite loading spinners). */
export const LIBRARY_API_TIMEOUT_MS = 45_000

/** Course detail is heavier; allow a bit more once, then retry once on the client. */
export const LIBRARY_COURSE_DETAIL_TIMEOUT_MS = 60_000

/** How many automatic retries after a timeout / transient network failure. */
export const LIBRARY_FETCH_RETRIES = 2
