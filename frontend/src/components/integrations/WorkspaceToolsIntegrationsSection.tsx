'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Loader2, RefreshCw } from 'lucide-react'
import IntegrationsSection, { type IntegrationsSectionItem } from '@/components/ui/integrations-component'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useWorkspaceStore } from '@/features/workspace/workspaceStore'
import {
  workspaceSettingsCatalog,
  type WorkspaceProviderId,
} from '@/features/workspace/api'
import {
  formatWorkspaceSyncTime,
  resolveWorkspaceLiveStatus,
  sanitizeWorkspaceError,
  workspaceProviderMeta,
  workspaceStatusLabel,
} from '@/features/workspace/workspaceProviderMeta'
import { WorkspaceSyncResultModal } from '@/components/integrations/WorkspaceSyncResultModal'
import { ConfirmModal } from '@/components/shared/ConfirmModal'
import type { WorkspaceSyncOutcome } from '@/features/workspace/api'
import { Button } from '@/components/ui/button'

type WorkspaceToolsIntegrationsSectionProps = {
  returnTo?: string | null
  variant?: 'default' | 'onboarding'
  subheading?: string
  /** Sales rep view — only their own connections; never org/admin state. */
  repView?: boolean
}

export function WorkspaceToolsIntegrationsSection({
  returnTo,
  variant = 'default',
  subheading,
  repView = false,
}: WorkspaceToolsIntegrationsSectionProps) {
  const isOnboarding = variant === 'onboarding'
  const { getToken, user } = useAuthStore()
  const {
    providers,
    connections,
    loading,
    providersLoaded,
    connecting,
    syncing,
    connectionsLoaded,
    fetchConnections,
    initialize,
    startOAuth,
    syncNow,
    disconnect,
  } = useWorkspaceStore()

  const [busy, setBusy] = useState<string | null>(null)
  const [syncAllBusy, setSyncAllBusy] = useState(false)
  const [disconnecting, setDisconnecting] = useState<string | null>(null)
  const [syncModalOpen, setSyncModalOpen] = useState(false)
  const [syncModalProvider, setSyncModalProvider] = useState<WorkspaceProviderId | null>(null)
  const [syncResult, setSyncResult] = useState<WorkspaceSyncOutcome | null>(null)
  const [disconnectTarget, setDisconnectTarget] = useState<WorkspaceProviderId | null>(null)
  const [syncAllSummary, setSyncAllSummary] = useState<string | null>(null)

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    await initialize(token, {
      force: !connectionsLoaded,
      repView: repView || isOnboarding,
      ownerId: user?.id,
    })
  }, [getToken, initialize, repView, isOnboarding, user?.id, connectionsLoaded])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (
      connecting &&
      connections.some(
        (c) => c.provider === connecting && (c.status === 'connected' || c.status === 'error'),
      )
    ) {
      useWorkspaceStore.setState({ connecting: null })
    }
  }, [connecting, connections])

  const oauthReturnTo = useMemo(() => {
    if (returnTo && returnTo.startsWith('/')) {
      return returnTo
    }
    return '/settings/integrations'
  }, [returnTo])

  const connectedList = useMemo(
    () =>
      connections.filter(
        (c) => c.status === 'connected' || c.status === 'error',
      ),
    [connections],
  )

  const syncAllConnected = useCallback(async () => {
    if (!connectedList.length || syncAllBusy) return
    const token = await getToken()
    if (!token) return
    setSyncAllBusy(true)
    setSyncAllSummary(null)
    let ok = 0
    let failed = 0
    try {
      for (const conn of connectedList) {
        try {
          await syncNow(conn.provider, token)
          ok += 1
        } catch {
          failed += 1
        }
      }
      await fetchConnections(token, { force: true, ownerId: user?.id })
      setSyncAllSummary(
        failed > 0
          ? `Synced ${ok} of ${connectedList.length}. ${failed} need attention.`
          : `Synced all ${ok} connected app${ok === 1 ? '' : 's'}.`,
      )
    } finally {
      setSyncAllBusy(false)
    }
  }, [connectedList, syncAllBusy, getToken, syncNow, fetchConnections, user?.id])

  const items: IntegrationsSectionItem[] = useMemo(() => {
    const byId = new Map(providers.map((p) => [p.id, p]))
    for (const id of workspaceSettingsCatalog(repView || isOnboarding)) {
      if (!byId.has(id)) {
        const meta = workspaceProviderMeta(id)
        byId.set(id, {
          id,
          name: meta.label,
          description: meta.defaultDescription,
          auth_type: id === 'followupboss' ? 'api_key' : 'oauth2',
          sync_modes: ['hybrid'],
        })
      }
    }
    // Ensure every live connection appears even if providers list is incomplete.
    for (const c of connections) {
      if (!byId.has(c.provider)) {
        const meta = workspaceProviderMeta(c.provider)
        byId.set(c.provider, {
          id: c.provider,
          name: meta.label,
          description: meta.defaultDescription,
          auth_type: 'oauth2',
          sync_modes: ['hybrid'],
        })
      }
    }
    const list =
      byId.size > 0
        ? [...byId.values()]
        : [
            {
              id: 'google_drive' as const,
              name: 'Google Drive',
              description: workspaceProviderMeta('google_drive').defaultDescription,
              auth_type: 'oauth2',
              sync_modes: ['hybrid' as const],
            },
          ]

    const mapped = list.map((p) => {
      const conn = connections.find((c) => c.provider === p.id)
      const isRepFlow = repView || isOnboarding
      const linked = isRepFlow
        ? conn?.status === 'connected'
        : conn?.status === 'connected' || conn?.status === 'error'
      const connectionsReady = connectionsLoaded || connections.length > 0
      const liveStatus = linked && conn ? resolveWorkspaceLiveStatus(conn) : 'disconnected'
      const meta = workspaceProviderMeta(p.id, p.name)
      const isConnecting = connecting === p.id
      const isSyncing = syncing === p.id || busy === p.id
      const isDisconnecting = disconnecting === p.id

      const statusMap = {
        live: 'connected' as const,
        syncing: 'connected' as const,
        needs_attention: 'connected_warning' as const,
        disconnected: linked ? ('connected_warning' as const) : ('disconnected' as const),
      }

      const syncError = conn?.last_sync_error ? sanitizeWorkspaceError(conn.last_sync_error) : null
      const syncDetail = conn?.last_sync_at
        ? `Last sync ${formatWorkspaceSyncTime(conn.last_sync_at)}`
        : 'Not synced yet'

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
        status: !connectionsReady && !linked && !isConnecting
          ? ('checking' as const)
          : statusMap[liveStatus],
        meta: linked
          ? isRepFlow
            ? 'Connected'
            : syncError
              ? `${workspaceStatusLabel(liveStatus)} · ${syncError}`
              : `${workspaceStatusLabel(liveStatus)} · ${syncDetail}`
          : !connectionsReady && !isConnecting
            ? 'Checking connection…'
            : 'Not connected',
        primaryAction:
          isOnboarding
            ? {
                label: isConnecting ? 'Connecting…' : linked ? 'Connected' : 'Connect',
                onClick: () => {
                  if (linked || isConnecting) return
                  void (async () => {
                    const token = await getToken()
                    if (!token) return
                    await startOAuth(p.id as WorkspaceProviderId, token, oauthReturnTo)
                  })()
                },
                disabled: isConnecting || linked,
                loading: isConnecting,
                variant: linked ? ('outline' as const) : ('default' as const),
              }
            : linked
              ? {
                  label: isSyncing ? 'Syncing…' : 'Sync now',
                  onClick: () => {
                    void (async () => {
                      const token = await getToken()
                      if (!token) return
                      setBusy(p.id)
                      try {
                        const result = await syncNow(p.id, token)
                        setSyncModalProvider(p.id as WorkspaceProviderId)
                        setSyncResult(result)
                        setSyncModalOpen(true)
                      } finally {
                        setBusy(null)
                      }
                    })()
                  },
                  disabled: isSyncing || isDisconnecting || syncAllBusy,
                  loading: isSyncing,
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
                  disabled: isConnecting || (!connectionsReady && !isConnecting),
                  loading: isConnecting,
                  variant: 'default' as const,
                },
        secondaryAction:
          isOnboarding || !linked
            ? undefined
            : {
                label: isDisconnecting ? 'Disconnecting…' : 'Disconnect',
                onClick: () => {
                  setDisconnectTarget(p.id as WorkspaceProviderId)
                },
                disabled: isSyncing || isDisconnecting || syncAllBusy,
                loading: isDisconnecting,
                variant: 'outline' as const,
              },
      }
    })

    // Connected first so Slack / Drive / etc. are obvious.
    return mapped.sort((a, b) => {
      const aConn = a.status === 'connected' || a.status === 'connected_warning' ? 0 : 1
      const bConn = b.status === 'connected' || b.status === 'connected_warning' ? 0 : 1
      return aConn - bConn
    })
  }, [
    providers,
    connections,
    connectionsLoaded,
    connecting,
    syncing,
    busy,
    syncAllBusy,
    disconnecting,
    getToken,
    syncNow,
    fetchConnections,
    startOAuth,
    oauthReturnTo,
    repView,
    isOnboarding,
    user?.id,
  ])

  if (loading && !providersLoaded && !connectionsLoaded) {
    return (
      <div
        className={cn(
          'flex items-center justify-center gap-2 py-12 text-sn-sm text-[color:var(--t2)]',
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
      <div id="integrations-workspace-heading" className="scroll-mt-24">
        {!isOnboarding && connectedList.length > 0 ? (
          <div className="mx-7 mb-6 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.06)] sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sn-sm font-semibold text-[color:var(--t1)]">
                  <CheckCircle2 className="size-4 shrink-0 text-[#30d158]" aria-hidden />
                  {connectedList.length} connected
                </p>
                <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
                  {connectedList
                    .map((c) => workspaceProviderMeta(c.provider).label)
                    .join(' · ')}
                </p>
                {syncAllSummary ? (
                  <p className="mt-1.5 text-sn-xs font-medium text-[color:var(--t2)]">{syncAllSummary}</p>
                ) : null}
              </div>
              <Button
                type="button"
                size="sm"
                className="shrink-0 gap-1.5 rounded-lg"
                disabled={syncAllBusy}
                onClick={() => void syncAllConnected()}
              >
                {syncAllBusy ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <RefreshCw className="size-3.5" aria-hidden />
                )}
                {syncAllBusy ? 'Syncing…' : 'Sync all'}
              </Button>
            </div>
          </div>
        ) : null}
        <IntegrationsSection
          heading={isOnboarding ? undefined : 'Workspace tools'}
          subheading={
            subheading ??
            (isOnboarding
              ? undefined
              : 'Connect Drive, Gmail, Slack, and more. Connected apps sync into Company Information.')
          }
          items={items}
          gridLabel={isOnboarding ? '' : 'Your apps'}
          gridClassName={
            isOnboarding
              ? 'grid-cols-2 gap-3 px-4 sm:grid-cols-3 sm:gap-3 sm:px-5 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-4'
              : 'sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-4'
          }
          compact={isOnboarding}
          compactTiles={isOnboarding}
          belowGrid={
            isOnboarding ? undefined : (
              <p className="pb-2 text-sn-xs text-[color:var(--t3)]">
                Use Sync all above to refresh every connected app at once, or Sync now on a single card.
              </p>
            )
          }
          className={isOnboarding ? 'pt-2' : 'border-t border-[color:var(--line)] pt-2'}
        />
      </div>
      {syncModalProvider ? (
        <WorkspaceSyncResultModal
          open={syncModalOpen}
          onClose={() => setSyncModalOpen(false)}
          provider={syncModalProvider}
          result={syncResult}
        />
      ) : null}
      <ConfirmModal
        open={disconnectTarget != null}
        onOpenChange={(open) => {
          if (!open) setDisconnectTarget(null)
        }}
        title={
          disconnectTarget
            ? `Disconnect ${workspaceProviderMeta(disconnectTarget).label}?`
            : 'Disconnect this integration?'
        }
        description="New updates stop until you connect again. You can reconnect anytime from Integrations."
        confirmLabel="Disconnect"
        cancelLabel="Keep connected"
        confirmVariant="destructive"
        onConfirm={() => {
          const provider = disconnectTarget
          if (!provider) return
          void (async () => {
            const token = await getToken()
            if (!token) return
            setDisconnecting(provider)
            try {
              await disconnect(provider, token)
              await fetchConnections(token, { force: true, ownerId: user?.id })
            } finally {
              setDisconnecting(null)
            }
          })()
        }}
      />
    </>
  )
}
