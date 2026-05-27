'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AppShell } from '@/components/layout/AppShell'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { CRMConnectFlowModal } from '@/features/crm/components/CRMConnectFlowModal'
import { CRMSyncProgress } from '@/features/crm/components/CRMSyncProgress'
import { updateConnectionSettings } from '@/features/crm/api'
import { ManageCRMModal } from '@/features/crm/components/ManageCRMModal'
import { RequestIntegrationModal } from '@/features/crm/components/Requestintegrationmodal'
import { submitIntegrationRequest } from '@/features/crm/api'
import { useCRMStore } from '@/store/crmStore'
import { useAuthStore } from '@/store/authStore'
import type { CRMProvider } from '@/types'
import { buildIntegrationsPageData } from '@/lib/api/integrations'
import type { Integration } from '@/lib/types/integrations'
import IntegrationsSection, { type IntegrationsSectionItem } from '@/components/ui/integrations-component'
import { WorkplaceIntegrationsSection } from '@/components/integrations/WorkplaceIntegrationsSection'
import { HATCH_ADMIN_CANVAS_CLASS } from '@/components/hatch/hatchUiTokens'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Key, Loader2 } from 'lucide-react'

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

export default function IntegrationsPage() {
  const router = useRouter()
  const [fromPath, setFromPath] = useState<string | null>(null)
  const { getToken } = useAuthStore()
  const { toast, showToast } = useToast()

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
      const workplace = params.get('workplace')
      if (params.get('workplace_connected') === '1' && workplace) {
        showToast(`${workplace} connected successfully`)
        params.delete('workplace_connected')
        params.delete('workplace')
        const qs = params.toString()
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${qs ? `?${qs}` : ''}`,
        )
      }
      const wpError = params.get('workplace_error')
      if (wpError) {
        showToast(`Workplace connect failed: ${wpError}`, 'error')
        params.delete('workplace_error')
        const qs = params.toString()
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${qs ? `?${qs}` : ''}`,
        )
      }
    }
  }, [showToast])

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
        await Promise.all([fetchProviders(token), fetchConnections(token)])
        const list = useCRMStore.getState().connections
        list.forEach((conn) => {
          if (conn.last_sync_at) {
            localStorage.setItem(`last_sync_${conn.provider}`, conn.last_sync_at)
          }
          localStorage.setItem(`last_leads_${conn.provider}`, String(conn.last_sync_leads_count || 0))
        })
      }
      setIsInitializing(false)
    }
    init()
  }, [getToken, fetchProviders, fetchConnections])

  useEffect(() => {
    let busy = false
    const run = async () => {
      if (typeof window === 'undefined') return
      const params = new URLSearchParams(window.location.search)
      let provider = params.get('provider') as CRMProvider | null
      const code = params.get('code')
      const state = params.get('state')
      if (code && state && !provider) {
        provider = localStorage.getItem('crm_oauth_provider') as CRMProvider | null
      }
      if (!provider || !code || !state || busy) return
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

          window.history.replaceState({}, '', '/settings/integrations')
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
        startSync(providerId as CRMProvider, token)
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
        <p className="text-[11px] leading-relaxed text-[color:var(--t2)]">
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
          <Button type="button" size="sm" variant="outline" className="shadow-none" onClick={handleCancelFub}>
            Cancel
          </Button>
        </div>
      </div>
    ) : null

    const mapIntegration = (intg: Integration): IntegrationsSectionItem => {
      const connected = intg.status === 'connected' || intg.status === 'connected_warning'
      const leadsHighlight = connected && (intg.leadsCount === 0 || intg.leadsCount === null)
      const isLiveSyncing = manualSyncingId === intg.id || syncUiById[intg.id] === 'syncing'
      const isDone = syncUiById[intg.id] === 'done'
      const isConn = isConnecting === intg.id || connecting === intg.id
      const isFub = intg.isApiKeyProvider
      const showKeyUi = isFub && showFubInput

      const meta = `Last sync: ${intg.lastSyncAgo} · ${intg.leadsLabel}: ${intg.leadsCount ?? '—'}`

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
          extra: intg.id === 'followupboss' ? fubExtra : undefined,
          primaryAction: {
            label: showKeyUi ? (isConn ? 'Connecting…' : 'Submit key') : isConn ? 'Connecting…' : '+ Connect CRM',
            onClick: () => void handleConnect(intg.id),
            disabled: isConn,
            loading: isConn,
            variant: 'default',
          },
          learnMoreHref: '/help',
        }
      }

      const warn = intg.status === 'connected_warning'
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
        mappingCta:
          leadsHighlight && intg.id === 'hubspot'
            ? { label: 'Configure mapping →', onClick: () => openManage('hubspot') }
            : undefined,
        primaryAction: {
          label: isLiveSyncing ? 'Syncing…' : isDone ? 'Synced ✓' : 'Sync now',
          onClick: () => handleSync(intg.id),
          disabled: isLiveSyncing || isDone,
          loading: isLiveSyncing,
          variant: warn ? 'outline' : 'default',
        },
        onMapFields: () => openManage(intg.id),
        onManage: () => openManage(intg.id),
        learnMoreHref: '/help',
      }
    }

    const crmItems = pageData.integrations.map(mapIntegration)

    const soonItems: IntegrationsSectionItem[] = pageData.comingSoon.map((c) => ({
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
      learnMoreHref: '/help',
    }))

    return [...crmItems, ...soonItems]
  }, [
    pageData.integrations,
    pageData.comingSoon,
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
  ])

  const manageModalConnection = selectedProvider
    ? connections.find((c) => c.provider === selectedProvider)
    : undefined

  return (
    <ProtectedRoute>
      <AppShell>
        <div className={cn(HATCH_ADMIN_CANVAS_CLASS, 'relative flex min-h-full flex-col')}>
          <div className="flex flex-1 flex-col px-7 pb-7 pt-0">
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

            <header className="flex w-full min-w-0 shrink-0 items-start justify-between gap-6 bg-[color:var(--bg)] pb-6 pt-7 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
              <div className="min-w-0 flex-1">
                {fromPath ? (
                  <button
                    type="button"
                    onClick={() => router.back()}
                    className="mb-4 inline-flex items-center gap-1.5 text-[12px] font-semibold text-[color:var(--t2)] transition-colors duration-150 hover:text-[color:var(--blue)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    Back
                  </button>
                ) : null}
                <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">Workspace · Data Layer</p>
                <h1 className="mb-2 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">Integrations</h1>
                <p className="text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
                  Connect CRMs for pipeline data and workplace sources (Slack, Gmail, Google Workspace, Outlook, Teams) for coaching context in Company DNA.
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-3 pt-1">
                {!isInitializing ? (
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      'flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold',
                      connections.length > 0
                        ? 'border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] bg-[color:var(--bt)] text-[color:var(--blue)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]',
                    )}>
                      <span className={cn(
                        'size-1.5 rounded-full',
                        connections.length > 0 ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--t2)]',
                      )} />
                      {connections.length > 0
                        ? `${connections.length} connected`
                        : 'None connected'}
                    </div>
                  </div>
                ) : null}
              </div>
            </header>

            <div className="mb-6 grid grid-cols-3 divide-x divide-[color:var(--line2)] rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
              <div className="flex flex-col gap-0.5 px-5 py-4">
                <span className="text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">Available</span>
                <span className="text-[clamp(1.875rem,3.6vw,2.35rem)] font-semibold leading-[1.05] tracking-[-0.045em] tabular-nums text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">{isInitializing ? '—' : providers.length}</span>
                <span className="text-[12px] leading-snug tracking-[-0.01em] text-[color:var(--t2)]">CRM integrations</span>
              </div>
              <div className="flex flex-col gap-0.5 px-5 py-4">
                <span className="text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">Connected</span>
                <span className={cn('text-[clamp(1.875rem,3.6vw,2.35rem)] font-semibold leading-[1.05] tracking-[-0.045em] tabular-nums [font-variant-numeric:tabular-nums]', connections.length > 0 ? 'text-[color:var(--blue)]' : 'text-[color:var(--t1)]')}>
                  {isInitializing ? '—' : connections.length}
                </span>
                <span className="text-[12px] leading-snug tracking-[-0.01em] text-[color:var(--t2)]">Active data sources</span>
              </div>
              <div className="flex flex-col gap-0.5 px-5 py-4">
                <span className="text-[13px] font-medium leading-snug tracking-[-0.02em] text-[color:var(--t2)]">Needs setup</span>
                <span className={cn('text-[clamp(1.875rem,3.6vw,2.35rem)] font-semibold leading-[1.05] tracking-[-0.045em] tabular-nums [font-variant-numeric:tabular-nums]', !isInitializing && pageData.metrics.pendingSetup > 0 ? 'text-[color:var(--a)]' : 'text-[color:var(--t1)]')}>
                  {isInitializing ? '—' : pageData.metrics.pendingSetup}
                </span>
                <span className="text-[12px] leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
                  {!isInitializing && pageData.metrics.pendingSetup === 0 ? 'All good' : 'Action required'}
                </span>
              </div>
            </div>

            {!isInitializing && manualSyncingId && syncProgress ? (
              <div className="mb-4">
                <CRMSyncProgress provider={manualSyncingId} progress={syncProgress} />
              </div>
            ) : null}

            {!isInitializing ? (
              <>
                <IntegrationsSection
                  heading="CRM"
                  subheading="HubSpot, Salesforce, and Follow Up Boss."
                  containerClassName="!px-0 max-w-none"
                  className="!pt-0"
                  items={sectionItems}
                  onRequestIntegration={() => setShowRequestModal(true)}
                />
                <WorkplaceIntegrationsSection onToast={showToast} />
              </>
            ) : (
              <div className="flex min-h-[40vh] items-center justify-center text-sm text-[color:var(--t2)]">
                <Loader2 className="mr-2 size-5 animate-spin text-[color:var(--blue)]" aria-hidden />
                Loading integrations…
              </div>
            )}
          </div>
        </div>
      </AppShell>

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
              },
              { token },
            )
            await fetchConnections(token)
            showToast('Integration settings saved', 'success')
          }}
        />
      ) : null}
    </ProtectedRoute>
  )
}
