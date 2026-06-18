'use client'

import { useCallback, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import IntegrationsSection, { type IntegrationsSectionItem } from '@/components/ui/integrations-component'
import { ScheduleMeetingBot } from '@/components/call-capture/ScheduleMeetingBot'
import { useAuthStore } from '@/store/authStore'
import {
  disconnectCallCapture,
  getCallCaptureOAuthUrl,
  provisionCallCapture,
  saveCallCaptureOAuthReturn,
  updateCallCaptureSettings,
  type CallCaptureConnection,
  type CallCaptureProvider,
  type CallCaptureProviderId,
} from '@/features/call-capture/api'
import { CALL_CAPTURE_LINK, FRIENDLY_PROVIDER_COPY } from '@/features/call-capture/labels'
import { callCaptureProviderMeta } from '@/features/call-capture/providerMeta'
import { cn } from '@/lib/utils'

const OAUTH_PROVIDERS = new Set<CallCaptureProviderId>(['google_meet', 'zoom', 'webex'])

const CALL_FEATURES = [
  { label: 'AI bot joins meetings', key: 'bot' as const },
  { label: 'Live transcript capture', key: 'transcript' as const },
  { label: 'Post-call coaching insights', key: 'insights' as const },
]

function AutoJoinToggle({
  enabled,
  busy,
  disabled,
  onChange,
}: {
  enabled: boolean
  busy: boolean
  disabled: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <div
      className="flex shrink-0 flex-col items-end gap-1.5"
      role="group"
      aria-label={CALL_CAPTURE_LINK.autoJoinGoogleMeetLabel}
    >
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
          enabled
            ? 'bg-[color:color-mix(in_oklab,#30d158_14%,var(--s3))] text-[#30d158]'
            : 'bg-[color:var(--s3)] text-[color:var(--t3)]',
        )}
      >
        {busy ? <Loader2 className="size-3 animate-spin" aria-hidden /> : null}
        {enabled ? CALL_CAPTURE_LINK.autoJoinEnabled : CALL_CAPTURE_LINK.autoJoinDisabled}
      </span>
      <div className="inline-flex rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-1 shadow-inner">
        <button
          type="button"
          disabled={disabled || busy}
          aria-pressed={!enabled}
          onClick={() => {
            if (enabled) onChange(false)
          }}
          className={cn(
            'min-w-[4rem] rounded-lg px-3.5 py-2 text-[12px] font-semibold transition-all',
            !enabled
              ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line2)]'
              : 'text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t2)]',
            (disabled || busy) && 'cursor-not-allowed opacity-60',
          )}
        >
          Off
        </button>
        <button
          type="button"
          disabled={disabled || busy}
          aria-pressed={enabled}
          onClick={() => {
            if (!enabled) onChange(true)
          }}
          className={cn(
            'inline-flex min-w-[4rem] items-center justify-center rounded-lg px-3.5 py-2 text-[12px] font-semibold transition-all',
            enabled
              ? 'bg-[color:var(--blue)] text-white shadow-sm ring-1 ring-[color:color-mix(in_oklab,var(--blue)_45%,var(--line))]'
              : 'text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t2)]',
            (disabled || busy) && 'cursor-not-allowed opacity-60',
          )}
        >
          On
        </button>
      </div>
    </div>
  )
}

type CallCaptureIntegrationsSectionProps = {
  providers?: CallCaptureProvider[]
  connections?: CallCaptureConnection[]
  onReload: () => Promise<void>
  oauthReturnPath?: string
}

export function CallCaptureIntegrationsSection({
  providers = [],
  connections = [],
  onReload,
  oauthReturnPath = '/settings/integrations',
}: CallCaptureIntegrationsSectionProps) {
  const { getToken } = useAuthStore()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [autoJoinBusy, setAutoJoinBusy] = useState(false)

  const connectionByProvider = useMemo(() => {
    const map = new Map<string, CallCaptureConnection>()
    for (const c of connections ?? []) map.set(c.provider, c)
    return map
  }, [connections])

  const startOAuth = useCallback(
    async (provider: CallCaptureProviderId) => {
      const token = await getToken()
      if (!token) return
      setBusyId(provider)
      setError(null)
      try {
        const { url, state } = await getCallCaptureOAuthUrl(provider, { token })
        saveCallCaptureOAuthReturn(state, oauthReturnPath)
        window.location.href = url
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not start linking')
        setBusyId(null)
      }
    },
    [getToken, oauthReturnPath],
  )

  const startProvision = useCallback(
    async (provider: CallCaptureProviderId) => {
      const token = await getToken()
      if (!token) return
      setBusyId(provider)
      setError(null)
      try {
        await provisionCallCapture(provider, {}, { token })
        await onReload()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not link your number')
      } finally {
        setBusyId(null)
      }
    },
    [getToken, onReload],
  )

  const disconnect = useCallback(
    async (provider: CallCaptureProviderId) => {
      const token = await getToken()
      if (!token) return
      if (!window.confirm('Disconnect this call provider? You can reconnect anytime.')) return
      setBusyId(provider)
      setError(null)
      try {
        await disconnectCallCapture(provider, { token })
        await onReload()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not disconnect')
      } finally {
        setBusyId(null)
      }
    },
    [getToken, onReload],
  )

  const toggleAutoJoin = useCallback(
    async (enabled: boolean) => {
      const token = await getToken()
      if (!token) return
      setAutoJoinBusy(true)
      setError(null)
      try {
        await updateCallCaptureSettings('google_meet', { auto_join_google_meet: enabled }, { token })
        await onReload()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not update auto-join setting')
      } finally {
        setAutoJoinBusy(false)
      }
    },
    [getToken, onReload],
  )

  const items: IntegrationsSectionItem[] = useMemo(() => {
    return (providers ?? []).map((p) => {
      const meta = callCaptureProviderMeta(p.id)
      const friendly = FRIENDLY_PROVIDER_COPY[p.id]
      const conn = connectionByProvider.get(p.id)
      const linked = conn?.status === 'connected' || conn?.status === 'pending'
      const isSoon = p.phase === 'coming_soon'
      const busy = busyId === p.id
      const syncError = conn?.last_error ? String(conn.last_error).slice(0, 120) : null

      const features = CALL_FEATURES.map((f) => ({
        label: f.label,
        unlocked: linked && !isSoon,
      }))

      if (isSoon) {
        return {
          id: p.id,
          title: meta.label,
          description: friendly?.tagline ?? p.description,
          initials: meta.label.slice(0, 2).toUpperCase(),
          logo: {
            color: 'var(--t2)',
            bg: 'var(--s3)',
            border: 'var(--line2)',
          },
          icon: meta.icon,
          accentColor: meta.iconWrap,
          status: 'coming_soon' as const,
          emptyHint: 'On the roadmap.',
        }
      }

      const status = linked ? ('connected' as const) : ('disconnected' as const)
      const autoJoinOn = Boolean(conn?.config?.auto_join_google_meet)
      const metaLine = linked
        ? syncError
          ? `Connected · ${syncError}`
          : p.id === 'google_meet' && autoJoinOn
            ? CALL_CAPTURE_LINK.autoJoinEnabled
            : conn?.last_call_at
              ? `Connected · Last call ${new Date(conn.last_call_at).toLocaleDateString()}`
              : 'Connected · Ready for calls'
        : 'Not connected'

      const googleMeetExtra =
        p.id === 'google_meet' && linked ? (
          <div
            className={cn(
              'rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-3',
              autoJoinBusy && 'opacity-70',
            )}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-[12px] font-medium text-[color:var(--t1)]">
                  {CALL_CAPTURE_LINK.autoJoinGoogleMeetLabel}
                </p>
                <p className="text-[11px] leading-relaxed text-[color:var(--t3)]">
                  {CALL_CAPTURE_LINK.autoJoinGoogleMeetHint}
                </p>
              </div>
              <AutoJoinToggle
                enabled={autoJoinOn}
                busy={autoJoinBusy}
                disabled={busy}
                onChange={(next) => void toggleAutoJoin(next)}
              />
            </div>
          </div>
        ) : undefined

      return {
        id: p.id,
        title: meta.label,
        description: friendly?.tagline ?? p.description,
        initials: meta.label.slice(0, 2).toUpperCase(),
        logo: {
          color: 'var(--t1)',
          bg: 'var(--s3)',
          border: 'var(--line2)',
        },
        icon: meta.icon,
        accentColor: meta.iconWrap,
        status,
        meta: metaLine,
        features,
        extra: googleMeetExtra,
        emptyHint: 'Link your account so our AI can join and capture calls.',
        primaryAction: linked
          ? undefined
          : {
              label: busy
                ? 'Connecting…'
                : p.auth_method === 'oauth2'
                  ? 'Connect'
                  : 'Set up',
              onClick: () => {
                if (p.auth_method === 'oauth2' && OAUTH_PROVIDERS.has(p.id)) {
                  void startOAuth(p.id)
                } else if (p.auth_method !== 'oauth2') {
                  void startProvision(p.id)
                }
              },
              disabled: busy || (p.auth_method === 'oauth2' && !OAUTH_PROVIDERS.has(p.id)),
              loading: busy,
              variant: 'default' as const,
            },
        secondaryAction: linked
          ? {
              label: busy ? 'Disconnecting…' : 'Disconnect',
              onClick: () => void disconnect(p.id),
              disabled: busy,
              loading: busy,
              variant: 'outline' as const,
            }
          : undefined,
      }
    })
  }, [providers, connectionByProvider, busyId, autoJoinBusy, startOAuth, startProvision, disconnect, toggleAutoJoin])

  return (
    <>
      {error ? (
        <p className="mx-7 mb-4 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-[13px] text-red-400">
          {error}
        </p>
      ) : null}
      <IntegrationsSection
        heading="Call connections"
        subheading={CALL_CAPTURE_LINK.pageSubtitle}
        items={items}
        gridLabel=""
        className="border-t border-[color:var(--line)] pt-2 pb-6"
        belowGrid={
          <div className="space-y-3">
            <ScheduleMeetingBot variant="integrations" />
            <p className="text-[11px] leading-relaxed text-[color:var(--t3)]">
              Turn on auto-join for Google Meet, or paste a link below for one-off meetings. Call notes
              are stored securely and only shared when you release insights to your manager.
            </p>
          </div>
        }
      />
    </>
  )
}
