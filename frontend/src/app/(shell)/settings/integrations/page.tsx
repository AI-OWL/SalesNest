'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { samePortalHref } from '@/features/admin-portal/routes';
import { IntegrationsGate } from '@/features/revenue/IntegrationsGate';
import { CRMConnectFlowModal } from '@/features/crm/components/CRMConnectFlowModal'
import { CRMConnectGuideModal } from '@/features/crm/components/CRMConnectGuideModal'
import { resolveSyncTimelineDays } from '@/lib/crm/syncTimelineDays'
import { CRMSyncProgress } from '@/features/crm/components/CRMSyncProgress'
import { updateConnectionSettings } from '@/features/crm/api'
import { ManageCRMModal } from '@/features/crm/components/ManageCRMModal'
import { RequestIntegrationModal } from '@/features/crm/components/Requestintegrationmodal'
import { submitIntegrationRequest } from '@/features/crm/api'
import { useCRMStore } from '@/store/crmStore'
import { useAuthStore } from '@/store/authStore'
import type { CRMProvider } from '@/types'
import { buildIntegrationsPageData, filterComingSoonAgainstLive } from '@/lib/api/integrations'
import { WORKSPACE_CRM_PROVIDER_IDS } from '@/features/workspace/api'
import type { Integration } from '@/lib/types/integrations'
import IntegrationsSection, { type IntegrationsSectionItem } from '@/components/ui/integrations-component'
import { IntegrationsStatsStrip } from '@/components/integrations/IntegrationsStatsStrip'
import { PageHeader } from '@/components/ui/PageHeader'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react'
import { WorkspaceToolsIntegrationsSection } from '@/components/integrations/WorkspaceToolsIntegrationsSection'
import { useWorkspaceStore } from '@/features/workspace/workspaceStore'
import { isWorkspaceOAuthCallbackProvider, isWorkspaceOAuthProvider } from '@/features/workspace/api'

const CRM_OAUTH_PROVIDERS = new Set<CRMProvider>(['hubspot', 'salesforce', 'followupboss'])

const API_KEY_PROVIDERS = ['followupboss'] as const

function useToast() {
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3200)
  }, [])
  return { toast, showToast }
}

type SyncUiState = 'idle' | 'syncing' | 'done'

const workspaceCallbackClaimed = new Set<string>()

export default function IntegrationsPage() {
  return <IntegrationsGate classic={<ClassicIntegrations />} />
}

function ClassicIntegrations() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [fromPath, setFromPath] = useState<string | null>(null)
  const { getToken, role, user } = useAuthStore()
  const isSalesRep = role === 'salesrep'
  const { toast, showToast } = useToast()
  const completeWorkspaceOAuth = useWorkspaceStore((s) => s.completeOAuth)
  const workspaceConnections = useWorkspaceStore((s) => s.connections)
  const workspaceProviders = useWorkspaceStore((s) => s.providers)

  const {
    providers,
    connections,
    connecting,
    syncing: manualSyncingId,
    syncProgress,
    fetchProviders,
    fetchConnections,
    completeOAuthFlow,
    startOAuthFlow,
    connectAPIKey,
    startSync,
    disconnect,
  } = useCRMStore()

  const [showConnectFlow, setShowConnectFlow] = useState(false)
  const [connectFlowProvider, setConnectFlowProvider] = useState<CRMProvider | null>(null)
  const [showManageModal, setShowManageModal] = useState(false)
  const [showRequestModal, setShowRequestModal] = useState(false)
  const [guideIntegrationId, setGuideIntegrationId] = useState<string | null>(null)
  const [selectedProvider, setSelectedProvider] = useState<string | null>(null)
  const [isInitializing, setIsInitializing] = useState(true)
  const [isConnecting, setIsConnecting] = useState<string | null>(null)
  const [fubApiKey, setFubApiKey] = useState('')
  const [showFubInput, setShowFubInput] = useState(false)
  const [showFubKeyText, setShowFubKeyText] = useState(false)
  const [syncUiById, setSyncUiById] = useState<Record<string, SyncUiState>>({})
  const prevSyncingRef = useRef<string | null>(null)

  const pageData = useMemo(
    () =>
      buildIntegrationsPageData({
        providers,
        connections,
        connectingId: connecting ?? isConnecting,
        syncingId: manualSyncingId,
      }),
    [providers, connections, connecting, isConnecting, manualSyncingId],
  )

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      const from = params.get('from')
      if (from) setFromPath(from)
    }
  }, [])

  useEffect(() => {
    const prev = prevSyncingRef.current
    if (prev && !manualSyncingId) {
      setSyncUiById((s) => ({ ...s, [prev]: 'done' }))
      setTimeout(() => {
        setSyncUiById((s) => ({ ...s, [prev]: 'idle' }))
      }, 3000)
    }
    prevSyncingRef.current = manualSyncingId
  }, [manualSyncingId])

  useEffect(() => {
    const init = async () => {
      const token = await getToken()
      if (token) {
        if (isSalesRep) {
          await useWorkspaceStore.getState().initialize(token, {
            force: true,
            repView: true,
            ownerId: user?.id,
          })
        } else {
          await Promise.all([
            fetchProviders(token),
            fetchConnections(token),
            // Keep workspace tools (Drive, Gmail, Slack, …) in sync with Company Information.
            useWorkspaceStore.getState().initialize(token, { force: true, ownerId: user?.id }),
          ])
          const list = useCRMStore.getState().connections
          list.forEach((conn) => {
            if (conn.last_sync_at) {
              localStorage.setItem(`last_sync_${conn.provider}`, conn.last_sync_at)
            }
            localStorage.setItem(
              `last_deals_${conn.provider}`,
              String(conn.last_sync_deals_count || 0),
            )
          })
        }
      }
      setIsInitializing(false)
    }
    init()
  }, [getToken, fetchProviders, fetchConnections, isSalesRep, user?.id])

  useEffect(() => {
    if (searchParams.get('workspace_callback') !== 'true') return
    const provider = searchParams.get('provider')
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    if (!provider || !code || !state || !isWorkspaceOAuthCallbackProvider(provider)) return
    if (workspaceCallbackClaimed.has(code)) return
    workspaceCallbackClaimed.add(code)

    const fromQuery = searchParams.get('from')
    const cleanPath =
      fromQuery && fromQuery.startsWith('/')
        ? `/settings/integrations?from=${encodeURIComponent(fromQuery)}`
        : '/settings/integrations'

    void (async () => {
      const token = await getToken()
      if (!token) {
        workspaceCallbackClaimed.delete(code)
        return
      }
      try {
        await completeWorkspaceOAuth(provider, code, state, token)
        showToast('Workspace tool connected.', 'success')
        if (fromQuery && (fromQuery.startsWith('/companydna') || fromQuery.startsWith('/admin/knowledge'))) {
          router.replace(fromQuery)
          return
        }
        router.replace(samePortalHref(cleanPath))
      } catch (e) {
        console.error('[workspace] OAuth callback failed', { provider, error: e })
        showToast('Workspace connection failed.', 'error')
        router.replace(samePortalHref(cleanPath))
      }
    })()
  }, [
    searchParams,
    completeWorkspaceOAuth,
    getToken,
    showToast,
    router,
    isSalesRep,
  ])

  useEffect(() => {
    let busy = false
    const run = async () => {
      if (typeof window === 'undefined') return
      const params = new URLSearchParams(window.location.search)
      if (params.get('workspace_callback') === 'true') return
      let provider = params.get('provider') as CRMProvider | null
      const code = params.get('code')
      const state = params.get('state')
      if (code && state && !provider) {
        provider = localStorage.getItem('crm_oauth_provider') as CRMProvider | null
      }
      if (!provider || !code || !state || busy) return
      if (isWorkspaceOAuthProvider(provider)) return
      if (!CRM_OAUTH_PROVIDERS.has(provider)) return
      const key = `oauth_processed_${code}`
      if (sessionStorage.getItem(key)) return
      busy = true
      sessionStorage.setItem(key, 'true')
      const token = await getToken()
      if (token) {
        try {
          await completeOAuthFlow(provider, code, state, token)
          localStorage.removeItem('crm_oauth_provider')
          localStorage.removeItem('crm_oauth_state')

          const next = sessionStorage.getItem('sn_crm_oauth_next')
          if (next) {
            sessionStorage.removeItem('sn_crm_oauth_next')
            window.location.assign(next)
            busy = false
            return
          }

          window.history.replaceState({}, '', samePortalHref('/settings/integrations'))
          await fetchConnections(token)
          setConnectFlowProvider(provider)
          setShowConnectFlow(true)
        } catch (e) {
          console.error('OAuth callback failed:', e)
          sessionStorage.removeItem(key)
        }
      }
      busy = false
    }
    void run()
  }, [getToken, completeOAuthFlow, fetchConnections])

  const openManage = useCallback((providerId: string) => {
    setSelectedProvider(providerId)
    setShowManageModal(true)
  }, [])

  const openGuide = useCallback((integrationId: string) => {
    setGuideIntegrationId(integrationId)
  }, [])

  const handleConnect = useCallback(
    async (providerId: string) => {
      const token = await getToken()
      if (!token) return
      if (API_KEY_PROVIDERS.includes(providerId as (typeof API_KEY_PROVIDERS)[number])) {
        if (!showFubInput) {
          setShowFubInput(true)
          return
        }
        if (!fubApiKey.trim()) {
          showToast('Please enter your API key', 'error')
          return
        }
        setIsConnecting(providerId)
        try {
          await connectAPIKey(providerId as CRMProvider, fubApiKey.trim(), token)
          await fetchConnections(token)
          setFubApiKey('')
          setShowFubInput(false)
          setShowFubKeyText(false)
          setConnectFlowProvider(providerId as CRMProvider)
          setShowConnectFlow(true)
        } catch {
          showToast('Invalid API key — check Follow Up Boss admin settings', 'error')
        } finally {
          setIsConnecting(null)
        }
        return
      }
      setIsConnecting(providerId)
      try {
        await startOAuthFlow(providerId as CRMProvider, token)
      } catch {
        showToast(`Failed to connect ${providerId}`, 'error')
        setIsConnecting(null)
      }
    },
    [getToken, showFubInput, fubApiKey, connectAPIKey, fetchConnections, showToast, startOAuthFlow],
  )

  const handleCancelFub = useCallback(() => {
    setShowFubInput(false)
    setFubApiKey('')
    setShowFubKeyText(false)
  }, [])

  const handleSync = useCallback(
    (providerId: string) => {
      void (async () => {
        const token = await getToken()
        if (!token) return
        const conn = useCRMStore.getState().connections.find((c) => c.provider === providerId)
        startSync(providerId as CRMProvider, token, resolveSyncTimelineDays(conn))
      })()
    },
    [getToken, startSync],
  )

  const handleDisconnectCRM = useCallback(async () => {
    if (!selectedProvider) return
    const token = await getToken()
    if (!token) return
    try {
      await disconnect(selectedProvider as CRMProvider, token)
      await fetchConnections(token)
      showToast(`${selectedProvider} disconnected`, 'success')
    } catch {
      showToast('Failed to disconnect CRM', 'error')
    }
  }, [selectedProvider, getToken, disconnect, fetchConnections, showToast])

  const sectionItems: IntegrationsSectionItem[] = useMemo(() => {
    const showFubPanel =
      showFubInput && pageData.integrations.some((i) => i.id === 'followupboss' && i.status === 'disconnected')
    const fubExtra = showFubPanel ? (
      <div className="space-y-2">
        <p className="text-sn-xs leading-relaxed text-[color:var(--t2)]">
          Find your key in <strong className="text-[color:var(--t1)]">FUB Admin → Settings → API</strong>
        </p>
        <div className="relative">
          <input
            type={showFubKeyText ? 'text' : 'password'}
            className="w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 pr-10 text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)]"
            placeholder="fub-xxxxxxxxxxxxxxxx"
            value={fubApiKey}
            onChange={(e) => setFubApiKey(e.target.value)}
          />
          <button
            type="button"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-[color:var(--t3)] hover:text-[color:var(--t1)]"
            onClick={() => setShowFubKeyText((v) => !v)}
            aria-label={showFubKeyText ? 'Hide key' : 'Show key'}
          >
            {showFubKeyText ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" className="rounded-xl shadow-none" onClick={handleCancelFub}>
            Cancel
          </Button>
        </div>
      </div>
    ) : null

    const workspaceByProvider = new Map(
      workspaceConnections.map((c) => [c.provider, c] as const),
    )

    const mapIntegration = (intg: Integration): IntegrationsSectionItem => {
      const workspaceCrm = WORKSPACE_CRM_PROVIDER_IDS.has(intg.id as import('@/features/workspace/api').WorkspaceProviderId)
        ? workspaceByProvider.get(intg.id as import('@/features/workspace/api').WorkspaceProviderId)
        : undefined
      const workspaceLinked =
        workspaceCrm?.status === 'connected' || workspaceCrm?.status === 'error'
      const crmConnected = intg.status === 'connected' || intg.status === 'connected_warning'
      const connected = crmConnected || workspaceLinked
      const isLiveSyncing = manualSyncingId === intg.id || syncUiById[intg.id] === 'syncing'
      const isDone = syncUiById[intg.id] === 'done'
      const isConn = isConnecting === intg.id || connecting === intg.id
      const isFub = intg.isApiKeyProvider
      const showKeyUi = isFub && showFubInput

      const meta = workspaceLinked && !crmConnected
        ? 'Connected via workspace · manage sync below'
        : `Last sync: ${intg.lastSyncAgo} · ${intg.leadsLabel}: ${intg.leadsCount ?? '—'}`

      if (!connected) {
        return {
          id: intg.id,
          title: intg.name,
          description: intg.description,
          initials: intg.logoInitials,
          logo: {
            color: intg.logoColor,
            bg: intg.logoBg,
            border: intg.logoBorder,
          },
          status: 'disconnected',
          meta,
          features: intg.features,
          extra: intg.id === 'followupboss' ? fubExtra : undefined,
          primaryAction: {
            label: showKeyUi ? (isConn ? 'Connecting…' : 'Submit key') : isConn ? 'Connecting…' : '+ Connect CRM',
            onClick: () => void handleConnect(intg.id),
            disabled: isConn,
            loading: isConn,
            variant: 'default',
          },
          onLearnMore: () => openGuide(intg.id),
        }
      }

      const warn =
        intg.status === 'connected_warning' ||
        (workspaceLinked && workspaceCrm?.status === 'error')
      return {
        id: intg.id,
        title: intg.name,
        description: intg.description,
        initials: intg.logoInitials,
        logo: {
          color: intg.logoColor,
          bg: intg.logoBg,
          border: intg.logoBorder,
        },
        status: warn ? 'connected_warning' : 'connected',
        meta,
        features: intg.features,
        primaryAction: crmConnected
          ? {
              label: isLiveSyncing ? 'Syncing…' : isDone ? 'Synced ✓' : 'Sync now',
              onClick: () => handleSync(intg.id),
              disabled: isLiveSyncing || isDone,
              loading: isLiveSyncing,
              variant: warn ? 'outline' : 'default',
            }
          : {
              label: 'Open workspace tools',
              onClick: () => {
                document.getElementById('integrations-workspace-heading')?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                })
              },
              variant: 'outline',
            },
        onManage: crmConnected ? () => openManage(intg.id) : undefined,
        onLearnMore: () => openGuide(intg.id),
      }
    }

    const crmItems = pageData.integrations.map(mapIntegration)

    const soonFiltered = filterComingSoonAgainstLive({
      comingSoon: pageData.comingSoon,
      liveProviderIds: [
        ...workspaceProviders.map((p) => p.id),
        ...pageData.integrations.map((i) => i.id),
      ],
      connectedProviderIds: [
        ...workspaceConnections
          .filter((c) => c.status === 'connected' || c.status === 'error')
          .map((c) => c.provider),
        ...pageData.integrations
          .filter((i) => i.status === 'connected' || i.status === 'connected_warning')
          .map((i) => i.id),
      ],
    })

    const soonItems: IntegrationsSectionItem[] = soonFiltered.map((c) => ({
      id: c.id,
      title: c.name,
      description: c.desc,
      initials: c.initials,
      logo: {
        color: c.color,
        bg: c.bg,
        border: `${c.color}33`,
      },
      status: 'coming_soon' as const,
      onLearnMore: () => openGuide(c.id),
    }))

    return [...crmItems, ...soonItems]
  }, [
    pageData.integrations,
    pageData.comingSoon,
    workspaceConnections,
    workspaceProviders,
    manualSyncingId,
    syncUiById,
    isConnecting,
    connecting,
    showFubInput,
    fubApiKey,
    showFubKeyText,
    handleCancelFub,
    handleConnect,
    handleSync,
    openManage,
    openGuide,
  ])

  const manageModalConnection = selectedProvider
    ? connections.find((c) => c.provider === selectedProvider)
    : undefined

  const backHref =
    fromPath && fromPath.startsWith('/')
      ? fromPath
      : isSalesRep
        ? '/settings'
        : '/workspace'
  const backLabel =
    fromPath === '/companydna'
      ? 'Back to Company Information'
      : fromPath
        ? 'Back'
        : isSalesRep
          ? 'Back to settings'
          : 'Back to workspace'

  const connectedWorkspaceCount = useMemo(
    () =>
      workspaceConnections.filter((c) => c.status === 'connected' || c.status === 'error')
        .length,
    [workspaceConnections],
  )

  const crmHealthyCount = useMemo(
    () => pageData.integrations.filter((i) => i.status === 'connected').length,
    [pageData.integrations],
  )

  const totalConnectedCount = connectedWorkspaceCount + crmHealthyCount

  const crmNeedsSetupCount = useMemo(
    () =>
      pageData.integrations.filter(
        (i) => i.status === 'disconnected' || i.status === 'connected_warning',
      ).length,
    [pageData.integrations],
  )

  const workspaceOAuthReturn = fromPath
    ? `/settings/integrations?from=${encodeURIComponent(fromPath)}`
    : '/settings/integrations'

  const guideCanConnect =
    guideIntegrationId != null &&
    pageData.integrations.some((i) => i.id === guideIntegrationId && i.status === 'disconnected')

  return (
    <>
      <div className="sn-integrations-page flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
          <div className="sn-scrollbar-none relative min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)]">
            {toast ? (
              <div className="fixed top-20 left-1/2 z-[200] -translate-x-1/2">
                <div
                  className={cn(
                    'flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold shadow-lg',
                    toast.type === 'success'
                      ? 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]'
                      : 'border-destructive/30 bg-card text-destructive',
                  )}
                >
                  {toast.type === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
                  )}
                  {toast.message}
                </div>
              </div>
            ) : null}

            <PageHeader
              className="border-b border-[color:var(--line)] bg-transparent"
              relaxedTitleSpacing
              overline="Integrations"
              title={isSalesRep ? 'Connect your workspace tools' : 'Connect your CRM pipeline'}
              description={
                isSalesRep
                  ? 'Link Gmail, Slack, Google Calendar, and other apps you use. Your coach uses this context to personalize practice.'
                  : 'Connect workspace apps and CRMs. Sync feeds Company Information for coaching.'
              }
              backHref={backHref}
              backLabel={backLabel}
              actions={
                !isInitializing ? (
                  <div
                    className={cn(
                      'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sn-xs font-semibold',
                      (isSalesRep ? connectedWorkspaceCount : totalConnectedCount) > 0
                        ? 'border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] bg-[color:var(--bt)] text-[color:var(--blue)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]',
                    )}
                  >
                    <span
                      className={cn(
                        'size-1.5 rounded-full',
                        (isSalesRep ? connectedWorkspaceCount : totalConnectedCount) > 0
                          ? 'bg-[color:var(--blue)]'
                          : 'bg-[color:var(--t2)]',
                      )}
                    />
                    {isSalesRep
                      ? connectedWorkspaceCount > 0
                        ? `${connectedWorkspaceCount} connected`
                        : 'None connected'
                      : totalConnectedCount > 0
                        ? `${totalConnectedCount} connected`
                        : crmNeedsSetupCount > 0
                          ? `${crmNeedsSetupCount} need setup`
                          : 'None connected'}
                  </div>
                ) : null
              }
            />

            <div className="flex flex-col gap-6 sm:gap-7">
              {!isSalesRep ? (
                <IntegrationsStatsStrip
                  availableCount={Math.max(providers.length, 1) + Math.max(workspaceProviders.length, 0)}
                  metrics={pageData.metrics}
                  workspaceConnectedCount={connectedWorkspaceCount}
                  loading={isInitializing}
                />
              ) : null}

              {!isInitializing && !isSalesRep && manualSyncingId && syncProgress ? (
                <div className="px-7">
                  <CRMSyncProgress provider={manualSyncingId} progress={syncProgress} />
                </div>
              ) : null}

              {!isInitializing ? (
                <>
                  <WorkspaceToolsIntegrationsSection
                    returnTo={workspaceOAuthReturn}
                    repView={isSalesRep}
                    subheading={
                      isSalesRep
                        ? 'Connect Gmail, Slack, Google Calendar, and other apps. Disconnect anytime and reconnect when you need to.'
                        : undefined
                    }
                  />
                  {!isSalesRep ? (
                    <IntegrationsSection
                      heading="CRM integrations"
                      subheading="Pull pipeline, deals, and objections into Company Information."
                      items={sectionItems}
                      onRequestIntegration={() => setShowRequestModal(true)}
                    />
                  ) : null}
                </>
              ) : (
                <div className="px-7 pb-12">
                  <RouteMorphLoading label="Loading integrations" variant="embedded" />
                </div>
              )}
            </div>
          </div>
        </div>

      <CRMConnectGuideModal
        isOpen={guideIntegrationId != null}
        integrationId={guideIntegrationId}
        onClose={() => setGuideIntegrationId(null)}
        onConnect={
          guideCanConnect && guideIntegrationId
            ? () => {
                void handleConnect(guideIntegrationId)
              }
            : undefined
        }
      />

      <CRMConnectFlowModal
        isOpen={showConnectFlow}
        provider={connectFlowProvider}
        onClose={() => {
          setShowConnectFlow(false)
          setConnectFlowProvider(null)
        }}
      />

      <RequestIntegrationModal
        isOpen={showRequestModal}
        onClose={() => setShowRequestModal(false)}
        onSubmit={async (data) => {
          const token = await getToken()
          if (!token) {
            showToast('Please sign in to submit a request.', 'error')
            throw new Error('Not signed in')
          }
          await submitIntegrationRequest(data, { token })
          showToast(`Thanks — we received your request for ${data.name}.`, 'success')
        }}
      />

      {showManageModal && selectedProvider && manageModalConnection ? (
        <ManageCRMModal
          isOpen={showManageModal}
          onClose={() => {
            setShowManageModal(false)
            setSelectedProvider(null)
          }}
          connection={manageModalConnection}
          provider={selectedProvider as CRMProvider}
          onDisconnect={handleDisconnectCRM}
          onUpdateSettings={async (settings) => {
            const token = await getToken()
            if (!token || !selectedProvider) return
            await updateConnectionSettings(
              selectedProvider as CRMProvider,
              {
                auto_sync_enabled: settings.autoSync,
                sync_frequency: settings.syncFrequency,
                sync_timeline_days: settings.syncTimelineDays,
              },
              { token },
            )
            await fetchConnections(token)
            showToast('Integration settings saved', 'success')
          }}
        />
      ) : null}
    </>
  )
}
