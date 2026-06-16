'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import IntegrationsSection, { type IntegrationsSectionItem } from '@/components/ui/integrations-component'
import { cn } from '@/lib/utils'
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
  variant?: 'default' | 'onboarding'
  subheading?: string
}

export function WorkspaceToolsIntegrationsSection({
  returnTo,
  variant = 'default',
  subheading,
}: WorkspaceToolsIntegrationsSectionProps) {
  const isOnboarding = variant === 'onboarding'
  const { getToken } = useAuthStore()
  const {
    providers,
    loading,
    providersLoaded,
    connecting,
    fetchConnections,
    initialize,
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
    await initialize(token)
  }, [getToken, initialize])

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
        primaryAction:
          isOnboarding && linked && liveStatus !== 'needs_attention'
            ? undefined
            : linked
              ? {
                  label: isBusy ? 'Syncing…' : 'Sync now',
                  onClick: () => {
                    void (async () => {
                      const token = await getToken()
                      if (!token) return
                      setBusy(p.id)
                      try {
                        const result = await syncNow(p.id, token)
                        await fetchConnections(token, { force: true })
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
        secondaryAction:
          isOnboarding || !linked
            ? undefined
            : {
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
                      await fetchConnections(token, { force: true })
                    } finally {
                      setDisconnecting(null)
                    }
                  })()
                },
                disabled: isBusy || isDisconnecting,
                loading: isDisconnecting,
                variant: 'outline' as const,
              },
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
    isOnboarding,
  ])

  if (loading && !providersLoaded) {
    return (
      <div
        className={cn(
          'flex items-center justify-center gap-2 py-12 text-[13px] text-[color:var(--t2)]',
          isOnboarding ? 'px-6' : 'px-7',
        )}
      >
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Loading workspace tools…
      </div>
    )
  }

  return (
    <>
      <IntegrationsSection
        heading={isOnboarding ? undefined : 'Workspace tools'}
        subheading={
          subheading ??
          (isOnboarding
            ? undefined
            : 'Connect workspace tools and CRMs — Gmail, Slack, HubSpot, Salesforce, and more. Each app feeds structured data into the coaching pipeline.')
        }
        items={items}
        gridLabel={isOnboarding ? '' : 'Workspace apps'}
        gridClassName={
          isOnboarding
            ? 'grid-cols-2 gap-3 px-4 sm:grid-cols-3 sm:gap-3 sm:px-5 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-4'
            : 'sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-4'
        }
        compact={isOnboarding}
        compactTiles={isOnboarding}
        belowGrid={
          isOnboarding ? undefined : (
            <p className="pb-2 text-[11px] text-[color:var(--t3)]">
              After connecting, data is structured and analyzed in parallel. Flagged issues notify admins for review.
            </p>
          )
        }
        className={isOnboarding ? 'pt-2' : 'border-t border-[color:var(--line)] pt-2'}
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
