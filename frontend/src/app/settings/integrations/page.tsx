'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import { buildIntegrationsPageData } from '@/lib/api/integrations'
import type { Integration } from '@/lib/types/integrations'
import IntegrationsSection, { type IntegrationsSectionItem } from '@/components/ui/integrations-component'
import { HATCH_ADMIN_CANVAS_CLASS } from '@/components/hatch/hatchUiTokens'
import { APP_LEGAL_FOOTER_SURFACE_CLASS } from '@/components/layout/AppLegalDisclaimer'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Key, Loader2, Plug } from 'lucide-react'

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
  const { getToken } = useAuthStore()
  const { toast, showToast } = useToast()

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
        <p className="text-[11px] leading-relaxed text-[color:var(--t3)]">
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
          <div className="mx-auto w-full max-w-5xl flex-1 px-4 pb-8 pt-6 sm:px-6 sm:pt-8">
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

            <div className="mb-8 flex flex-wrap items-center gap-3">
              <TrainingFlowBackButton href="/settings" ariaLabel="Back to settings" tone="subtle" />
              <span className="hidden h-4 w-px bg-[color:var(--line)] sm:block" aria-hidden />
              <div className="inline-flex items-center gap-1.5 rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)]/50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
                <Plug className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                Integrations
              </div>
              <span className="text-[11px] font-medium text-[color:var(--t3)]">Settings · Data layer</span>
            </div>

            {!isInitializing ? (
              <IntegrationsSection items={sectionItems} onRequestIntegration={() => setShowRequestModal(true)} />
            ) : (
              <div className="flex min-h-[40vh] items-center justify-center text-sm text-[color:var(--t3)]">
                <Loader2 className="mr-2 size-5 animate-spin text-[color:var(--blue)]" aria-hidden />
                Loading integrations…
              </div>
            )}
          </div>

          {!isInitializing ? (
            <footer
              className={cn(
                APP_LEGAL_FOOTER_SURFACE_CLASS,
                'sn-app-footer-rail mt-auto flex flex-col px-[18px] pb-[14px] pt-[14px]'
              )}
              role="contentinfo"
              aria-label="Legal and training notice"
            >
              <div className="mx-auto flex h-full min-h-0 w-full max-w-4xl flex-col justify-center text-center">
                <p className="m-0 line-clamp-2 text-[10px] leading-snug text-[color:var(--t3)]">
                  <span className="font-semibold text-[color:var(--t2)]">Training notice.</span>{' '}
                  CRM sync may be delayed or incomplete; you are responsible for field mapping and your CRM agreement.
                  SalesNest uses artificial intelligence and simulated conversations—feedback and scores may be
                  incomplete, approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other
                  professional advice. The product is for practice and skill development only. You are responsible for
                  how you use SalesNest and for following applicable laws, regulations, and your organisation&apos;s
                  policies.{' '}
                  <Link
                    href="mailto:info@salesnest.org?subject=Privacy"
                    className="font-medium text-[color:var(--t2)] underline-offset-2 hover:text-[color:var(--blue)] hover:underline"
                  >
                    Privacy
                  </Link>
                  {' · '}
                  <Link
                    href="mailto:info@salesnest.org?subject=Terms"
                    className="font-medium text-[color:var(--t2)] underline-offset-2 hover:text-[color:var(--blue)] hover:underline"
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
