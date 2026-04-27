'use client'

/**
 * CRM Integrations — light theme, semantic metrics, activity log, OAuth + FUB flows preserved.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AppShell } from '@/components/layout/AppShell'
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { ConnectionSuccessModal } from '@/features/crm/components/Connectionsuccessmodal'
import { ManageCRMModal } from '@/features/crm/components/ManageCRMModal'
import { RequestIntegrationModal } from '@/features/crm/components/Requestintegrationmodal'
import { submitIntegrationRequest } from '@/features/crm/api'
import { useCRMStore } from '@/store/crmStore'
import { useAuthStore } from '@/store/authStore'
import type { CRMProvider } from '@/types'
import { buildIntegrationsPageData, formatIntegrationTimeAgo } from '@/lib/api/integrations'
import type { SyncEvent } from '@/lib/types/integrations'
import { ValuePropBanner } from '@/components/integrations/ValuePropBanner'
import { MetricStrip, type MetricStripItem } from '@/components/integrations/MetricStrip'
import { IntegrationCard, type SyncUiState } from '@/components/integrations/IntegrationCard'
import { ComingSoonCard } from '@/components/integrations/ComingSoonCard'
import { ActivityLog } from '@/components/integrations/ActivityLog'
import { IntegrationsLoadingSkeleton } from '@/components/integrations/IntegrationsLoadingSkeleton'
import { HATCH_ADMIN_CANVAS_CLASS, HATCH_COMMAND_LIGHT_PANEL_CLASS } from '@/components/hatch/hatchUiTokens'
import { APP_LEGAL_FOOTER_SURFACE_CLASS } from '@/components/layout/AppLegalDisclaimer'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  CheckCircle2,
  Users,
  Clock,
  RefreshCw,
  Settings2,
  AlertCircle,
  Plug,
} from 'lucide-react'

const API_KEY_PROVIDERS = ['followupboss'] as const

function useToast() {
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3200)
  }, [])
  return { toast, showToast }
}

export default function IntegrationsPage() {
  const router = useRouter()
  const { getToken } = useAuthStore()
  const { toast, showToast } = useToast()
  const scrollerRef = useRef<HTMLDivElement>(null)

  const {
    providers,
    connections,
    connecting,
    syncing: manualSyncingId,
    fetchProviders,
    fetchConnections,
    completeOAuthFlow,
    startOAuthFlow,
    connectAPIKey,
    startSync,
    disconnect,
  } = useCRMStore()

  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [showManageModal, setShowManageModal] = useState(false)
  const [showRequestModal, setShowRequestModal] = useState(false)
  const [selectedProvider, setSelectedProvider] = useState<string | null>(null)
  const [connectedProvider, setConnectedProvider] = useState<string>('')
  const [isInitializing, setIsInitializing] = useState(true)
  const [isConnecting, setIsConnecting] = useState<string | null>(null)
  const [fubApiKey, setFubApiKey] = useState('')
  const [showFubInput, setShowFubInput] = useState(false)
  const [showFubKeyText, setShowFubKeyText] = useState(false)
  const [extraActivity, setExtraActivity] = useState<SyncEvent[]>([])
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

  const activityEvents = useMemo(() => [...extraActivity, ...pageData.activityLog], [extraActivity, pageData.activityLog])

  const scrollToCrmCards = useCallback(() => {
    document.getElementById('crm-integration-cards')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [])

  const scrollToActivityLog = useCallback(() => {
    document.getElementById('integrations-activity-log')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [])

  const handleSyncAll = useCallback(() => {
    void (async () => {
      const token = await getToken()
      if (!token) return
      const active = connections.filter((c) => c.status === 'connected' || c.status === 'syncing')
      if (active.length === 0) {
        showToast('No active CRM to sync yet.', 'error')
        return
      }
      active.forEach((c, i) => {
        window.setTimeout(() => startSync(c.provider, token), i * 750)
      })
      showToast(`Queued sync for ${active.length} connection(s).`, 'success')
    })()
  }, [getToken, connections, startSync, showToast])

  useEffect(() => {
    const prev = prevSyncingRef.current
    if (prev && !manualSyncingId) {
      setSyncUiById((s) => ({ ...s, [prev]: 'done' }))
      const ev: SyncEvent = {
        id: `local-${Date.now()}`,
        type: 'sync_complete',
        title: `${prev} sync complete`,
        description: 'Lead index refreshed from your CRM.',
        occurredAt: new Date().toISOString(),
        severity: 'success',
        pill: 'Success',
      }
      setExtraActivity((a) => [ev, ...a])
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
          setConnectedProvider(provider)
          setShowSuccessModal(true)
        } catch (e) {
          console.error('OAuth callback failed:', e)
          sessionStorage.removeItem(key)
        }
      }
      busy = false
    }
    void run()
  }, [getToken, completeOAuthFlow, fetchConnections])

  const metricItems: MetricStripItem[] = useMemo(() => {
    const m = pageData.metrics
    const leadsVal = m.leadsMapped
    const leadsValueClass =
      m.leadsStatus === 'warning'
        ? 'text-amber-600 dark:text-amber-400'
        : m.leadsStatus === 'empty'
          ? 'text-muted-foreground'
          : undefined

    const connectedEmpty = m.connected === 0
    const syncedEmpty = m.syncedToday === 0

    const openHubspotMapping = () => {
      const hub = connections.find((c) => c.provider === 'hubspot' && c.status === 'connected')
      if (hub) {
        setSelectedProvider('hubspot')
        setShowManageModal(true)
      } else {
        showToast('Connect a CRM first, then open settings on that card.', 'error')
      }
    }

    return [
      {
        key: 'connected',
        label: 'Connected',
        iconWrapClass: 'bg-teal-500/15 text-teal-400 ring-1 ring-teal-500/25',
        linkAccentClass: 'text-teal-400 hover:text-teal-300 hover:underline',
        value: connectedEmpty ? '—' : m.connected,
        valueIsPlaceholder: connectedEmpty,
        desc: connectedEmpty ? 'No active CRM yet' : m.connectedName,
        cta: connectedEmpty ? { label: 'Connect a CRM', onClick: scrollToCrmCards } : undefined,
        Icon: CheckCircle2,
      },
      {
        key: 'leads',
        label: 'Leads mapped',
        iconWrapClass: 'bg-amber-500/15 text-amber-600 ring-1 ring-amber-500/25 dark:text-amber-400',
        linkAccentClass: 'text-amber-600 hover:text-amber-800 hover:underline dark:text-amber-400',
        value: m.leadsStatus === 'empty' ? '—' : leadsVal,
        valueIsPlaceholder: m.leadsStatus === 'empty',
        valueClass: leadsValueClass,
        desc:
          m.leadsStatus === 'warning'
            ? 'Needs field mapping setup'
            : m.leadsStatus === 'empty'
              ? 'No active CRM to pull from'
              : 'Across your connected CRMs',
        cta:
          m.leadsStatus === 'warning'
            ? { label: 'Configure mapping', onClick: openHubspotMapping }
            : m.leadsStatus === 'empty'
              ? { label: 'Connect a CRM', onClick: scrollToCrmCards }
              : undefined,
        Icon: Users,
      },
      {
        key: 'pending',
        label: 'Pending setup',
        iconWrapClass: 'bg-violet-500/15 text-violet-700 ring-1 ring-violet-500/25 dark:text-violet-300',
        linkAccentClass: 'text-violet-700 hover:text-violet-900 hover:underline dark:text-violet-300',
        value: m.pendingSetup,
        desc: m.pendingNames === '—' ? 'All providers connected' : m.pendingNames,
        cta: m.pendingSetup > 0 ? { label: 'Complete setup', onClick: scrollToCrmCards } : undefined,
        Icon: Clock,
      },
      {
        key: 'synced24',
        label: 'Synced (24h)',
        iconWrapClass: 'bg-sky-500/15 text-sky-600 ring-1 ring-sky-500/25 dark:text-sky-400',
        linkAccentClass: 'text-sky-600 hover:text-sky-800 hover:underline dark:text-sky-400',
        value: syncedEmpty ? '—' : m.syncedToday,
        valueIsPlaceholder: syncedEmpty,
        desc: syncedEmpty ? 'No sync runs in the last 24 hours' : 'Recent sync activity',
        cta: syncedEmpty ? { label: 'Run first sync', onClick: handleSyncAll } : { label: 'View activity log', onClick: scrollToActivityLog },
        Icon: RefreshCw,
      },
    ]
  }, [pageData.metrics, connections, showToast, scrollToCrmCards, scrollToActivityLog, handleSyncAll])

  const handleConnect = async (providerId: string) => {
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
        setConnectedProvider(providerId)
        setShowSuccessModal(true)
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
  }

  const handleCancelFub = () => {
    setShowFubInput(false)
    setFubApiKey('')
    setShowFubKeyText(false)
  }

  const handleSync = (providerId: string) => {
    void (async () => {
      const token = await getToken()
      if (!token) return
      startSync(providerId as CRMProvider, token)
    })()
  }

  const handleDisconnectCRM = async () => {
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
  }

  const firstConnected = connections.find((c) => c.status === 'connected' || c.status === 'syncing')
  const lastSyncSummary =
    firstConnected?.last_sync_at != null
      ? `Last sync: ${formatIntegrationTimeAgo(firstConnected.last_sync_at)}`
      : 'Last sync: —'

  const manageModalConnection = selectedProvider
    ? connections.find((c) => c.provider === selectedProvider)
    : undefined

  return (
    <ProtectedRoute>
      <AppShell>
        <div ref={scrollerRef} className={cn(HATCH_ADMIN_CANVAS_CLASS, 'relative flex min-h-full flex-col')}>
          <div className="mx-auto w-full max-w-[1200px] flex-1 space-y-8 px-6 py-8 pb-10 sm:px-8 sm:py-10">
            {toast ? (
              <div className="fixed top-20 left-1/2 z-[200] -translate-x-1/2">
                <div
                  className={cn(
                    'flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold shadow-lg',
                    toast.type === 'success'
                      ? 'border-border bg-card text-emerald-800 dark:text-emerald-300'
                      : 'border-destructive/30 bg-card text-destructive',
                  )}
                >
                  {toast.type === 'success' ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                  {toast.message}
                </div>
              </div>
            ) : null}

            <section className="relative overflow-hidden rounded-2xl border border-border/60 bg-card/80 p-6 shadow-sm ring-1 ring-black/[0.03] backdrop-blur-sm dark:bg-card/60 dark:ring-white/[0.05] sm:p-8">
              <div
                className="pointer-events-none absolute -right-24 -top-28 h-56 w-56 rounded-full bg-primary/[0.08] blur-3xl dark:bg-primary/[0.12]"
                aria-hidden
              />
              <div className="relative flex flex-col gap-6">
                <div className="flex flex-wrap items-center gap-3">
                  <TrainingFlowBackButton href="/settings" ariaLabel="Back to settings" tone="subtle" />
                  <span className="hidden h-4 w-px bg-border sm:block" aria-hidden />
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-muted/50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground dark:bg-white/[0.04]">
                    <Plug className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                    Integrations
                  </div>
                </div>

                <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
                  <header className="max-w-2xl space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
                      Settings · Data layer
                    </p>
                    <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-foreground sm:text-[2rem] sm:leading-tight">
                      CRM integrations
                    </h1>
                    <p className="text-[15px] leading-relaxed text-muted-foreground">
                      Connect your CRM so pipeline, contacts, and lost-deal context flow into coaching — with a clear
                      record of every sync.
                    </p>
                  </header>
                  <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row sm:items-center">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 w-full gap-2 border-border/80 text-xs font-medium shadow-none sm:flex-1"
                      onClick={() => {
                        const c = connections.find((x) => x.status === 'connected')
                        if (c) {
                          setSelectedProvider(c.provider)
                          setShowManageModal(true)
                        } else {
                          showToast('Connect a CRM to open sync settings.', 'error')
                        }
                      }}
                    >
                      <Settings2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      Sync settings
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-9 w-full gap-2 text-xs font-semibold shadow-sm sm:flex-1"
                      onClick={handleSyncAll}
                    >
                      <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      Sync all now
                    </Button>
                  </div>
                </div>
              </div>
            </section>

            <ValuePropBanner hasActiveConnection={pageData.metrics.connected > 0} lastSyncSummary={lastSyncSummary} />

            {isInitializing ? (
              <IntegrationsLoadingSkeleton embedded />
            ) : (
              <div className="space-y-10">
                <MetricStrip items={metricItems} />

                <div id="crm-integration-cards" className="grid scroll-mt-6 grid-cols-1 gap-6 lg:grid-cols-3">
                  {pageData.integrations.map((intg) => (
                    <IntegrationCard
                      key={intg.id}
                      integration={intg}
                      isManualSyncing={manualSyncingId === intg.id}
                      isConnecting={isConnecting === intg.id || connecting === intg.id}
                      syncUi={syncUiById[intg.id] ?? 'idle'}
                      onSync={() => handleSync(intg.id)}
                      onConnect={() => handleConnect(intg.id)}
                      onManage={() => {
                        setSelectedProvider(intg.id)
                        setShowManageModal(true)
                      }}
                      onMapFields={() => {
                        setSelectedProvider(intg.id)
                        setShowManageModal(true)
                      }}
                      onLearnMore={() => router.push('/help')}
                      showFubInput={showFubInput && intg.id === 'followupboss'}
                      fubApiKey={fubApiKey}
                      showFubKeyText={showFubKeyText}
                      onFubApiKeyChange={setFubApiKey}
                      onFubKeyVisibilityToggle={() => setShowFubKeyText((v) => !v)}
                      onFubCancel={handleCancelFub}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                  <button
                    type="button"
                    className={cn(
                      HATCH_COMMAND_LIGHT_PANEL_CLASS,
                      'flex min-h-[220px] flex-col items-center justify-center !bg-muted/25 px-7 py-10 text-center !shadow-sm transition-colors hover:!bg-muted/40',
                      'border border-dashed border-border/90 hover:border-border',
                    )}
                    onClick={() => setShowRequestModal(true)}
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-card text-muted-foreground shadow-sm ring-1 ring-border/60">
                      <Plug className="h-5 w-5 text-foreground/70" aria-hidden />
                    </div>
                    <h3 className="mt-5 text-[15px] font-semibold tracking-tight text-foreground">Don&apos;t see your CRM?</h3>
                    <p className="mt-2 max-w-[240px] text-center text-xs leading-relaxed text-muted-foreground">
                      Tell us which system you use. We prioritise by demand.
                    </p>
                    <span className="mt-5 text-xs font-medium text-primary">Request integration →</span>
                  </button>
                  <div className="grid grid-cols-2 gap-3 opacity-[0.72] lg:col-span-2">
                    {pageData.comingSoon.map((c) => (
                      <ComingSoonCard key={c.id} item={c} />
                    ))}
                  </div>
                </div>

                <ActivityLog id="integrations-activity-log" events={activityEvents} />
              </div>
            )}
          </div>

          {!isInitializing ? (
            <footer
              className={cn(APP_LEGAL_FOOTER_SURFACE_CLASS, 'mt-auto px-4 py-4 sm:px-6 sm:py-5')}
              role="contentinfo"
              aria-label="Legal and training notice"
            >
              <div className="mx-auto max-w-4xl text-center">
                <p className="text-[11px] leading-relaxed sm:text-xs">
                  <span className="font-semibold text-foreground dark:text-zinc-300">Training notice.</span>{' '}
                  CRM sync may be delayed or incomplete; you are responsible for field mapping and your CRM agreement.
                  SalesNest uses artificial intelligence and simulated conversations—feedback and scores may be
                  incomplete, approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other
                  professional advice. The product is for practice and skill development only. You are responsible for
                  how you use SalesNest and for following applicable laws, regulations, and your organisation&apos;s
                  policies.{' '}
                  <Link
                    href="mailto:info@salesnest.org?subject=Privacy"
                    className="font-medium text-foreground/90 underline-offset-2 hover:text-primary hover:underline dark:text-zinc-300"
                  >
                    Privacy
                  </Link>
                  {' · '}
                  <Link
                    href="mailto:info@salesnest.org?subject=Terms"
                    className="font-medium text-foreground/90 underline-offset-2 hover:text-primary hover:underline dark:text-zinc-300"
                  >
                    Terms
                  </Link>
                </p>
              </div>
            </footer>
          ) : null}
        </div>
      </AppShell>

      <ConnectionSuccessModal
        isOpen={showSuccessModal}
        providerName={connectedProvider}
        onClose={() => setShowSuccessModal(false)}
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
          onUpdateSettings={async () => {}}
        />
      ) : null}
    </ProtectedRoute>
  )
}
