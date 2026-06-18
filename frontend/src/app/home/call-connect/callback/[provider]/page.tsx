'use client'

import { Suspense, useEffect, useRef } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import {
  completeCallCaptureOAuth,
  listCallCaptureConnections,
  type CallCaptureProviderId,
} from '@/features/call-capture/api'

const INTEGRATIONS_RETURN = '/settings/integrations'

function integrationsReturnQuery(params: Record<string, string>) {
  const qs = new URLSearchParams(params).toString()
  return `${INTEGRATIONS_RETURN}?${qs}`
}

const VALID = new Set<CallCaptureProviderId>(['google_meet', 'zoom', 'webex'])
const OAUTH_PROCESSED_PREFIX = 'call_capture_oauth_processed_'

function CallbackHandler() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const params = useParams()
  const { getToken } = useAuthStore()
  const providerParam = String(params.provider ?? '')
  const startedRef = useRef(false)

  useEffect(() => {
    const provider = VALID.has(providerParam as CallCaptureProviderId)
      ? (providerParam as CallCaptureProviderId)
      : null
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    const error = searchParams.get('error')

    if (error) {
      console.error('[call-capture] oauth provider error', {
        provider: providerParam,
        error,
        errorDescription: searchParams.get('error_description'),
      })
      router.replace(integrationsReturnQuery({ call_error: error }))
      return
    }

    if (!provider || !code || !state) {
      console.error('[call-capture] oauth callback missing params', {
        provider: providerParam,
        hasCode: Boolean(code),
        hasState: Boolean(state),
      })
      router.replace(integrationsReturnQuery({ call_error: 'missing_code' }))
      return
    }

    const dedupeKey = `${OAUTH_PROCESSED_PREFIX}${state}`
    if (sessionStorage.getItem(dedupeKey) || startedRef.current) {
      router.replace(integrationsReturnQuery({ call_connected: provider }))
      return
    }
    startedRef.current = true
    sessionStorage.setItem(dedupeKey, 'true')

    console.log('[call-capture] oauth redirect received', { provider, state })

    void (async () => {
      const token = await getToken()
      if (!token) {
        sessionStorage.removeItem(dedupeKey)
        router.replace(integrationsReturnQuery({ call_error: 'auth_required' }))
        return
      }

      console.log('[call-capture] completing oauth', { provider, state })
      try {
        await completeCallCaptureOAuth(provider, code, state, { token })
        console.log('[call-capture] oauth connected', { provider })
        router.replace(integrationsReturnQuery({ call_connected: provider }))
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Could not finish linking'
        if (message.includes('Invalid or expired OAuth state')) {
          try {
            const connRes = await listCallCaptureConnections({ token })
            const linked = connRes.connections.some(
              (c) =>
                c.provider === provider &&
                (c.status === 'connected' || c.status === 'pending'),
            )
            if (linked) {
              console.log('[call-capture] oauth already linked (duplicate callback)', {
                provider,
              })
              router.replace(integrationsReturnQuery({ call_connected: provider }))
              return
            }
          } catch {
            /* fall through */
          }
        }
        sessionStorage.removeItem(dedupeKey)
        console.error('[call-capture] oauth callback failed', { provider, state, error: e })
        router.replace(integrationsReturnQuery({ call_error: message }))
      }
    })()
  }, [router, searchParams, providerParam, getToken])

  return (
    <div className="text-center">
      <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-[color:var(--blue)]" />
      <p className="text-muted-foreground">Connecting your call provider…</p>
    </div>
  )
}

export default function CallCaptureCallbackPage() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <Suspense fallback={<div className="text-muted-foreground">Loading…</div>}>
        <CallbackHandler />
      </Suspense>
    </div>
  )
}
