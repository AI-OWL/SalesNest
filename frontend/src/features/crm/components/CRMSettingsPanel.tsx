'use client'

/**
 * CRM Settings Panel
 *
 * Main component for managing CRM integrations.
 */
import { useEffect } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useCRMStore } from '@/store/crmStore'
import { CRMConnectionCard } from './CRMConnectionCard'
import { CRMSyncProgress } from './CRMSyncProgress'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Loader2, AlertCircle, Link } from 'lucide-react'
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

  // Load providers and connections on mount
  // Wait for auth to be initialized and session to exist
  useEffect(() => {
    if (!initialized || !session) return

    const loadData = async () => {
      const token = await getToken()
      if (token) {
        fetchProviders(token)
        fetchConnections(token)
      }
    }
    loadData()
  }, [initialized, session, getToken, fetchProviders, fetchConnections])

  // Handle OAuth connect
  const handleConnect = (provider: CRMProvider) => {
    getToken().then(token => {
      if (!token) {
        console.error('No auth token available')
        return
      }
      // startOAuthFlow now handles the redirect internally
      startOAuthFlow(provider, token).catch(error => {
        console.error('Failed to start OAuth:', error)
      })
    })
  }

  // Handle API key connect
  const handleConnectAPIKey = async (provider: CRMProvider, apiKey: string) => {
    const token = await getToken()
    if (!token) return

    try {
      await connectAPIKey(provider, apiKey, token)
    } catch (error) {
      console.error('Failed to connect:', error)
    }
  }

  // Handle disconnect
  const handleDisconnect = async (provider: CRMProvider) => {
    const token = await getToken()
    if (!token) return

    try {
      await disconnect(provider, token)
    } catch (error) {
      console.error('Failed to disconnect:', error)
    }
  }

  // Handle sync
  const handleSync = async (provider: CRMProvider) => {
    const token = await getToken()
    if (!token) return

    startSync(provider, token)
  }

  // Get provider name for sync progress
  const syncingProviderName = syncing
    ? providers.find((p) => p.id === syncing)?.name || syncing
    : ''

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold flex items-center gap-2">
          <Link className="w-6 h-6" />
          CRM Integrations
        </h2>
        <p className="text-muted-foreground">
          Connect your CRM to import leads for enrichment and training.
        </p>
      </div>

      {/* Error Alert */}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>
            {error}
            <button
              className="ml-2 underline"
              onClick={clearError}
            >
              Dismiss
            </button>
          </AlertDescription>
        </Alert>
      )}

      {/* Sync Progress */}
      {syncing && (
        <CRMSyncProgress
          progress={syncProgress}
          providerName={syncingProviderName}
        />
      )}

      {/* Loading State */}
      {loading && providers.length === 0 && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      )}

      {/* Provider Cards */}
      <div className="grid gap-4">
        {providers.map((provider) => (
          <CRMConnectionCard
            key={provider.id}
            provider={provider}
            connection={getConnection(provider.id)}
            isSyncing={syncing === provider.id}
            isConnecting={connecting === provider.id}
            onConnect={handleConnect}
            onConnectAPIKey={handleConnectAPIKey}
            onDisconnect={handleDisconnect}
            onSync={handleSync}
          />
        ))}
      </div>

      {/* Empty State */}
      {!loading && providers.length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          <p>No CRM integrations available.</p>
        </div>
      )}
    </div>
  )
}
