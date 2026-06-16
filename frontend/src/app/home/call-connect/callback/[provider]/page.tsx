'use client'

import { Suspense, useEffect } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { getCallCaptureOAuthReturn } from '@/features/call-capture/api'
import type { CallCaptureProviderId } from '@/features/call-capture/api'

const VALID = new Set<CallCaptureProviderId>([
  'google_meet',
  'zoom',
  'webex',
])

function CallbackHandler() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const params = useParams()
  const providerParam = String(params.provider ?? '')

  useEffect(() => {
    const provider = VALID.has(providerParam as CallCaptureProviderId)
      ? (providerParam as CallCaptureProviderId)
      : null
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    const error = searchParams.get('error')

    if (error) {
      router.replace(`/home/call-connect?error=${encodeURIComponent(error)}`)
      return
    }

    if (!provider || !code || !state) {
      router.replace('/home/call-connect?error=missing_code')
      return
    }

    const returnTo = getCallCaptureOAuthReturn(state)
    const sep = returnTo.includes('?') ? '&' : '?'
    router.replace(
      `${returnTo}${sep}call_capture_callback=true&provider=${provider}&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
    )
  }, [router, searchParams, providerParam])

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
