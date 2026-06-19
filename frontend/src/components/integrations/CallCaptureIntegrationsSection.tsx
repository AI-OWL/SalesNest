'use client'

import { useCallback, useMemo, useState } from 'react'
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
import { ManageCallCaptureModal } from '@/features/call-capture/components/ManageCallCaptureModal'
import { UpcomingMeetingsPanel } from '@/features/call-capture/components/UpcomingMeetingsPanel'
import { CALL_CAPTURE_LINK, FRIENDLY_PROVIDER_COPY } from '@/features/call-capture/labels'
import { INTEGRATIONS_TAB_GRID_CLASS } from '@/components/integrations/integrationsLayoutTokens'
import { callCaptureProviderMeta } from '@/features/call-capture/providerMeta'

const OAUTH_PROVIDERS = new Set<CallCaptureProviderId>(['google_meet', 'zoom', 'webex'])

const CALL_FEATURES = [
  { label: 'AI bot joins meetings', key: 'bot' as const },
  { label: 'Live transcript capture', key: 'transcript' as const },
  { label: 'Post-call coaching insights', key: 'insights' as const },
]

function formatLastCall(iso?: string | null) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const diffDays = Math.floor((Date.now() - date.getTime()) / 86_400_000)
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

type CallCaptureIntegrationsSectionProps = {
  providers?: CallCaptureProvider[]
  connections?: CallCaptureConnection[]
  onReload: () => Promise<void>
  oauthReturnPath?: string
  embedded?: boolean
}

export function CallCaptureIntegrationsSection({
  providers = [],
  connections = [],
  onReload,
  oauthReturnPath = '/settings/integrations',
  embedded = false,
}: CallCaptureIntegrationsSectionProps) {
  const { getToken } = useAuthStore()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [manageProviderId, setManageProviderId] = useState<CallCaptureProviderId | null>(null)
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0)

  const connectionByProvider = useMemo(() => {
    const map = new Map<string, CallCaptureConnection>()
    for (const c of connections ?? []) map.set(c.provider, c)
    return map
  }, [connections])

  const manageConnection = manageProviderId ? connectionByProvider.get(manageProviderId) : undefined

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
      setBusyId(provider)
      setError(null)
      try {
        await disconnectCallCapture(provider, { token })
        await onReload()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not disconnect')
        throw e
      } finally {
        setBusyId(null)
      }
    },
    [getToken, onReload],
  )

  const saveSettings = useCallback(
    async (provider: CallCaptureProviderId, settings: { autoJoinGoogleMeet?: boolean }) => {
      const token = await getToken()
      if (!token) return
      setError(null)
      try {
        if (provider === 'google_meet' && settings.autoJoinGoogleMeet != null) {
          await updateCallCaptureSettings(
            provider,
            { auto_join_google_meet: settings.autoJoinGoogleMeet },
            { token },
          )
        }
        await onReload()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not save settings')
        throw e
      }
    },
    [getToken, onReload],
  )

  const refreshStatus = useCallback(
    async (provider: CallCaptureProviderId) => {
      setBusyId(provider)
      setError(null)
      try {
        await onReload()
        if (provider === 'google_meet') {
          setCalendarRefreshKey((k) => k + 1)
        }
      } finally {
        setBusyId(null)
      }
    },
    [onReload],
  )

  const hasGoogleMeetLinked = connectionByProvider.get('google_meet')?.status === 'connected'

  const openManage = useCallback((providerId: CallCaptureProviderId) => {
    setManageProviderId(providerId)
  }, [])

  const items: IntegrationsSectionItem[] = useMemo(() => {
    return (providers ?? []).map((p) => {
      const meta = callCaptureProviderMeta(p.id)
      const friendly = FRIENDLY_PROVIDER_COPY[p.id]
      const conn = connectionByProvider.get(p.id)
      const linked = conn?.status === 'connected' || conn?.status === 'pending'
      const isSoon = p.phase === 'coming_soon'
      const busy = busyId === p.id
      const syncError = conn?.last_error ? String(conn.last_error).slice(0, 80) : null
      const autoJoinOn = Boolean(conn?.config?.auto_join_google_meet)

      const logo = {
        color: meta.logoColor,
        bg: meta.logoBg,
        border: meta.logoBorder,
      }

      const features = CALL_FEATURES.map((f) => ({
        label: f.label,
        unlocked: linked && !isSoon,
      }))

      if (isSoon) {
        return {
          id: p.id,
          title: meta.label,
          description: friendly?.tagline ?? p.description,
          initials: meta.initials,
          logo,
          accentColor: meta.iconWrap,
          status: 'coming_soon' as const,
          emptyHint: 'On the roadmap.',
        }
      }

      const status = linked
        ? syncError
          ? ('connected_warning' as const)
          : ('connected' as const)
        : ('disconnected' as const)

      const metaLine = linked
        ? syncError
          ? `Last call: ${formatLastCall(conn?.last_call_at)} · ${syncError}`
          : `Last call: ${formatLastCall(conn?.last_call_at)} · ${
              p.id === 'google_meet' && autoJoinOn ? 'Auto-join on' : 'Ready for calls'
            }`
        : `Last call: — · Not connected`

      return {
        id: p.id,
        title: meta.label,
        description: friendly?.tagline ?? p.description,
        initials: meta.initials,
        logo,
        accentColor: meta.iconWrap,
        status,
        meta: metaLine,
        features,
        emptyHint: 'Connect so our AI bot can join and capture your calls.',
        primaryAction: linked
          ? {
              label: busy ? 'Refreshing…' : 'Refresh status',
              onClick: () => void refreshStatus(p.id),
              disabled: busy,
              loading: busy,
              variant: syncError ? ('outline' as const) : ('default' as const),
            }
          : {
              label: busy
                ? 'Connecting…'
                : p.auth_method === 'oauth2'
                  ? '+ Connect'
                  : '+ Set up',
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
        onManage: linked ? () => openManage(p.id) : undefined,
      }
    })
  }, [
    providers,
    connectionByProvider,
    busyId,
    startOAuth,
    startProvision,
    refreshStatus,
    openManage,
  ])

  return (
    <>
      {error ? (
        <p className="mx-7 mb-4 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-[13px] text-red-400">
          {error}
        </p>
      ) : null}
      <IntegrationsSection
        heading={embedded ? undefined : 'Call connections'}
        subheading={embedded ? undefined : CALL_CAPTURE_LINK.pageSubtitle}
        items={items}
        gridLabel="Call providers"
        gridClassName={INTEGRATIONS_TAB_GRID_CLASS}
        embedded={embedded}
        className={embedded ? 'pb-6 pt-0' : 'border-t border-[color:var(--line)] pt-2 pb-6'}
        belowGrid={
          <div className="space-y-4">
            <UpcomingMeetingsPanel refreshKey={calendarRefreshKey} className="mx-7" />
            <ScheduleMeetingBot variant="integrations" />
            <p className="mx-7 text-[11px] leading-relaxed text-[color:var(--t3)]">
              {hasGoogleMeetLinked
                ? 'Upcoming meetings refresh when you sync Google Calendar or tap Refresh above. Enable auto-join in Google Meet settings to send the bot automatically.'
                : 'Connect Google Meet or Google Calendar to see upcoming meetings. Paste a link below for one-off capture.'}{' '}
              Call notes are stored securely and only shared when you release insights to your manager.
            </p>
          </div>
        }
      />
      {manageProviderId && manageConnection ? (
        <ManageCallCaptureModal
          key={`${manageProviderId}-${String(manageConnection.config?.auto_join_google_meet)}`}
          isOpen
          providerId={manageProviderId}
          connection={manageConnection}
          onClose={() => setManageProviderId(null)}
          onDisconnect={() => disconnect(manageProviderId)}
          onUpdateSettings={(settings) => saveSettings(manageProviderId, settings)}
        />
      ) : null}
    </>
  )
}
