'use client'

/**
 * CRM Integrations Settings Page
 * Features:
 * - Persistent Sync/Lead stats via localStorage fallback
 * - Real-time loading animations for Connect/Sync/Disconnect
 * - Integrated Request Integration Modal
 * - Automated cache seeding on initialization
 * - Follow Up Boss API key flow (non-OAuth)
 */
import { useEffect, useState, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { AppShell } from '@/components/layout/AppShell'
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { ConnectionSuccessModal } from '@/features/crm/components/Connectionsuccessmodal'
import { ManageCRMModal } from '@/features/crm/components/ManageCRMModal'
import { RequestIntegrationModal } from '@/features/crm/components/Requestintegrationmodal'
import { submitIntegrationRequest } from '@/features/crm/api'
import { useCRMStore } from '@/store/crmStore'
import { useAuthStore } from '@/store/authStore'
import type { CRMProvider, CRMConnectionStatus } from '@/types'
import {
  CheckCircle2,
  Clock,
  Settings,
  Plus,
  Users,
  RefreshCw,
  AlertCircle,
  Plug,
  Loader2,
  MessageSquare,
  Key,
  Eye,
  EyeOff,
} from 'lucide-react'

// --- Custom Toast Hook ---
function useToast() {
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3000)
  }, [])
  return { toast, showToast }
}

const formatTimeAgo = (dateString?: string) => {
  if (!dateString) return 'Never'
  const date = new Date(dateString)
  const now = new Date()
  const diffInMs = Math.abs(now.getTime() - date.getTime())

  const diffInMinutes = Math.floor(diffInMs / (1000 * 60))
  const diffInHours = Math.floor(diffInMs / (1000 * 60 * 60))

  if (diffInMinutes < 1) return 'Just now'
  if (diffInMinutes < 60) return `${diffInMinutes}m ago`
  if (diffInHours < 24) return `${diffInHours}h ago`
  return `${Math.floor(diffInHours / 24)}d ago`
}

// Providers that use API key auth instead of OAuth
const API_KEY_PROVIDERS = ['followupboss']

export default function IntegrationsPage() {
  const router = useRouter()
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

  // Follow Up Boss API key state
  const [fubApiKey, setFubApiKey] = useState('')
  const [showFubInput, setShowFubInput] = useState(false)
  const [showFubKeyText, setShowFubKeyText] = useState(false)

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

  // 1. Initial Data Fetch & Cache Seeding
  useEffect(() => {
    const initData = async () => {
      const token = await getToken()
      if (token) {
        await Promise.all([
          fetchProviders(token),
          fetchConnections(token)
        ])

        const currentConnections = useCRMStore.getState().connections
        currentConnections.forEach((conn) => {
          if (conn.last_sync_at) {
            localStorage.setItem(`last_sync_${conn.provider}`, conn.last_sync_at)
          }
          localStorage.setItem(`last_leads_${conn.provider}`, String(conn.last_sync_leads_count || 0))
        })
      }
      setIsInitializing(false)
    }
    initData()
  }, [getToken, fetchProviders, fetchConnections])

  // 2. Handle OAuth Callback
  useEffect(() => {
    let isProcessing = false
    const handleCallback = async () => {
      if (typeof window === 'undefined') return
      const params = new URLSearchParams(window.location.search)
      let provider = params.get('provider') as CRMProvider | null
      const code = params.get('code')
      const state = params.get('state')

      if (code && state && !provider) {
        provider = localStorage.getItem('crm_oauth_provider') as CRMProvider | null
      }

      if (provider && code && state && !isProcessing) {
        const processedKey = `oauth_processed_${code}`
        if (sessionStorage.getItem(processedKey)) return

        isProcessing = true
        sessionStorage.setItem(processedKey, 'true')

        const token = await getToken()
        if (token) {
          try {
            await completeOAuthFlow(provider, code, state, token)
            localStorage.removeItem('crm_oauth_provider')
            localStorage.removeItem('crm_oauth_state')
            window.history.replaceState({}, '', '/settings/integrations')
            await fetchConnections(token)
            setConnectedProvider(provider)
            setShowSuccessModal(true)
          } catch (error) {
            console.error('OAuth callback failed:', error)
            sessionStorage.removeItem(processedKey)
          }
        }
        isProcessing = false
      }
    }
    handleCallback()
  }, [getToken, completeOAuthFlow, fetchConnections])

  // 3. Map Providers with Persistent Fallback
  const integrationCards = useMemo(() => {
    return providers.map(provider => {
      const connection = connections.find(c => c.provider === provider.id)

      const cachedSync = typeof window !== 'undefined' ? localStorage.getItem(`last_sync_${provider.id}`) : null
      const cachedLeads = typeof window !== 'undefined' ? localStorage.getItem(`last_leads_${provider.id}`) : null

      let displayStatus: CRMConnectionStatus | 'pending_auth' = 'disconnected'
      if (connecting === provider.id || isConnecting === provider.id) {
        displayStatus = 'pending_auth'
      } else if (connection) {
        displayStatus = connection.status
      }

      return {
        id: provider.id,
        name: provider.name,
        status: displayStatus,
        lastSync: connection?.last_sync_at
          ? formatTimeAgo(connection.last_sync_at)
          : (cachedSync ? formatTimeAgo(cachedSync) : 'Never'),
        leads: connection?.last_sync_leads_count ?? (cachedLeads ? parseInt(cachedLeads) : 0),
        hasError: connection?.status === 'error' || !!connection?.last_sync_error,
        errorMessage: connection?.last_sync_error,
        connection: connection,
        isApiKeyProvider: API_KEY_PROVIDERS.includes(provider.id),
      }
    })
  }, [providers, connections, connecting, isConnecting])

  // Compute Stats
  const stats = useMemo(() => ({
    connected: connections.filter(c => c.status === 'connected').length,
    totalLeads: connections.reduce((acc, curr) => acc + (curr.last_sync_leads_count || 0), 0),
    pending: providers.length - connections.length,
    last24h: connections.filter(c => {
      const dateToTrack = c.last_sync_at || c.created_at
      if (!dateToTrack) return false
      const syncDate = new Date(dateToTrack).getTime()
      const now = new Date().getTime()
      return !isNaN(syncDate) && (now - syncDate) < 86400000
    }).length
  }), [connections, providers])

  // Handlers
  const handleConnect = async (providerId: string) => {
    const token = await getToken()
    if (!token) return

    // --- Follow Up Boss: API key flow ---
    if (API_KEY_PROVIDERS.includes(providerId)) {
      // First click: reveal the input
      if (!showFubInput) {
        setShowFubInput(true)
        return
      }
      // Second click (Submit Key): validate and connect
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
      } catch (error) {
        showToast('Invalid API key — check your Follow Up Boss settings', 'error')
      } finally {
        setIsConnecting(null)
      }
      return
    }

    // --- OAuth flow for HubSpot, Salesforce ---
    setIsConnecting(providerId)
    try {
      await startOAuthFlow(providerId as CRMProvider, token)
    } catch (error) {
      showToast(`Failed to connect ${providerId}`, 'error')
      setIsConnecting(null)
    }
  }

  const handleCancelFubInput = () => {
    setShowFubInput(false)
    setFubApiKey('')
    setShowFubKeyText(false)
  }

  const handleSync = async (providerId: string) => {
    const token = await getToken()
    if (token) {
      startSync(providerId as CRMProvider, token)
      localStorage.setItem(`last_sync_${providerId}`, new Date().toISOString())
    }
  }

  const handleDisconnectCRM = async () => {
    if (!selectedProvider) return
    const token = await getToken()
    if (!token) return
    try {
      await disconnect(selectedProvider as CRMProvider, token)
      await fetchConnections(token)
      showToast(`${selectedProvider} disconnected`, 'success')
    } catch (error) {
      showToast('Failed to disconnect CRM', 'error')
    }
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="relative min-h-0 w-full">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[min(420px,45vh)] opacity-40"
            style={{
              background:
                'radial-gradient(ellipse 80% 60% at 50% -20%, rgba(139,92,246,0.18), transparent 55%), radial-gradient(ellipse 50% 40% at 100% 0%, rgba(229,57,53,0.1), transparent 50%)',
            }}
            aria-hidden
          />
          <div className="relative mx-auto w-full max-w-[min(100%,92rem)] space-y-8 px-6 py-8 pb-16 lg:px-8">

          {/* Toast Notification */}
          {toast && (
            <div className="fixed top-8 left-1/2 -translate-x-1/2 z-[100] animate-slide-up">
              <div className={`flex items-center gap-2.5 px-5 py-3 rounded-2xl shadow-card border ${
                toast.type === 'success'
                  ? 'bg-card border-success/30 text-success'
                  : 'bg-card border-destructive/30 text-destructive'
              }`}>
                {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                <span className="font-bold text-sm">{toast.message}</span>
              </div>
            </div>
          )}

          {/* Header — aligned with Training / Leads width */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
              <TrainingFlowBackButton href="/settings" ariaLabel="Back to settings" className="mt-1 shrink-0" />
              <div className="min-w-0">
                <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-violet-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-200">
                  <Plug className="h-3 w-3" />
                  Data connections
                </div>
                <h1 className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">
                  CRM Integrations
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                  Connect your CRM so leads sync into SalesNest — then practice on real prospects from{' '}
                  <button
                    type="button"
                    onClick={() => router.push('/leads')}
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    Train on leads
                  </button>
                  .
                </p>
              </div>
            </div>
          </div>

          {/* Stats — bento-style cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            {[
              { label: 'Connected', value: stats.connected, icon: CheckCircle2, hint: 'Active pipes' },
              { label: 'Total leads', value: stats.totalLeads, icon: Users, hint: 'Mapped in app' },
              { label: 'Pending setup', value: stats.pending, icon: Clock, hint: 'Not linked yet' },
              { label: 'Synced (24h)', value: stats.last24h, icon: RefreshCw, hint: 'Recent activity' },
            ].map(({ label, value, icon: Icon, hint }) => (
              <div
                key={label}
                className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#161c2c]/90 via-card to-[#121826] p-4 shadow-lg sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{label}</span>
                  <Icon className="h-3.5 w-3.5 text-zinc-600" aria-hidden />
                </div>
                <p className="mt-2 text-2xl font-black tabular-nums text-zinc-50">{value}</p>
                <p className="mt-1 text-[11px] text-zinc-500">{hint}</p>
              </div>
            ))}
          </div>

          {/* Integration Cards */}
          {isInitializing ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-border/80 bg-card/50 py-20 text-muted-foreground">
              <Loader2 className="mb-3 h-8 w-8 animate-spin" />
              <p className="text-sm font-medium">Loading integrations…</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
              {integrationCards.map((card) => (
                <CRMCard
                  key={card.id}
                  data={card}
                  onConnect={() => handleConnect(card.id)}
                  onSync={() => handleSync(card.id)}
                  onManage={() => { setSelectedProvider(card.id); setShowManageModal(true) }}
                  isManualSyncing={manualSyncingId === card.id}
                  isConnecting={isConnecting === card.id}
                  // FUB-specific props
                  showFubInput={showFubInput && card.id === 'followupboss'}
                  fubApiKey={card.id === 'followupboss' ? fubApiKey : ''}
                  showFubKeyText={showFubKeyText}
                  onFubApiKeyChange={setFubApiKey}
                  onFubKeyVisibilityToggle={() => setShowFubKeyText(v => !v)}
                  onFubCancel={handleCancelFubInput}
                />
              ))}

              {/* Request Integration Card */}
              <div
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setShowRequestModal(true)
                  }
                }}
                className="group flex min-h-[220px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary/35 bg-gradient-to-br from-primary/5 via-transparent to-violet-500/5 p-6 text-center transition-all hover:border-primary/55 hover:shadow-[0_20px_60px_-24px_rgba(229,57,53,0.35)]"
                onClick={() => setShowRequestModal(true)}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 transition-colors group-hover:bg-primary/15">
                  <MessageSquare className="h-6 w-6 text-primary" />
                </div>
                <h3 className="mt-4 font-bold text-foreground">Don&apos;t see your CRM?</h3>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                  Tell us which system you use — we prioritize the roadmap by demand.
                </p>
                <span className="mt-4 text-xs font-bold uppercase tracking-wide text-primary">Request integration →</span>
              </div>
            </div>
          )}
          </div>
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

      {showManageModal && selectedProvider && (
        <ManageCRMModal
          isOpen={showManageModal}
          onClose={() => { setShowManageModal(false); setSelectedProvider(null) }}
          connection={connections.find(c => c.provider === selectedProvider)!}
          provider={selectedProvider as CRMProvider}
          onDisconnect={handleDisconnectCRM}
          onUpdateSettings={async () => {}}
        />
      )}
    </ProtectedRoute>
  )
}

// --- CRM Card Component ---
interface CRMCardProps {
  data: {
    id: string
    name: string
    status: CRMConnectionStatus | 'pending_auth'
    lastSync: string
    leads: number
    hasError: boolean
    errorMessage?: string
    connection?: any
    isApiKeyProvider: boolean
  }
  onConnect: () => void
  onSync: () => void
  onManage: () => void
  isManualSyncing: boolean
  isConnecting: boolean
  // FUB-specific
  showFubInput: boolean
  fubApiKey: string
  showFubKeyText: boolean
  onFubApiKeyChange: (val: string) => void
  onFubKeyVisibilityToggle: () => void
  onFubCancel: () => void
}

function CRMCard({
  data,
  onConnect,
  onSync,
  onManage,
  isManualSyncing,
  isConnecting,
  showFubInput,
  fubApiKey,
  showFubKeyText,
  onFubApiKeyChange,
  onFubKeyVisibilityToggle,
  onFubCancel,
}: CRMCardProps) {
  const isSyncing = isManualSyncing || data.status === 'syncing'
  const isConnected = data.status === 'connected' || isSyncing
  const isPending = data.status === 'pending_auth' || isConnecting

  return (
    <div className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br from-card via-card to-[#121826]/80 p-6 shadow-[0_18px_50px_-28px_rgba(0,0,0,0.55)] transition-all hover:border-primary/25 hover:shadow-[0_24px_60px_-28px_rgba(0,0,0,0.45)] ${
      isConnected ? 'border-emerald-500/35' : 'border-border/80'
    }`}>
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-primary/40 to-transparent opacity-80"
        aria-hidden
      />
      {/* Header */}
      <div className="relative z-10 flex justify-between items-start mb-4">
        <div>
          <h3 className="font-bold text-sm text-foreground">{data.name}</h3>
          <div className={`flex items-center gap-1.5 mt-1 text-[11px] font-semibold ${
            isSyncing ? 'text-primary' : isConnected ? 'text-success' : 'text-muted-foreground'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              isSyncing ? 'bg-primary animate-pulse' : isConnected ? 'bg-success' : 'bg-border-strong'
            }`} />
            {isSyncing ? 'Syncing...' : isConnected ? 'Connected' : 'Not Connected'}
          </div>
        </div>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
          isConnected ? 'bg-success/10' : data.isApiKeyProvider ? 'bg-amber-500/10' : 'bg-muted'
        }`}>
          {isSyncing ? (
            <Loader2 className="w-4 h-4 text-primary animate-spin" />
          ) : isConnected ? (
            <CheckCircle2 className="w-4 h-4 text-success" />
          ) : data.isApiKeyProvider ? (
            <Key className="w-4 h-4 text-amber-500" />
          ) : (
            <Plug className="w-4 h-4 text-muted-foreground" />
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="space-y-2 mb-4 text-sm">
        <div className="flex justify-between items-center">
          <span className="text-muted-foreground text-xs">Last Sync</span>
          <span className="font-semibold text-foreground text-xs">{data.lastSync}</span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-muted-foreground text-xs">Leads Mapped</span>
          <span className="font-semibold text-foreground text-xs">{data.leads}</span>
        </div>
      </div>

      {/* FUB API Key Input — shown inline when user clicks Connect */}
      {data.isApiKeyProvider && showFubInput && !isConnected && (
        <div className="mb-3 space-y-2">
          <p className="text-[11px] text-muted-foreground">
            Find your key in{' '}
            <span className="font-semibold text-foreground">FUB Admin → Settings → API</span>
          </p>
          <div className="relative">
            <input
              type={showFubKeyText ? 'text' : 'password'}
              placeholder="fub-xxxxxxxxxxxxxxxx"
              value={fubApiKey}
              onChange={(e) => onFubApiKeyChange(e.target.value)}
              autoFocus
              className="w-full px-3 py-2 pr-9 text-xs rounded-xl border border-border bg-muted
                text-foreground placeholder:text-muted-foreground/50 focus:outline-none
                focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition-all"
            />
            <button
              type="button"
              onClick={onFubKeyVisibilityToggle}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            >
              {showFubKeyText
                ? <EyeOff className="w-3.5 h-3.5" />
                : <Eye className="w-3.5 h-3.5" />
              }
            </button>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        {isConnected ? (
          <>
            <button
              onClick={onSync}
              disabled={isSyncing}
              className="flex-1 bg-primary text-white py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5
                shadow-btn-3d transition-all duration-100 hover:brightness-110
                active:shadow-btn-3d-active active:translate-y-[3px]
                disabled:opacity-50 disabled:cursor-not-allowed disabled:active:translate-y-0 disabled:active:shadow-btn-3d"
            >
              {isSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {isSyncing ? 'Syncing...' : 'Sync Now'}
            </button>
            <button
              onClick={onManage}
              className="w-10 bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground rounded-xl flex items-center justify-center transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
          </>
        ) : (
          <>
            <button
              onClick={onConnect}
              disabled={isPending}
              className={`flex-1 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                isPending
                  ? 'bg-muted text-muted-foreground cursor-not-allowed'
                  : 'bg-card text-foreground border border-border shadow-[0_3px_0_0_hsl(var(--border))] hover:bg-muted active:shadow-[0_1px_0_0_hsl(var(--border))] active:translate-y-[2px]'
              }`}
            >
              {isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : data.isApiKeyProvider && showFubInput ? (
                <Key className="w-3.5 h-3.5" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              {isPending
                ? 'Connecting...'
                : data.isApiKeyProvider && showFubInput
                  ? 'Submit Key'
                  : 'Connect'
              }
            </button>

            {/* Cancel button — only shown when FUB input is visible */}
            {data.isApiKeyProvider && showFubInput && (
              <button
                onClick={onFubCancel}
                className="w-10 bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground rounded-xl flex items-center justify-center transition-colors text-xs font-bold"
              >
                ✕
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}