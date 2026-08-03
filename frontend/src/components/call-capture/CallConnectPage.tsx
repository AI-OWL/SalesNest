'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { CheckCircle2, Clock, Link2, Loader2, Phone, Video } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import {
  disconnectCallCapture,
  getCallCaptureOAuthUrl,
  listCallCaptureConnections,
  listCallCaptureProviders,
  provisionCallCapture,
  saveCallCaptureOAuthReturn,
  type CallCaptureConnection,
  type CallCaptureProvider,
  type CallCaptureProviderId,
} from '@/features/call-capture/api'
import { CALL_CAPTURE_LINK, FRIENDLY_PROVIDER_COPY } from '@/features/call-capture/labels'
import { callCaptureProviderMeta } from '@/features/call-capture/providerMeta'
import { ScheduleMeetingBot } from '@/components/call-capture/ScheduleMeetingBot'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const OAUTH_PROVIDERS = new Set<CallCaptureProviderId>(['google_meet', 'zoom', 'webex'])

const STEPS = [
  { title: 'Link your tools', body: 'Connect Google Meet, Zoom, Webex, or your phone.' },
  { title: 'Paste meeting link', body: 'Copy the Meet link and send our bot to join the call.' },
  { title: 'Review your call', body: 'After the call, read your AI coaching summary in Call coaching.' },
] as const

function ConnectionCard({
  title,
  tagline,
  connected,
  comingSoon,
  busy,
  onPrimary,
  primaryLabel,
  onDisconnect,
}: {
  title: string
  tagline: string
  connected: boolean
  comingSoon: boolean
  busy: boolean
  onPrimary?: () => void
  primaryLabel: string
  onDisconnect?: () => void
}) {
  return (
    <div
      className={cn(
        'flex flex-col justify-between gap-4 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] p-5',
        'transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line))]',
      )}
    >
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[15px] font-semibold text-[color:var(--t1)]">{title}</h3>
          {comingSoon ? (
            <span className="shrink-0 rounded-full bg-[color:var(--s3)] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
              Soon
            </span>
          ) : connected ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[color:color-mix(in_oklab,#30d158_12%,var(--s3))] px-2.5 py-0.5 text-[10px] font-semibold text-[#30d158]">
              <CheckCircle2 className="size-3" aria-hidden />
              Linked
            </span>
          ) : null}
        </div>
        <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{tagline}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {comingSoon ? (
          <Button variant="secondary" size="sm" disabled className="opacity-60">
            Coming soon
          </Button>
        ) : connected ? (
          <>
            <Button variant="secondary" size="sm" disabled className="opacity-80">
              Linked
            </Button>
            {onDisconnect ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={onDisconnect}
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : 'Unlink'}
              </Button>
            ) : null}
          </>
        ) : (
          <Button size="sm" disabled={busy || !onPrimary} onClick={onPrimary}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : primaryLabel}
          </Button>
        )}
      </div>
    </div>
  )
}

type CallConnectPageProps = {
  className?: string
  /** Hide page title when nested under Integrations. */
  embedded?: boolean
  /** OAuth return path after linking (default: integrations). */
  oauthReturnPath?: string
}

export function CallConnectPage({
  className,
  embedded = false,
  oauthReturnPath = '/settings/integrations',
}: CallConnectPageProps) {
  const searchParams = useSearchParams()
  const { getToken } = useAuthStore()
  const [providers, setProviders] = useState<CallCaptureProvider[]>([])
  const [connections, setConnections] = useState<CallCaptureConnection[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const connectionByProvider = useMemo(() => {
    const map = new Map<string, CallCaptureConnection>()
    for (const c of connections) map.set(c.provider, c)
    return map
  }, [connections])

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    setLoading(true)
    setError(null)
    try {
      const [provRes, connRes] = await Promise.all([
        listCallCaptureProviders({ token }),
        listCallCaptureConnections({ token }),
      ])
      setProviders(provRes.providers)
      setConnections(connRes.connections)
    } catch (e) {
      console.error('[call-capture] load failed', e)
      setError(e instanceof Error ? e.message : 'Could not load your connections')
    } finally {
      setLoading(false)
    }
  }, [getToken])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const urlError = searchParams.get('call_error') ?? searchParams.get('error')
    if (urlError) {
      console.error('[call-capture] oauth returned with error param', { error: urlError })
      setError(urlError)
    }
  }, [searchParams])

  useEffect(() => {
    const connected = searchParams.get('call_connected') ?? searchParams.get('connected')
    if (connected) {
      void load()
    }
  }, [searchParams, load])

  const startOAuth = async (provider: CallCaptureProviderId) => {
    const token = await getToken()
    if (!token) return
    setBusyId(provider)
    setError(null)
    try {
      console.log('[call-capture] starting oauth', { provider })
      const { url, state } = await getCallCaptureOAuthUrl(provider, { token })
      saveCallCaptureOAuthReturn(state, oauthReturnPath)
      window.location.href = url
    } catch (e) {
      console.error('[call-capture] oauth start failed', { provider, error: e })
      setError(e instanceof Error ? e.message : 'Could not start linking')
      setBusyId(null)
    }
  }

  const startProvision = async (provider: CallCaptureProviderId) => {
    const token = await getToken()
    if (!token) return
    setBusyId(provider)
    try {
      await provisionCallCapture(provider, {}, { token })
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not link your number')
    } finally {
      setBusyId(null)
    }
  }

  const disconnect = async (provider: CallCaptureProviderId) => {
    const token = await getToken()
    if (!token) return
    setBusyId(provider)
    try {
      await disconnectCallCapture(provider, { token })
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not unlink')
    } finally {
      setBusyId(null)
    }
  }

  const grouped = useMemo(() => {
    const video: CallCaptureProvider[] = []
    const phone: CallCaptureProvider[] = []
    for (const p of providers) {
      const group = FRIENDLY_PROVIDER_COPY[p.id]?.group ?? 'video'
      if (group === 'phone') phone.push(p)
      else video.push(p)
    }
    return { video, phone }
  }, [providers])

  const renderProvider = (p: CallCaptureProvider) => {
    const meta = callCaptureProviderMeta(p.id)
    const friendly = FRIENDLY_PROVIDER_COPY[p.id]
    const conn = connectionByProvider.get(p.id)
    const connected = conn?.status === 'connected' || conn?.status === 'pending'
    const isSoon = p.phase === 'coming_soon'
    const busy = busyId === p.id

    return (
      <ConnectionCard
        key={p.id}
        title={meta.label}
        tagline={friendly?.tagline ?? p.description}
        connected={connected}
        comingSoon={isSoon}
        busy={busy}
        primaryLabel={p.auth_method === 'oauth2' ? 'Link account' : 'Set up phone'}
        onPrimary={
          isSoon
            ? undefined
            : connected
              ? undefined
              : p.auth_method === 'oauth2'
                ? OAUTH_PROVIDERS.has(p.id)
                  ? () => void startOAuth(p.id)
                  : undefined
                : () => void startProvision(p.id)
        }
        onDisconnect={connected && !isSoon ? () => void disconnect(p.id) : undefined}
      />
    )
  }

  if (loading) {
    return (
      <div className={cn('flex items-center gap-2 text-[13px] text-[color:var(--t2)]', className)}>
        <Loader2 className="size-4 animate-spin" />
        Loading…
      </div>
    )
  }

  return (
    <div className={cn(embedded ? 'space-y-8' : 'space-y-10', className)}>
      {!embedded ? (
        <header className="space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] text-[color:var(--blue)]">
              <Link2 className="size-[18px]" aria-hidden />
            </span>
            <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--t1)]">
              {CALL_CAPTURE_LINK.pageTitle}
            </h1>
          </div>
          <p className="max-w-xl text-[14px] leading-relaxed text-[color:var(--t2)]">
            {CALL_CAPTURE_LINK.pageSubtitle}
          </p>
        </header>
      ) : null}

      {error ? (
        <p className="rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-[13px] text-red-400">
          {error}
        </p>
      ) : null}

      <section aria-label="How it works">
        <div className="grid gap-3 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <div
              key={step.title}
              className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-4"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
                Step {i + 1}
              </p>
              <p className="mt-1 text-[14px] font-medium text-[color:var(--t1)]">{step.title}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <ScheduleMeetingBot />

      {grouped.video.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Video className="size-4 text-[color:var(--t3)]" aria-hidden />
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
              Video meetings
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {grouped.video.map(renderProvider)}
          </div>
        </section>
      ) : null}

      {grouped.phone.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Phone className="size-4 text-[color:var(--t3)]" aria-hidden />
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
              Phone
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {grouped.phone.map(renderProvider)}
          </div>
        </section>
      ) : null}

      <p className="flex items-start gap-2 text-[12px] leading-relaxed text-[color:var(--t3)]">
        <Clock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Your connections are only for you , not shared with the whole company. Call notes are stored
        securely.
      </p>
    </div>
  )
}
