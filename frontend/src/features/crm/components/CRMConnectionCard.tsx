'use client'

/**
 * CRM Card Component
 *
 * Displays a single CRM provider with connection status and actions.
 */
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import {
  Link2,
  Link2Off,
  RefreshCw,
  Loader2,
  CheckCircle,
  Key,
  Settings,
} from 'lucide-react'
import { GrantPermissionsModal } from './Grantpermissionsmodal'
import { ConnectionSuccessModal } from './Connectionsuccessmodal'
import type { CRMProvider, CRMConnection, CRMProviderInfo } from '@/types'

interface CRMConnectionCardProps {
  provider: CRMProviderInfo
  connection?: CRMConnection
  isSyncing: boolean
  isConnecting: boolean
  onConnect: (provider: CRMProvider) => void
  onConnectAPIKey: (provider: CRMProvider, apiKey: string) => void
  onDisconnect: (provider: CRMProvider) => void
  onSync: (provider: CRMProvider) => void
}

// Provider logos/icons mapping
const PROVIDER_LOGOS: Record<CRMProvider, string> = {
  salesforce: '☁️',
  hubspot: '🟠',
  followupboss: '📋',
}

export function CRMConnectionCard({
  provider,
  connection,
  isSyncing,
  isConnecting,
  onConnect,
  onConnectAPIKey,
  onDisconnect,
  onSync,
}: CRMConnectionCardProps) {
  const [showAPIKeyInput, setShowAPIKeyInput] = useState(false)
  const [apiKey, setAPIKey] = useState('')
  const [showPermissionsModal, setShowPermissionsModal] = useState(false)
  const [showSuccessModal, setShowSuccessModal] = useState(false)

  const isConnected = connection?.status === 'connected'
  const hasError = connection?.status === 'error'
  const isAPIKeyAuth = provider.auth_type === 'api_key'

  const handleConnect = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    console.log('Connect clicked! Provider:', provider.id, 'Auth type:', provider.auth_type)
    if (isAPIKeyAuth) {
      console.log('Showing API key input')
      setShowAPIKeyInput(true)
    } else {
      console.log('Showing permissions modal')
      setShowPermissionsModal(true)
    }
  }

  const handleAuthorize = () => {
    setShowPermissionsModal(false)
    // Trigger OAuth flow
    onConnect(provider.id)
  }

  const handleSubmitAPIKey = () => {
    if (apiKey.trim()) {
      onConnectAPIKey(provider.id, apiKey.trim())
      setAPIKey('')
      setShowAPIKeyInput(false)
      // Show success modal after API key connection
      setTimeout(() => setShowSuccessModal(true), 500)
    }
  }

  const formatLastSync = (date?: string) => {
    if (!date) return 'Never'
    const syncDate = new Date(date)
    const now = new Date()
    const diffMs = now.getTime() - syncDate.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'Just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    return `${diffDays}d ago`
  }

  return (
    <>
      <div
        className={cn(
          'relative rounded-lg border p-6 transition-all hover:shadow-md',
          isConnected
            ? 'border-[color:color-mix(in_oklab,var(--blue)_40%,var(--line2))] bg-[color:var(--bt)]'
            : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
        )}
      >
      {/* Connected Badge */}
      {isConnected && (
        <div className="absolute top-4 right-4">
          <div className="flex items-center gap-1.5 rounded-full bg-[color:var(--blue)] px-2.5 py-1 text-xs font-medium text-white">
            <CheckCircle className="w-3.5 h-3.5" />
            Connected
          </div>
        </div>
      )}

      {/* Provider Info */}
      <div className="flex items-start gap-4 mb-4">
        <div className="w-14 h-14 rounded-lg bg-card border-2 flex items-center justify-center text-2xl flex-shrink-0">
          {PROVIDER_LOGOS[provider.id]}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-lg mb-1">{provider.name}</h3>
          <p className="text-sm text-muted-foreground line-clamp-2">
            {provider.description}
          </p>
        </div>
      </div>

      {/* Connection Details */}
      {isConnected && connection?.last_sync_at && (
        <div className="mb-4 text-xs text-muted-foreground">
          <div>Last sync: {formatLastSync(connection.last_sync_at)}</div>
          {(connection.last_sync_deals_count ?? 0) > 0 && (
            <div className="font-medium text-[color:var(--blue)]">
              {connection.last_sync_deals_count} deals · {connection.last_sync_objections_count ?? 0}{' '}
              objections synced
            </div>
          )}
        </div>
      )}

      {/* Error Message */}
      {connection?.last_sync_error && (
        <div className="mb-4 text-xs text-red-600">
          Error: {connection.last_sync_error}
        </div>
      )}

      {/* API Key Input */}
      {showAPIKeyInput && (
        <div className="space-y-2 mb-4">
          <Input
            type="password"
            placeholder="Enter API Key"
            value={apiKey}
            onChange={(e) => setAPIKey(e.target.value)}
            className="text-sm"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={handleSubmitAPIKey}
              disabled={isConnecting || !apiKey.trim()}
              className="flex-1"
            >
              {isConnecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                'Connect'
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setShowAPIKeyInput(false)
                setAPIKey('')
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      {!showAPIKeyInput && (
        <div className="flex gap-2">
          {isConnected ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onSync(provider.id)}
                disabled={isSyncing}
                className="flex-1"
              >
                {isSyncing ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Syncing...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Sync
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onDisconnect(provider.id)}
                disabled={isSyncing}
                className="flex-1"
              >
                <Settings className="w-4 h-4 mr-2" />
                Configure
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDisconnect(provider.id)}
                disabled={isSyncing}
              >
                Disconnect
              </Button>
            </>
          ) : (
            <Button
              type="button"
              onClick={handleConnect}
              disabled={isConnecting}
              className="w-full bg-crm-accent hover:bg-crm-accent"
            >
              {isConnecting ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : isAPIKeyAuth ? (
                <Key className="w-4 h-4 mr-2" />
              ) : (
                <Link2 className="w-4 h-4 mr-2" />
              )}
              Connect
            </Button>
          )}
        </div>
      )}
    </div>

    {/* Modals */}
    <GrantPermissionsModal
      isOpen={showPermissionsModal}
      provider={provider.id}
      providerName={provider.name}
      onClose={() => setShowPermissionsModal(false)}
      onAuthorize={handleAuthorize}
    />

    <ConnectionSuccessModal
      isOpen={showSuccessModal}
      providerName={provider.name}
      onClose={() => setShowSuccessModal(false)}
    />
    </>
  )
}