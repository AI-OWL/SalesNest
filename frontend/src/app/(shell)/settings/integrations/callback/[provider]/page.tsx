'use client'

import { Suspense, useEffect } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import {
  getReturnToForOAuthState,
  isSafeInternalReturnPath,
} from '@/lib/crmOAuthReturnTo'
import { workspaceProviderMeta } from '@/features/workspace/workspaceProviderMeta'
import type { WorkspaceProviderId } from '@/features/workspace/api'

const PREFIX = 'workspace_oauth_return_to_'

const VALID_PROVIDERS = new Set<WorkspaceProviderId>([
  'google_drive',
  'google_gmail',
  'google_calendar',
  'google_chat',
  'slack',
  'outlook',
  'microsoft_teams',
  'hubspot',
  'salesforce',
])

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

function WorkspaceCallbackHandler() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const params = useParams()
  const providerParam = String(params.provider ?? '')

  useEffect(() => {
    const provider = VALID_PROVIDERS.has(providerParam as WorkspaceProviderId)
      ? (providerParam as WorkspaceProviderId)
      : null
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    const error = searchParams.get('error')
    const label = provider ? workspaceProviderMeta(provider).label : 'Workspace app'

    if (error) {
      router.replace(
        `/settings/integrations?workspace_error=${encodeURIComponent(error)}${provider ? `&provider=${provider}` : ''}`,
      )
      return
    }

    if (!provider || !code || !state) {
      router.replace('/settings/integrations?workspace_error=missing_code')
      return
    }

    const encodedCode = encodeURIComponent(code)
    const encodedState = encodeURIComponent(state)
    const returnTo = getWorkspaceReturnTo(state)
    const safeReturn = isSafeInternalReturnPath(returnTo) ? returnTo! : '/settings/integrations'

    const sep = safeReturn.includes('?') ? '&' : '?'
    router.replace(
      `${safeReturn}${sep}workspace_callback=true&provider=${provider}&code=${encodedCode}&state=${encodedState}`,
    )
  }, [router, searchParams, providerParam])

  const label = VALID_PROVIDERS.has(providerParam as WorkspaceProviderId)
    ? workspaceProviderMeta(providerParam).label
    : 'Workspace app'

  return (
    <div className="text-center">
      <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-[color:var(--blue)]" />
      <p className="text-muted-foreground">Connecting {label}…</p>
    </div>
  )
}

export default function WorkspaceProviderCallbackPage() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Suspense
        fallback={
          <div className="text-center text-muted-foreground">Loading…</div>
        }
      >
        <WorkspaceCallbackHandler />
      </Suspense>
    </div>
  )
}
