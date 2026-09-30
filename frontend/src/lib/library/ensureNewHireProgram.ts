import { authFetch } from '@/lib/api/authFetch'
import { dedupeAsync } from '@/lib/async/inFlightDedupe'

export type NewHireContentStatus = {
  status: 'idle' | 'queued' | 'running' | 'complete' | 'failed'
  modulesDone: number
  modulesTotal: number
  percent: number
  error: string | null
}

function formatEnsureNewHireError(raw: string | null | undefined): string {
  const t = (raw || '').trim()
  if (!t) {
    return (
      "Generation didn't complete. This is on our side, not your setup. " +
      'Try again, and contact support if it keeps failing.'
    )
  }
  if (/complete Company Information|prefilled|dna first/i.test(t)) {
    return (
      'Company Information needs more content before we can build the standard Sales Ramp. ' +
      'Open Company Information, add your product and buyer context, then try again.'
    )
  }
  if (/rate limit|429/i.test(t)) {
    return 'Our AI provider is rate-limited. Wait a minute and try Generate course again.'
  }
  return t.length > 240 ? `${t.slice(0, 237)}…` : t
}

/** Create or refresh the org Sales Ramp (new-hire) Hatch course scaffolding from Company Information. */
export async function ensureNewHireProgram(opts?: {
  /** Wizard display name — applied on create / refresh instead of the slug title. */
  displayTitle?: string
  /**
   * When true (course wizard), always create a new course row so existing library
   * courses are not reused or renamed in place.
   */
  createNew?: boolean
}): Promise<{
  ok: boolean
  courseId: string | null
  contentQueued: boolean
  error: string | null
}> {
  const displayTitle = opts?.displayTitle?.trim() || undefined
  const createNew = Boolean(opts?.createNew)
  // create_new must not share the singleton ensure lock key (would collapse wizard creates).
  const dedupeKey = createNew
    ? `library:new-hire-program:create:${displayTitle ?? 'untitled'}`
    : 'library:new-hire-program:ensure'

  return dedupeAsync(dedupeKey, async () => {
    const body: Record<string, unknown> = {}
    if (displayTitle && displayTitle.length >= 2) body.display_title = displayTitle.slice(0, 255)
    if (createNew) body.create_new = true

    const res = await authFetch<{
      course_id?: string
      content_generation_status?: string
      modules_queued_for_generation?: number
    }>('/api/hatch/admin/new-hire-program/ensure', {
      method: 'POST',
      timeoutMs: 120_000,
      ...(Object.keys(body).length ? { body: JSON.stringify(body) } : {}),
    })
    const ok = !res.error && Boolean(res.data?.course_id)
    return {
      ok,
      courseId: res.data?.course_id ?? null,
      contentQueued:
        (res.data?.modules_queued_for_generation ?? 0) > 0 ||
        res.data?.content_generation_status === 'generating',
      error: ok ? null : formatEnsureNewHireError(res.error),
    }
  })
}

export async function pollNewHireContentStatus(): Promise<NewHireContentStatus> {
  const res = await authFetch<{
    status: string
    modules_done: number
    modules_total: number
    percent: number
    error?: string | null
  }>('/api/hatch/admin/new-hire-program/content-status')
  if (res.error || !res.data) {
    return { status: 'idle', modulesDone: 0, modulesTotal: 0, percent: 0, error: res.error ?? null }
  }
  const st = res.data.status
  const status =
    st === 'complete' || st === 'failed' || st === 'running' || st === 'queued'
      ? st
      : 'idle'
  return {
    status,
    modulesDone: res.data.modules_done,
    modulesTotal: res.data.modules_total,
    percent: res.data.percent,
    error: res.data.error ?? null,
  }
}

/** Wait for background new-hire lesson generation (first login / DNA sync). */
export async function waitForNewHireContent(opts?: {
  maxAttempts?: number
  intervalMs?: number
}): Promise<boolean> {
  const max = opts?.maxAttempts ?? 120
  const interval = opts?.intervalMs ?? 3000
  for (let i = 0; i < max; i++) {
    const st = await pollNewHireContentStatus()
    if (st.error) return false
    if (st.status === 'complete') return true
    if (st.status === 'failed') return false
    if (st.status === 'idle' && i > 2) return true
    await new Promise((r) => setTimeout(r, interval))
  }
  return false
}

/** Apply wizard course title after standard Sales Ramp scaffolding is created. */
export async function patchLibraryCourseTitle(
  courseId: string,
  title: string,
): Promise<{ ok: boolean; error: string | null }> {
  const trimmed = title.trim()
  if (trimmed.length < 2) return { ok: false, error: 'Title too short' }
  // Hatch course update is PUT (not PATCH).
  const res = await authFetch<{ id?: string }>(
    `/api/hatch/courses/${encodeURIComponent(courseId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ title: trimmed.slice(0, 255) }),
    },
  )
  return { ok: !res.error, error: res.error ?? null }
}
