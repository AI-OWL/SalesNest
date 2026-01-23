'use client'

/**
 * CRM Integrations Settings Page
 *
 * Features:
 * - Working Back Button
 * - List connected CRMs
 * - Add new CRM (Modal)
 */
import { useEffect, useState, useMemo } from 'react'
import { useRouter } from 'next/navigation' // Import useRouter
import { AppShell } from '@/components/layout/AppShell'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { ConnectionSuccessModal } from '@/features/crm/components/Connectionsuccessmodal'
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
  Shield
} from 'lucide-react'

// Helper for date formatting
const formatTimeAgo = (dateString?: string) => {
  if (!dateString) return 'Never'
  const date = new Date(dateString)
  const now = new Date()
  const diffInHours = Math.abs(now.getTime() - date.getTime()) / 36e5
  
  if (diffInHours < 1) return 'Just now'
  if (diffInHours < 24) return `${Math.floor(diffInHours)}h ago`
  return `${Math.floor(diffInHours / 24)}d ago`
}

export default function IntegrationsPage() {
  const router = useRouter() // Initialize router
  const { getToken } = useAuthStore()
  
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
  } = useCRMStore()

  // Modal States
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)
  
  const [connectedProvider, setConnectedProvider] = useState<string>('')
  const [isInitializing, setIsInitializing] = useState(true)

  // 1. Initial Data Fetch
  useEffect(() => {
    const initData = async () => {
      const token = await getToken()
      if (token) {
        await Promise.all([
          fetchProviders(token),
          fetchConnections(token)
        ])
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

  // 3. Compute Stats
  const stats = useMemo(() => {
    return {
      connected: connections.filter(c => c.status === 'connected').length,
      totalLeads: connections.reduce((acc, curr) => acc + (curr.last_sync_leads_count || 0), 0), 
      pending: providers.length - connections.length,
      recentSyncs: connections.filter(c => {
        if (!c.last_sync_at) return false
        const hours = (new Date().getTime() - new Date(c.last_sync_at).getTime()) / 36e5
        return hours <= 24
      }).length
    }
  }, [connections, providers])

  // 4. Map Providers
  const integrationCards = useMemo(() => {
    return providers.map(provider => {
      const connection = connections.find(c => c.provider === provider.id)
      let displayStatus: CRMConnectionStatus | 'pending_auth' = 'disconnected'
      
      if (connecting === provider.id) {
        displayStatus = 'pending_auth'
      } else if (connection) {
        displayStatus = connection.status 
      }

      return {
        id: provider.id,
        name: provider.name,
        status: displayStatus,
        lastSync: connection?.last_sync_at ? formatTimeAgo(connection.last_sync_at) : 'Never',
        leads: connection?.last_sync_leads_count || 0,
        hasError: connection?.status === 'error' || !!connection?.last_sync_error,
        errorMessage: connection?.last_sync_error,
      }
    })
  }, [providers, connections, connecting])

  // Handlers
  const handleConnect = async (providerId: string) => {
    const token = await getToken()
    if (token) {
      await startOAuthFlow(providerId as CRMProvider, token)
    }
  }

  const handleSync = async (providerId: string) => {
    const token = await getToken()
    if (token) {
      startSync(providerId as CRMProvider, token)
    }
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="flex-1 overflow-auto bg-gray-50/50 relative">
          <div className="max-w-7xl mx-auto p-8 space-y-8">
            
            {/* Header Section */}
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                {/* Back Button with onClick handler */}
                <button 
                  onClick={() => router.back()}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors group"
                >
                  <ArrowLeft className="w-6 h-6 text-purple-600 group-hover:-translate-x-1 transition-transform" />
                </button>
                <h1 className="text-3xl font-bold text-purple-600 tracking-tight">CRM INTEGRATIONS</h1>
              </div>
              <p className="text-gray-600 ml-11 text-lg">
                Connect and sync your customer relationship management systems
              </p>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatsCard 
                title="Connected CRMs" 
                value={stats.connected.toString()} 
                icon={<CheckCircle2 className="w-6 h-6 text-purple-600" />} 
              />
              <StatsCard 
                title="Total Leads" 
                value={stats.totalLeads.toString()} 
                icon={<Users className="w-6 h-6 text-purple-600" />} 
              />
              <StatsCard 
                title="Available Setup" 
                value={stats.pending.toString()} 
                icon={<Clock className="w-6 h-6 text-purple-600" />} 
              />
              <StatsCard 
                title="Last 24h Syncs" 
                value={stats.recentSyncs.toString()} 
                icon={<RefreshCw className="w-6 h-6 text-purple-600" />} 
              />
            </div>

            {/* Main Content Area */}
            <div className="border border-purple-200 rounded-xl p-6 bg-white shadow-sm min-h-[600px]">
              
              {/* Tabs & Add Button */}
              <div className="flex justify-between items-center mb-8">
                <div className="flex bg-gray-100/50 p-1 rounded-full">
                  <button className="px-6 py-2 bg-purple-700 text-white rounded-full font-medium shadow-md">
                    CRM Overview
                  </button>
                  <button className="px-6 py-2 text-gray-500 font-medium hover:text-purple-600 transition-colors">
                    Sync Activity
                  </button>
                  <button className="px-6 py-2 text-gray-500 font-medium hover:text-purple-600 transition-colors">
                    Global Settings
                  </button>
                </div>
                <button 
                  onClick={() => setShowAddModal(true)}
                  className="flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors text-gray-700 font-medium"
                >
                  <Plus className="w-4 h-4" />
                  Add New CRM
                </button>
              </div>

              {/* CRM Grid */}
              {isInitializing ? (
                <div className="flex justify-center items-center h-64">
                   <Loader2 className="w-8 h-8 text-purple-600 animate-spin" />
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {integrationCards.map((card) => (
                    <CRMCard 
                      key={card.id} 
                      data={card} 
                      onConnect={() => handleConnect(card.id)}
                      onSync={() => handleSync(card.id)}
                      isManualSyncing={manualSyncingId === card.id}
                    />
                  ))}
                  
                  {integrationCards.length === 0 && (
                    <div className="col-span-full text-center py-12 text-gray-500">
                      No CRM providers found.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          
          {/* Internal Add CRM Modal */}
          {showAddModal && (
            <AddCRMModal 
              onClose={() => setShowAddModal(false)} 
            />
          )}
        </div>
      </AppShell>
       
      <ConnectionSuccessModal
        isOpen={showSuccessModal}
        providerName={connectedProvider}
        onClose={() => setShowSuccessModal(false)}
      />
    </ProtectedRoute>
  )
}

// --- Helper Components ---

function StatsCard({ title, value, icon }: { title: string, value: string, icon: React.ReactNode }) {
  return (
    <div className="bg-purple-50/50 border border-purple-200 rounded-xl p-5 flex justify-between items-start hover:shadow-md transition-shadow">
      <div className="space-y-1">
        <h3 className="font-semibold text-gray-900">{title}</h3>
        <p className="text-3xl font-bold text-purple-600">{value}</p>
      </div>
      <div className="p-2 bg-white rounded-full shadow-sm">
        {icon}
      </div>
    </div>
  )
}

interface CRMCardProps {
  data: {
    id: string
    name: string
    status: CRMConnectionStatus | 'pending_auth'
    lastSync: string
    leads: number
    hasError: boolean
    errorMessage?: string
  }
  onConnect: () => void
  onSync: () => void
  isManualSyncing: boolean
}

function CRMCard({ data, onConnect, onSync, isManualSyncing }: CRMCardProps) {
  const isConnected = data.status === 'connected' || data.status === 'syncing'
  const isSyncingStatus = data.status === 'syncing'
  const isPendingAuth = data.status === 'pending_auth'
  const isError = data.status === 'error'
  const isDisconnected = data.status === 'disconnected'
  const showSyncLoader = isManualSyncing || isSyncingStatus

  return (
    <div className={`p-5 rounded-xl border ${isError ? 'border-red-100 bg-red-50/30' : isPendingAuth ? 'border-orange-100 bg-orange-50/30' : 'border-gray-200 bg-white'} hover:shadow-lg transition-all duration-200`}>
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="font-bold text-lg text-gray-900">{data.name}</h3>
          <div className={`text-sm font-medium flex items-center gap-2 ${isError ? 'text-red-500' : isPendingAuth ? 'text-orange-500' : isConnected ? 'text-green-500' : 'text-gray-500'}`}>
            {isError ? 'Connection Error' : isPendingAuth ? 'Connecting...' : isSyncingStatus ? 'Syncing...' : isConnected ? 'Connected' : 'Not Connected'}
          </div>
        </div>
        <div>
           {isConnected && !isSyncingStatus && <CheckCircle2 className="w-6 h-6 text-green-500" />}
           {(isPendingAuth || isSyncingStatus) && <Clock className="w-6 h-6 text-orange-400 animate-pulse" />}
           {isError && <AlertCircle className="w-6 h-6 text-red-500" />}
           {isDisconnected && <Plug className="w-6 h-6 text-gray-300" />}
        </div>
      </div>
      <div className="space-y-2 mb-6">
        <div className="flex justify-between text-sm">
          <span className="text-gray-500">Last Sync</span>
          <span className="font-medium text-gray-900">{data.lastSync}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-gray-500">Leads Mapped</span>
          <span className="font-medium text-gray-900">{data.leads}</span>
        </div>
        {isError && data.errorMessage && (
          <div className="mt-2 text-xs text-red-600 bg-red-100 p-2 rounded">
            {data.errorMessage}
          </div>
        )}
      </div>
      <div className="flex gap-2">
        {isConnected && !isError && (
          <>
            <button onClick={onSync} disabled={showSyncLoader} className="flex-1 bg-purple-500 hover:bg-purple-600 disabled:bg-purple-300 text-white py-2 rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2">
              {showSyncLoader ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Sync Now'}
            </button>
            <button className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"><Settings className="w-5 h-5" /></button>
          </>
        )}
        {isDisconnected && (
           <button onClick={onConnect} className="flex-1 bg-white border border-purple-200 text-purple-600 hover:bg-purple-50 py-2 rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2">
             <Plus className="w-4 h-4" /> Connect
           </button>
        )}
        {isPendingAuth && (
           <button disabled className="flex-1 bg-gray-100 text-gray-400 py-2 rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2 cursor-not-allowed">
             <Loader2 className="w-4 h-4 animate-spin" /> Connecting...
           </button>
        )}
        {isError && (
          <button onClick={onConnect} className="flex-1 bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2">
            <RotateCcw className="w-4 h-4" /> Reconnect
          </button>
        )}
      </div>
    </div>
  )
}

// --- Internal AddCRMModal Component ---

function AddCRMModal({ onClose }: { onClose: () => void }) {
  const [formData, setFormData] = useState({
    instanceUrl: '',
    apiKey: '',
    apiSecret: ''
  })

  // Prevent click propagation
  const handleContentClick = (e: React.MouseEvent) => {
    e.stopPropagation()
  }

  return (
    <div 
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={handleContentClick}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <h2 className="text-xl font-bold text-gray-900 tracking-tight">ADD NEW CRM INTEGRATION</h2>
          <button 
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          
          <div className="bg-purple-50 border border-purple-200 border-dashed rounded-xl p-4 flex gap-4">
            <div className="p-2 bg-white rounded-full h-fit shadow-sm">
              <Shield className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 text-sm mb-1">Secure Connection</h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                Connect your Pipedrive account to sync leads and training data. 
                All credentials are encrypted and stored securely.
              </p>
            </div>
          </div>

          {/* Form Fields - Updated with autoComplete fixes */}
          <form className="space-y-4" autoComplete="off">
            {/* Hidden inputs to manage browser autofill heuristics */}
            <input type="text" className="hidden" style={{ display: 'none' }} />
            <input type="password" className="hidden" style={{ display: 'none' }} />

            <div className="space-y-2">
              <label className="text-sm font-semibold text-gray-700">Instance URL</label>
              <input 
                type="text" 
                name="crm_instance_url"
                autoComplete="off"
                placeholder="https://your-company.pipeline.com"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10 outline-none transition-all text-sm placeholder:text-gray-400"
                value={formData.instanceUrl}
                onChange={(e) => setFormData({...formData, instanceUrl: e.target.value})}
              />
            </div>
            
            <div className="space-y-2">
              <label className="text-sm font-semibold text-gray-700">API Key</label>
              <input 
                type="text" 
                name="crm_api_key"
                autoComplete="off"
                placeholder="Enter your API Key"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10 outline-none transition-all text-sm placeholder:text-gray-400"
                value={formData.apiKey}
                onChange={(e) => setFormData({...formData, apiKey: e.target.value})}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-semibold text-gray-700">API Secret</label>
              <input 
                type="password" 
                name="crm_api_secret"
                autoComplete="new-password"
                placeholder="Enter your API Secret"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10 outline-none transition-all text-sm placeholder:text-gray-400"
                value={formData.apiSecret}
                onChange={(e) => setFormData({...formData, apiSecret: e.target.value})}
              />
            </div>
          </form>

          <div className="bg-sky-50 rounded-xl p-4 border border-sky-100">
             <div className="flex gap-2 items-start">
               <h4 className="font-bold text-xs text-gray-900 uppercase tracking-wider mb-1">Tooltip: Find Your Credentials?</h4>
             </div>
             <p className="text-xs text-gray-600">
               Visit your Pipedrive admin panel to generate API credentials.
             </p>
          </div>

        </div>

        {/* Footer */}
        <div className="p-6 pt-0 space-y-4">
          <div className="flex gap-3">
            <button onClick={onClose} className="flex-1 px-4 py-3 rounded-xl border border-gray-200 font-semibold text-gray-700 hover:bg-gray-50 transition-colors">
              Cancel
            </button>
            <button className="flex-1 px-4 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold shadow-lg shadow-purple-600/20 transition-all flex items-center justify-center gap-2">
              <Plus className="w-5 h-5" /> Connect CRM
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}