'use client'

/**
 * CRM Integrations Panel
 *
 * Main component for managing CRM integrations with search, stats, and grid layout.
 */
import { useEffect, useState } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useCRMStore } from '@/store/crmStore'
import { CRMConnectionCard } from './CRMConnectionCard'
import { CRMSyncProgress } from './CRMSyncProgress'
import { RequestIntegrationModal, IntegrationRequest } from './Requestintegrationmodal'
import { submitIntegrationRequest } from '@/features/crm/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Loader2, AlertCircle, Link2, Search, Flame } from 'lucide-react'
import type { CRMProvider } from '@/types'

export function CRMSettingsPanel() {
  const { getToken, session, initialized } = useAuthStore()
  const {
    providers,
    connections,
    loading,
    connecting,
    syncing,
    syncProgress,
    error,
    fetchProviders,
    fetchConnections,
    startOAuthFlow,
    connectAPIKey,
    disconnect,
    startSync,
    clearError,
    getConnection,
  } = useCRMStore()

  const [searchQuery, setSearchQuery] = useState('')
  const [showRequestModal, setShowRequestModal] = useState(false)
  const [integrationRequestSuccess, setIntegrationRequestSuccess] = useState<string | null>(null)

  // Load providers and connections on mount
  useEffect(() => {
    if (!initialized || !session) return

    const loadData = async () => {
      const token = await getToken()
      if (token) {
        console.log('Fetching CRM providers and connections...')
        await fetchProviders(token)
        await fetchConnections(token)
        console.log('Providers loaded:', providers)
        console.log('Connections loaded:', connections)
      }
    }

    loadData()
  }, [initialized, session])

  const handleConnect = async (provider: CRMProvider) => {
    const token = await getToken()
    if (!token) return

    startOAuthFlow(provider, token)
  }

  const handleConnectAPIKey = async (provider: CRMProvider, apiKey: string) => {
    const token = await getToken()
    if (!token) return

    connectAPIKey(provider, apiKey, token)
  }

  const handleDisconnect = async (provider: CRMProvider) => {
    const token = await getToken()
    if (!token) return

    disconnect(provider, token)
  }

  const handleSync = async (provider: CRMProvider) => {
    const token = await getToken()
    if (!token) return

    startSync(provider, token)
  }

  const handleRequestSubmit = async (data: IntegrationRequest) => {
    const token = await getToken()
    if (!token) {
      throw new Error('Please sign in to submit a request.')
    }
    await submitIntegrationRequest(data, { token })
    setIntegrationRequestSuccess(
      `We received your request for "${data.name}". We will email you if we need more detail.`
    )
  }

  // Filter providers by search
  const filteredProviders = providers.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.description.toLowerCase().includes(searchQuery.toLowerCase())
  )

  // Separate connected and available providers
  const connectedProviders = filteredProviders.filter(p => {
    const conn = getConnection(p.id)
    return conn?.status === 'connected'
  })

  const availableProviders = filteredProviders.filter(p => {
    const conn = getConnection(p.id)
    return !conn || conn.status !== 'connected'
  })

  // Get provider name for sync progress
  const syncingProviderName = syncing
    ? providers.find((p) => p.id === syncing)?.name || syncing
    : ''

  return (
    <div className="space-y-6">
      {/* Header with Stats */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold">CRM Integrations</h1>
          <p className="text-muted-foreground mt-1">
            Connect your tools to enhance sales training
          </p>
        </div>

        {/* Stats Cards */}
        <div className="flex gap-3">
          <div className="bg-card rounded-lg border border-crm-accent px-5 py-3 min-w-[140px]">
            <div className="text-xs text-muted-foreground mb-1">Total Practice Sessions</div>
            <div className="text-2xl font-bold">34</div>
          </div>
          <div className="bg-card rounded-lg border border-crm-accent px-5 py-3 min-w-[140px]">
            <div className="text-xs text-muted-foreground mb-1">Avg Score</div>
            <div className="text-2xl font-bold">85<span className="text-sm text-muted-foreground">/100</span></div>
          </div>
          <div className="bg-card rounded-lg border border-crm-accent px-5 py-3 min-w-[140px]">
            <div className="text-xs text-muted-foreground mb-1">Rank</div>
            <div className="text-2xl font-bold">#5</div>
          </div>
          <div className="bg-card rounded-lg border px-5 py-3 min-w-[140px]">
            <div className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
              <Flame className="w-3 h-3 text-rose-500" />
              Day Streak
            </div>
            <div className="text-2xl font-bold">7 days</div>
          </div>
        </div>
      </div>

      {/* Main Card Container */}
      <div className="bg-card rounded-xl border border-crm-accent p-6">
        {/* Connected/Available Summary Cards */}
        <div className="grid grid-cols-2 gap-4 max-w-2xl mb-6">
          <div className="bg-card rounded-xl border border-crm-accent p-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-crm-accent flex items-center justify-center">
                <svg className="w-7 h-7 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
              </div>
              <div>
                <div className="text-4xl font-bold">{connectedProviders.length}</div>
                <div className="text-sm text-crm-accent font-medium">Connected</div>
              </div>
            </div>
          </div>
          
          <div className="bg-card rounded-xl border border-crm-accent p-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-crm-accent flex items-center justify-center">
                <svg className="w-7 h-7 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
                </svg>
              </div>
              <div>
                <div className="text-4xl font-bold">{availableProviders.length}</div>
                <div className="text-sm text-crm-accent font-medium">Available</div>
              </div>
            </div>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search integrations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Error Alert */}
        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Sync Progress */}
        {syncProgress && (
          <div className="mb-6">
            <CRMSyncProgress
              provider={syncingProviderName}
              progress={syncProgress}
            />
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        )}

        {/* Providers Grid */}
        {!loading && filteredProviders.length > 0 && (
          <div className="grid grid-cols-3 gap-5">
            {filteredProviders.map((provider) => {
              const connection = getConnection(provider.id)
              const isSyncing = syncing === provider.id
              const isConnecting = connecting === provider.id

              return (
                <CRMConnectionCard
                  key={provider.id}
                  provider={provider}
                  connection={connection}
                  isSyncing={isSyncing}
                  isConnecting={isConnecting}
                  onConnect={handleConnect}
                  onConnectAPIKey={handleConnectAPIKey}
                  onDisconnect={handleDisconnect}
                  onSync={handleSync}
                />
              )
            })}
          </div>
        )}

        {/* Empty State */}
        {!loading && filteredProviders.length === 0 && (
          <div className="text-center py-12">
            {searchQuery ? (
              <div className="text-muted-foreground">
                <p>No integrations found matching "{searchQuery}"</p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-muted-foreground">No CRM integrations available.</p>
                <p className="text-sm text-muted-foreground">
                  Check your backend API at <code className="bg-muted px-2 py-1 rounded">/api/crm/providers</code>
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Request Integration Section */}
      <div className="bg-card rounded-xl border-2 border-dashed border-crm-accent p-8 text-center">
        {integrationRequestSuccess && (
          <Alert className="mb-4 text-left border-success/40 bg-success/5">
            <AlertDescription className="text-foreground">{integrationRequestSuccess}</AlertDescription>
          </Alert>
        )}
        <h3 className="text-lg font-bold mb-2">Don't see your tool?</h3>
        <p className="text-muted-foreground mb-4">
          Let us know which integrations you'd like to see next.
        </p>
        <Button 
          variant="outline"
          onClick={() => {
            setIntegrationRequestSuccess(null)
            setShowRequestModal(true)
          }}
          className="text-crm-accent border-crm-accent hover:bg-crm-accent hover:text-white"
        >
          Request an Integration →
        </Button>
      </div>

      {/* Request Integration Modal */}
      <RequestIntegrationModal
        isOpen={showRequestModal}
        onClose={() => setShowRequestModal(false)}
        onSubmit={handleRequestSubmit}
      />
    </div>
  )
}