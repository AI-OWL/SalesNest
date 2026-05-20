import { authFetch } from '@/lib/api/authFetch'

/** Create or refresh the org Sales Ramp (new-hire) Hatch course from Company DNA. */
export async function ensureNewHireProgram(): Promise<boolean> {
  const res = await authFetch<{ course_id?: string }>(
    '/api/hatch/admin/new-hire-program/ensure',
    { method: 'POST', timeoutMs: 120_000 },
  )
  return !res.error && Boolean(res.data?.course_id)
}
