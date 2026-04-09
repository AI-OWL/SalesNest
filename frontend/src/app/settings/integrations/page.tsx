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
        <div className="mx-auto max-w-[1280px] space-y-6 px-8 py-8 relative">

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

          {/* Header */}
          <div className="mb-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
            <TrainingFlowBackButton href="/settings" ariaLabel="Back to settings" className="mt-1 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-foreground tracking-tight">
                CRM Integrations
              </h1>
              <p className="text-muted-foreground mt-1">
                Connect and sync your customer relationship management systems
              </p>
            </div>
          </div>

          {/* Stats Row */}
          <div className="bg-card rounded-2xl border border-border shadow-card p-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Connected', value: stats.connected, icon: CheckCircle2 },
                { label: 'Total Leads', value: stats.totalLeads, icon: Users },
                { label: 'Pending Setup', value: stats.pending, icon: Clock },
                { label: 'Synced (24h)', value: stats.last24h, icon: RefreshCw },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="text-center">
                  <div className="flex items-center justify-center gap-1.5 mb-1">
                    <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">{label}</span>
                  </div>
                  <p className="text-xl font-bold text-foreground">{value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Integration Cards */}
          {isInitializing ? (
            <div className="bg-card rounded-2xl border border-border shadow-card p-16 flex flex-col items-center justify-center text-muted-foreground">
              <Loader2 className="w-7 h-7 animate-spin mb-3" />
              <p className="text-sm">Loading integrations...</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
                className="bg-card rounded-2xl border-2 border-dashed border-border p-6 flex flex-col items-center justify-center text-center space-y-3 hover:border-primary/40 hover:shadow-card transition-all cursor-pointer group"
                onClick={() => setShowRequestModal(true)}
              >
                <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                  <MessageSquare className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-foreground">Don't see your CRM?</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">Request a new integration</p>
                </div>
              </div>
            </div>
          )}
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
    <div className={`bg-card rounded-2xl border shadow-card p-6 transition-all hover:shadow-card-hover ${
      isConnected ? 'border-success/30' : 'border-border'
    }`}>
      {/* Header */}
      <div className="flex justify-between items-start mb-4">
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