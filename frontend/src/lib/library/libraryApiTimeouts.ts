/** Max wait for library Hatch API calls (prevents infinite loading spinners). */
export const LIBRARY_API_TIMEOUT_MS = 45_000

/** Course detail is heavier; allow a bit more once, then retry once on the client. */
export const LIBRARY_COURSE_DETAIL_TIMEOUT_MS = 60_000

/** DELETE can wait on DB cascades if generation was recently cancelled. */
export const LIBRARY_DELETE_TIMEOUT_MS = 120_000

/** LLM curriculum plan — up to 3 LLM calls when one-shot fails; queues behind a busy API + DB. */
export const LIBRARY_PLAN_OUTLINE_TIMEOUT_MS = 360_000

/** Starts async library job (draft reuse + DB writes can queue on a hot API). */
export const LIBRARY_COURSE_JOB_START_TIMEOUT_MS = 180_000

/** How many automatic retries after a timeout / transient network failure. */
export const LIBRARY_FETCH_RETRIES = 2
