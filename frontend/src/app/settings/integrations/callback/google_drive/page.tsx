'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  getReturnToForOAuthState,
  isSafeInternalReturnPath,
} from '@/lib/crmOAuthReturnTo'

const PREFIX = 'workspace_oauth_return_to_'

function getWorkspaceReturnTo(state: string | null): string | null {
  if (typeof window === 'undefined' || !state) return null
  try {
    const raw = sessionStorage.getItem(`${PREFIX}${state}`)
    if (isSafeInternalReturnPath(raw)) return raw
  } catch {
    /* ignore */
  }
  return getReturnToForOAuthState(state)
}

function GoogleDriveCallbackHandler() {
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    const error = searchParams.get('error')

    if (error) {
      router.replace(
        `/companydna?workspace_error=${encodeURIComponent(error)}&provider=google_drive`,
      )
      return
    }

    if (!code || !state) {
      router.replace('/companydna?workspace_error=missing_code')
      return
    }

    const encodedCode = encodeURIComponent(code)
    const encodedState = encodeURIComponent(state)
    const returnTo = getWorkspaceReturnTo(state)
    const safeReturn = isSafeInternalReturnPath(returnTo) ? returnTo! : '/companydna'

    const sep = safeReturn.includes('?') ? '&' : '?'
    router.replace(
      `${safeReturn}${sep}workspace_callback=true&provider=google_drive&code=${encodedCode}&state=${encodedState}`,
    )
  }, [router, searchParams])

  return (
    <div className="text-center">
      <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-[color:var(--blue)]" />
      <p className="text-muted-foreground">Connecting Google Drive…</p>
    </div>
  )
}

export default function GoogleDriveCallbackPage() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Suspense
        fallback={
          <div className="text-center text-muted-foreground">Loading…</div>
        }
      >
        <GoogleDriveCallbackHandler />
      </Suspense>
    </div>
  )
}
