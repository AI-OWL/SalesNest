import { redirect } from 'next/navigation'
import { isLocalMode } from '@/lib/auth/authMode'
import { createServerSupabase } from '@/lib/supabase/server'
import { libraryGetModules, libraryGetTracks } from '@/lib/library/libraryMockStore'
import type { LibraryCourse } from '@/types/module'

function normalizeRole(r: string | null | undefined): string {
  return String(r || 'salesrep').toLowerCase()
}

/**
 * Server-side role hints for /library (Supabase).
 * Does not send users to sign-in when the server has no session: the browser session
 * is enforced by `LibraryLayoutClient` + `ProtectedRoute`; RSC cannot refresh cookies
 * without middleware, so `getSession()` is often empty even when the client is signed in.
 */
export async function assertLibraryPageAccess() {
  if (isLocalMode) return

  const supabase = await createServerSupabase()
  if (!supabase) return

  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session?.user) return

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', session.user.id)
    .maybeSingle()

  const role = normalizeRole(profile?.role as string | undefined)
  if (role === 'salesrep') redirect('/workspace')
  if (!['owner', 'admin', 'manager'].includes(role)) redirect('/home')
}

export async function getLibraryPageData() {
  await assertLibraryPageAccess()
  return {
    modules: libraryGetModules(),
    tracks: libraryGetTracks(),
    /** Hatch-backed courses load on the client via {@link fetchHatchCoursesForLibrary}. */
    courses: [] as LibraryCourse[],
  }
}
