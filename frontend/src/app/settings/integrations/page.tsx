'use client'

/**
 * CRM Integrations Settings Page
 * Features:
 * - Persistent Sync/Lead stats via localStorage fallback
 * - Real-time loading animations for Connect/Sync/Disconnect
 * - Integrated Request Integration Modal
 * - Automated cache seeding on initialization
 */
import { useEffect, useState, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { AppShell } from '@/components/layout/AppShell'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { ConnectionSuccessModal } from '@/features/crm/components/Connectionsuccessmodal'
import { ManageCRMModal } from '@/features/crm/components/ManageCRMModal'
import { RequestIntegrationModal } from '@/features/crm/components/Requestintegrationmodal'
import { useCRMStore } from '@/store/crmStore'
import { useAuthStore } from '@/store/authStore'
import type { CRMProvider, CRMConnectionStatus } from '@/types'
import { 
  ArrowLeft, 
  CheckCircle2, 
  Clock, 
  RotateCcw, 
  Settings, 
  Plus, 
  Users, 
  RefreshCw, 
  AlertCircle,
  Plug,
  Loader2,
  X,
  Shield,
  MessageSquare
} from 'lucide-react'

// --- Custom Toast Hook for Feedback ---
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
    startSync,
    disconnect,
  } = useCRMStore()

  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showManageModal, setShowManageModal] = useState(false)
  const [showRequestModal, setShowRequestModal] = useState(false)
  const [selectedProvider, setSelectedProvider] = useState<string | null>(null)
  
  const [connectedProvider, setConnectedProvider] = useState<string>('')
  const [isInitializing, setIsInitializing] = useState(true)
  const [isConnecting, setIsConnecting] = useState<string | null>(null)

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
    setIsConnecting(providerId)
    const token = await getToken()
    if (token) {
      try {
        await startOAuthFlow(providerId as CRMProvider, token)
      } catch (error) {
        showToast(`Failed to connect ${providerId}`, 'error')
        setIsConnecting(null)
      }
    }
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
        <div className="flex-1 overflow-auto bg-gradient-to-br from-primary/5 via-white to-primary/5 relative">
          
          {/* Toast Notification */}
          {toast && (
            <div className="fixed top-8 left-1/2 -translate-x-1/2 z-[100] animate-in slide-in-from-top-4 duration-300">
              <div className={`flex items-center gap-3 px-6 py-3.5 rounded-2xl shadow-2xl border-2 ${
                toast.type === 'success' 
                  ? 'bg-green-50 border-green-300 text-green-800' 
                  : 'bg-red-50 border-red-300 text-red-800'
              }`}>
                {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                <span className="font-bold text-sm uppercase tracking-wider">{toast.message}</span>
              </div>
            </div>
          )}

          <div className="max-w-7xl mx-auto p-8 space-y-8">
            
            {/* Header */}
            <div className="space-y-2">
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => router.back()} 
                  className="p-2.5 bg-card hover:bg-primary/5 rounded-full shadow-md hover:shadow-lg transition-all group border border-primary/10"
                >
                  <ArrowLeft className="w-6 h-6 text-primary group-hover:-translate-x-1 transition-transform" />
                </button>
                <div>
                  <h1 className="text-3xl font-black text-primary tracking-tight uppercase">CRM Integrations</h1>
                  <p className="text-sm text-muted-foreground font-medium mt-0.5">Connect and sync your customer relationship management systems</p>
                </div>
              </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatsCard 
                title="Connected CRMs" 
                value={stats.connected} 
                icon={<CheckCircle2 className="w-6 h-6 text-primary" />} 
              />
              <StatsCard 
                title="Total Leads" 
                value={stats.totalLeads} 
                icon={<Users className="w-6 h-6 text-primary" />} 
              />
              <StatsCard 
                title="Pending Setup" 
                value={stats.pending} 
                icon={<Clock className="w-6 h-6 text-primary" />} 
              />
              <StatsCard 
                title="Last 24h Syncs" 
                value={stats.last24h} 
                icon={<RefreshCw className="w-6 h-6 text-primary" />} 
              />
            </div>

            {/* Main Content */}
            <div className="bg-card border-2 border-primary/10 rounded-3xl p-10 shadow-xl min-h-[600px]">
              {isInitializing ? (
                <div className="flex flex-col justify-center items-center h-96 space-y-4">
                  <Loader2 className="w-12 h-12 text-primary animate-spin" />
                  <p className="text-sm text-muted-foreground font-medium">Loading integrations...</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {integrationCards.map((card) => (
                    <CRMCard 
                      key={card.id} 
                      data={card} 
                      onConnect={() => handleConnect(card.id)}
                      onSync={() => handleSync(card.id)}
                      onManage={() => { setSelectedProvider(card.id); setShowManageModal(true); }}
                      isManualSyncing={manualSyncingId === card.id}
                      isConnecting={isConnecting === card.id}
                    />
                  ))}

                  {/* Request Integration Card */}
                  <div 
                    className="p-8 rounded-3xl border-2 border-dashed border-primary/20 bg-primary/5 flex flex-col items-center justify-center text-center space-y-4 hover:border-primary hover:bg-primary/10 hover:shadow-xl transition-all duration-300 group cursor-pointer" 
                    onClick={() => setShowRequestModal(true)}
                  >
                    <div className="p-4 bg-card rounded-2xl shadow-lg group-hover:scale-110 group-hover:shadow-xl transition-all">
                      <MessageSquare className="w-8 h-8 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-bold text-foreground text-lg">Don't see your CRM?</h3>
                      <p className="text-xs text-muted-foreground mt-1 font-medium">Request a new integration</p>
                    </div>
                    <button className="text-sm font-bold text-primary group-hover:underline underline-offset-4 uppercase tracking-wider">Submit Request</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </AppShell>
       
      <ConnectionSuccessModal isOpen={showSuccessModal} providerName={connectedProvider} onClose={() => setShowSuccessModal(false)} />

      <RequestIntegrationModal
        isOpen={showRequestModal}
        onClose={() => setShowRequestModal(false)}
        onSubmit={(data) => {
          showToast(`Request sent for ${data.name}!`, 'success');
        }}
      />

      {showManageModal && selectedProvider && (
        <ManageCRMModal
          isOpen={showManageModal}
          onClose={() => { setShowManageModal(false); setSelectedProvider(null); }}
          connection={connections.find(c => c.provider === selectedProvider)!}
          provider={selectedProvider as CRMProvider}
          onDisconnect={handleDisconnectCRM}
          onUpdateSettings={async () => {}}
        />
      )}
    </ProtectedRoute>
  )
}

// Stats Card Component
function StatsCard({ title, value, icon }: { title: string, value: number, icon: React.ReactNode }) {
  return (
    <div className="bg-card border-2 border-primary/10 rounded-2xl p-6 flex justify-between items-start shadow-md hover:shadow-xl hover:border-primary/20 transition-all duration-300 group">
      <div className="space-y-2">
        <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{title}</h3>
        <p className="text-3xl font-black text-primary group-hover:scale-110 transition-transform">{value}</p>
      </div>
      <div className="p-3 bg-primary/5 rounded-xl group-hover:bg-primary/10 transition-colors">
        {icon}
      </div>
    </div>
  )
}

// CRM Card Component
function CRMCard({ data, onConnect, onSync, onManage, isManualSyncing, isConnecting }: any) {
  //  FIXED: Include syncing states properly
  const isSyncing = isManualSyncing || data.status === 'syncing'
  const isConnected = data.status === 'connected' || isSyncing
  const isPending = data.status === 'pending_auth' || isConnecting
  const showSyncLoader = isSyncing

  return (
    <div className={`p-8 rounded-3xl border-2 transition-all duration-300 ${
      isSyncing
        ? 'bg-gradient-to-br from-primary/10 to-primary/5 border-primary/30 shadow-lg'
        : isConnected 
          ? 'bg-gradient-to-br from-green-50 to-emerald-50/30 border-green-200 hover:border-green-300 hover:shadow-2xl' 
          : isPending
            ? 'bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20 animate-pulse'
            : 'bg-card border-primary/10 hover:border-primary/20 hover:shadow-xl'
    }`}>
      <div className="flex justify-between items-start mb-6">
        <div className="space-y-1.5">
          <h3 className="font-black text-xl text-foreground tracking-tight">{data.name}</h3>
          <div className={`flex items-center gap-2 text-[10px] font-black uppercase tracking-widest ${
            isSyncing ? 'text-primary' : isConnected ? 'text-green-600' : 'text-muted-foreground'
          }`}>
            <span className={`w-2 h-2 rounded-full ${
              isSyncing ? 'bg-primary animate-ping' : isConnected ? 'bg-green-500 animate-pulse' : 'bg-border-strong'
            }`} />
            {isSyncing ? 'Syncing...' : isConnected ? 'Connected' : 'Not Connected'}
          </div>
        </div>
        <div className={`p-3 rounded-2xl ${isConnected ? 'bg-card shadow-md' : 'bg-muted'}`}>
          {isSyncing ? (
            <Loader2 className="w-7 h-7 text-primary animate-spin" />
          ) : isConnected ? (
            <CheckCircle2 className="w-7 h-7 text-green-500" />
          ) : (
            <Plug className="w-7 h-7 text-muted-foreground" />
          )}
        </div>
      </div>
      
      <div className="space-y-3 mb-8 text-sm">
        <div className="flex justify-between items-center text-muted-foreground">
          <span className="font-medium">Last Sync</span>
          <span className="font-bold text-foreground">{data.lastSync}</span>
        </div>
        <div className="flex justify-between items-center text-muted-foreground">
          <span className="font-medium">Leads Mapped</span>
          <span className="font-bold text-foreground">{data.leads}</span>
        </div>
      </div>

      <div className="flex gap-3">
        {isConnected ? (
          <>
            <button 
              onClick={onSync} 
              disabled={showSyncLoader} 
              className="flex-1 bg-gradient-to-r from-primary to-primary-hover hover:from-primary-hover hover:to-secondary disabled:from-primary/40 disabled:to-primary/50 text-white py-3 rounded-2xl font-bold text-xs uppercase tracking-widest shadow-lg shadow-primary/30 hover:shadow-xl hover:shadow-primary/40 transition-all flex items-center justify-center gap-2"
            >
              {showSyncLoader ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              {showSyncLoader ? 'Syncing...' : 'Sync Now'}
            </button>
            <button 
              onClick={onManage} 
              className="p-3 bg-card hover:bg-muted text-muted-foreground hover:text-primary rounded-2xl transition-all shadow-md hover:shadow-lg"
            >
              <Settings className="w-5 h-5" />
            </button>
          </>
        ) : (
          <button 
            onClick={onConnect} 
            disabled={isPending} 
            className={`flex-1 py-3 rounded-2xl font-bold text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-md ${
              isPending
                ? 'bg-primary/10 text-primary/40 cursor-not-allowed'
                : 'bg-card border-2 border-primary/20 text-primary hover:bg-primary/5 hover:border-primary hover:shadow-xl'
            }`}
          >
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            {isPending ? 'Connecting...' : 'Connect'}
          </button>
        )}
      </div>
    </div>
  )
}