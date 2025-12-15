'use client'

/**
 * CRM Connection Card
 *
 * Displays a single CRM provider with connection status and actions.
 */
import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Link2,
  Link2Off,
  RefreshCw,
  Loader2,
  CheckCircle,
  XCircle,
  AlertCircle,
  Key,
} from 'lucide-react'
import type { CRMProvider, CRMConnection, CRMProviderInfo, CRMAuthType } from '@/types'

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
const PROVIDER_ICONS: Record<CRMProvider, string> = {
  hubspot: '🟠',
  salesforce: '☁️',
  followupboss: '📋',
}

const PROVIDER_COLORS: Record<CRMProvider, string> = {
  hubspot: 'bg-orange-100 text-orange-800',
  salesforce: 'bg-blue-100 text-blue-800',
  followupboss: 'bg-green-100 text-green-800',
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

  const isConnected = connection?.status === 'connected'
  const hasError = connection?.status === 'error'
  const isAPIKeyAuth = provider.auth_type === 'api_key'

  const handleConnect = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (isAPIKeyAuth) {
      setShowAPIKeyInput(true)
    } else {
      onConnect(provider.id)
    }
  }

  const handleSubmitAPIKey = () => {
    if (apiKey.trim()) {
      onConnectAPIKey(provider.id, apiKey.trim())
      setAPIKey('')
      setShowAPIKeyInput(false)
    }
  }

  const formatLastSync = (date?: string) => {
    if (!date) return 'Never'
    return new Date(date).toLocaleString()
  }

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-6">
        <div className="flex items-start justify-between">
          {/* Provider Info */}
          <div className="flex items-center gap-4">
            <div
              className={`w-12 h-12 rounded-lg flex items-center justify-center text-2xl ${PROVIDER_COLORS[provider.id]}`}
            >
              {PROVIDER_ICONS[provider.id]}
            </div>
            <div>
              <h3 className="font-semibold text-lg">{provider.name}</h3>
              <p className="text-sm text-muted-foreground">
                {provider.description}
              </p>
              {connection?.last_sync_at && (
                <p className="text-xs text-muted-foreground mt-1">
                  Last sync: {formatLastSync(connection.last_sync_at)}
                  {connection.last_sync_leads_count > 0 &&
                    ` (${connection.last_sync_leads_count} leads)`}
                </p>
              )}
              {connection?.last_sync_error && (
                <p className="text-xs text-destructive mt-1">
                  Error: {connection.last_sync_error}
                </p>
              )}
            </div>
          </div>

          {/* Status & Actions */}
          <div className="flex items-center gap-2">
            {/* Status Badge */}
            {isConnected && (
              <Badge variant="default" className="bg-green-500">
                <CheckCircle className="w-3 h-3 mr-1" />
                Connected
              </Badge>
            )}
            {hasError && (
              <Badge variant="destructive">
                <XCircle className="w-3 h-3 mr-1" />
                Error
              </Badge>
            )}
            {connection?.status === 'syncing' && (
              <Badge variant="secondary">
                <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                Syncing
              </Badge>
            )}

            {/* Actions */}
            {isConnected ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onSync(provider.id)}
                  disabled={isSyncing}
                >
                  {isSyncing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span className="ml-2">Sync</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onDisconnect(provider.id)}
                  disabled={isSyncing}
                >
                  <Link2Off className="w-4 h-4" />
                </Button>
              </>
            ) : showAPIKeyInput ? (
              <div className="flex items-center gap-2">
                <Input
                  type="password"
                  placeholder="Enter API Key"
                  value={apiKey}
                  onChange={(e) => setAPIKey(e.target.value)}
                  className="w-48"
                />
                <Button
                  size="sm"
                  onClick={handleSubmitAPIKey}
                  disabled={isConnecting || !apiKey.trim()}
                >
                  {isConnecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    'Connect'
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setShowAPIKeyInput(false)
                    setAPIKey('')
                  }}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                onClick={handleConnect}
                disabled={isConnecting}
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
        </div>
      </CardContent>
    </Card>
  )
}
