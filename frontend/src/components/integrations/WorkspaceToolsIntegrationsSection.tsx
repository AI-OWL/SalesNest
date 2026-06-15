'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import IntegrationsSection, { type IntegrationsSectionItem } from '@/components/ui/integrations-component'
import { useAuthStore } from '@/store/authStore'
import { useWorkspaceStore } from '@/features/workspace/workspaceStore'
import type { WorkspaceProviderId } from '@/features/workspace/api'
import {
  formatWorkspaceSyncTime,
  resolveWorkspaceLiveStatus,
  sanitizeWorkspaceError,
  workspaceProviderMeta,
  workspaceStatusLabel,
} from '@/features/workspace/workspaceProviderMeta'
import { WorkspaceSyncResultModal } from '@/components/integrations/WorkspaceSyncResultModal'
import type { WorkspaceSyncOutcome } from '@/features/workspace/api'

type WorkspaceToolsIntegrationsSectionProps = {
  returnTo?: string | null
}

export function WorkspaceToolsIntegrationsSection({ returnTo }: WorkspaceToolsIntegrationsSectionProps) {
  const { getToken } = useAuthStore()
  const {
    providers,
    loading,
    connecting,
    fetchProviders,
    fetchConnections,
    startOAuth,
    syncNow,
    disconnect,
    getConnection,
  } = useWorkspaceStore()

  const [busy, setBusy] = useState<string | null>(null)
  const [disconnecting, setDisconnecting] = useState<string | null>(null)
  const [syncModalOpen, setSyncModalOpen] = useState(false)
  const [syncModalProvider, setSyncModalProvider] = useState<WorkspaceProviderId | null>(null)
  const [syncResult, setSyncResult] = useState<WorkspaceSyncOutcome | null>(null)

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    await Promise.all([fetchProviders(token), fetchConnections(token)])
  }, [getToken, fetchProviders, fetchConnections])

  useEffect(() => {
    void load()
  }, [load])

  const oauthReturnTo = useMemo(() => {
    if (returnTo && returnTo.startsWith('/')) {
      return returnTo
    }
    return '/settings/integrations'
  }, [returnTo])

  const items: IntegrationsSectionItem[] = useMemo(() => {
    const list = providers.length
      ? providers
      : [
          {
            id: 'google_drive' as const,
            name: 'Google Drive',
            description: workspaceProviderMeta('google_drive').defaultDescription,
            auth_type: 'oauth2',
            sync_modes: ['hybrid' as const],
          },
        ]

    return list.map((p) => {
      const conn = getConnection(p.id)
      const linked = conn?.status === 'connected' || conn?.status === 'error'
      const liveStatus = conn ? resolveWorkspaceLiveStatus(conn) : 'disconnected'
      const meta = workspaceProviderMeta(p.id, p.name)
      const isConnecting = connecting === p.id
      const isBusy = busy === p.id
      const isDisconnecting = disconnecting === p.id

      const statusMap = {
        live: 'connected' as const,
        syncing: 'connected' as const,
        needs_attention: 'connected_warning' as const,
        disconnected: linked ? ('connected_warning' as const) : ('disconnected' as const),
      }

      const syncError = conn?.last_sync_error ? sanitizeWorkspaceError(conn.last_sync_error) : null

      return {
        id: p.id,
        title: meta.label,
        description: p.description || meta.defaultDescription,
        initials: meta.label.slice(0, 2).toUpperCase(),
        logo: {
          color: 'var(--blue)',
          bg: 'color-mix(in oklab, var(--blue) 12%, var(--s3))',
          border: 'color-mix(in oklab, var(--blue) 25%, transparent)',
        },
        accentColor: meta.iconWrap,
        icon: meta.icon,
        status: statusMap[liveStatus],
        meta: linked
          ? syncError
            ? `${workspaceStatusLabel(liveStatus)} · ${syncError}`
            : `${workspaceStatusLabel(liveStatus)} · Last sync ${formatWorkspaceSyncTime(conn?.last_sync_at)}`
          : 'Not connected',
        primaryAction: linked
          ? {
              label: isBusy ? 'Syncing…' : 'Sync now',
              onClick: () => {
                void (async () => {
                  const token = await getToken()
                  if (!token) return
                  setBusy(p.id)
                  try {
                    const result = await syncNow(p.id, token)
                    await fetchConnections(token)
                    setSyncModalProvider(p.id as WorkspaceProviderId)
                    setSyncResult(result)
                    setSyncModalOpen(true)
                  } finally {
                    setBusy(null)
                  }
                })()
              },
              disabled: isBusy || isDisconnecting || liveStatus === 'syncing',
              loading: isBusy || liveStatus === 'syncing',
              variant: liveStatus === 'needs_attention' ? ('outline' as const) : ('default' as const),
            }
          : {
              label: isConnecting ? 'Connecting…' : 'Connect',
              onClick: () => {
                void (async () => {
                  const token = await getToken()
                  if (!token) return
                  await startOAuth(p.id as WorkspaceProviderId, token, oauthReturnTo)
                })()
              },
              disabled: isConnecting,
              loading: isConnecting,
              variant: 'default' as const,
            },
        secondaryAction: linked
          ? {
              label: isDisconnecting ? 'Disconnecting…' : 'Disconnect',
              onClick: () => {
                if (!window.confirm(`Disconnect ${meta.label}? You can reconnect anytime from Integrations.`)) {
                  return
                }
                void (async () => {
                  const token = await getToken()
                  if (!token) return
                  setDisconnecting(p.id)
                  try {
                    await disconnect(p.id as WorkspaceProviderId, token)
                    await fetchConnections(token)
                  } finally {
                    setDisconnecting(null)
                  }
                })()
              },
              disabled: isBusy || isDisconnecting,
              loading: isDisconnecting,
              variant: 'outline' as const,
            }
          : undefined,
      }
    })
  }, [
    providers,
    getConnection,
    connecting,
    busy,
    disconnecting,
    getToken,
    syncNow,
    disconnect,
    fetchConnections,
    startOAuth,
    oauthReturnTo,
  ])

  if (loading && !providers.length) {
    return (
      <div className="flex items-center gap-2 px-7 py-8 text-[13px] text-[color:var(--t2)]">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Loading workspace tools…
      </div>
    )
  }

  return (
    <>
      <IntegrationsSection
        heading="Workspace tools"
        subheading="Connect workspace tools and CRMs — Gmail, Slack, HubSpot, Salesforce, and more. Each app feeds structured data into the coaching pipeline."
        items={items}
        belowGrid={
          <p className="px-7 pb-2 text-[11px] text-[color:var(--t3)]">
            After connecting, data is structured and analyzed in parallel. Flagged issues notify admins for review.
          </p>
        }
        className="border-t border-[color:var(--line)] pt-2"
      />
      {syncModalProvider ? (
        <WorkspaceSyncResultModal
          open={syncModalOpen}
          onClose={() => setSyncModalOpen(false)}
          provider={syncModalProvider}
          result={syncResult}
        />
      ) : null}
    </>
  )
}
