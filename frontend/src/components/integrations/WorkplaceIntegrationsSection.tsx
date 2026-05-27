'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import IntegrationsSection, {
  type IntegrationsSectionItem,
} from '@/components/ui/integrations-component'
import { useAuthStore } from '@/store/authStore'
import { useWorkplaceStore } from '@/store/workplaceStore'
import { discoverWorkplaceAllowlist } from '@/features/workplace/api'
import type { WorkplaceProviderId } from '@/features/workplace/types'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const BRAND: Record<
  WorkplaceProviderId,
  {
    name: string
    initials: string
    color: string
    bg: string
    desc: string
    configPlaceholder: string
    configField:
      | 'allowlisted_channels'
      | 'allowlisted_labels'
      | 'allowlisted_mail_folders'
      | 'allowlisted_team_channels'
  }
> = {
  slack: {
    name: 'Slack',
    initials: 'SL',
    color: '#4A154B',
    bg: '#F5ECF8',
    desc: 'Ingest allowlisted channel messages for coaching context.',
    configPlaceholder: 'C01234567, C07654321',
    configField: 'allowlisted_channels',
  },
  gmail: {
    name: 'Gmail',
    initials: 'GM',
    color: '#C5221F',
    bg: '#FEF2F2',
    desc: 'Ingest Gmail threads from selected labels (read-only).',
    configPlaceholder: 'INBOX, SENT',
    configField: 'allowlisted_labels',
  },
  google_workspace: {
    name: 'Google Workspace',
    initials: 'GW',
    color: '#4285F4',
    bg: '#EEF4FF',
    desc: 'Google Workspace mail via Gmail API (read-only).',
    configPlaceholder: 'INBOX',
    configField: 'allowlisted_labels',
  },
  outlook: {
    name: 'Microsoft Outlook',
    initials: 'OL',
    color: '#0078D4',
    bg: '#EEF5FF',
    desc: 'Ingest Outlook mail from selected folders.',
    configPlaceholder: 'inbox',
    configField: 'allowlisted_mail_folders',
  },
  teams: {
    name: 'Microsoft Teams',
    initials: 'MS',
    color: '#5B5FC7',
    bg: '#F0F0FF',
    desc: 'Ingest Teams channel messages (teamId:channelId per line).',
    configPlaceholder: 'team-id:channel-id',
    configField: 'allowlisted_team_channels',
  },
}

function parseList(raw: string): string[] {
  return raw
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

type Props = {
  onToast?: (message: string, type?: 'success' | 'error') => void
}

export function WorkplaceIntegrationsSection({ onToast }: Props) {
  const { getToken } = useAuthStore()
  const {
    providers,
    connections,
    connecting,
    syncingConnectionId,
    fetchProviders,
    fetchConnections,
    startOAuthFlow,
    disconnect,
    updateConfig,
    runSync,
  } = useWorkplaceStore()

  const [configDrafts, setConfigDrafts] = useState<Record<string, string>>({})
  const [savingConfigId, setSavingConfigId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const init = async () => {
      const token = await getToken()
      if (!token) {
        setLoading(false)
        return
      }
      try {
        await Promise.all([fetchProviders(token), fetchConnections(token)])
      } finally {
        setLoading(false)
      }
    }
    init()
  }, [getToken, fetchProviders, fetchConnections])

  // After OAuth redirect: refresh connections and pull latest data when allowlist is ready
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if (params.get('workplace_connected') !== '1') return
    const provider = params.get('workplace') as WorkplaceProviderId | null
    void (async () => {
      const token = await getToken()
      if (!token) return
      await fetchConnections(token)
      const conns = useWorkplaceStore.getState().connections
      const conn = provider
        ? conns.find((c) => c.provider === provider && c.status === 'connected')
        : conns.find((c) => c.status === 'connected')
      if (!conn) return
      const brand = BRAND[conn.provider as WorkplaceProviderId]
      const allowlist = (conn.config_json?.[brand?.configField] as string[] | undefined) || []
      if (allowlist.length === 0) {
        onToast?.(
          `${brand?.name || conn.provider}: set an allowlist, then click Sync now to pull messages.`,
        )
        return
      }
      try {
        await runSync(conn.id, token)
        onToast?.('Pulling latest workplace data for AI analysis…', 'success')
      } catch {
        onToast?.('Connected — sync failed; try Sync now after saving allowlist.', 'error')
      }
    })()
  }, [getToken, fetchConnections, runSync, onToast])

  useEffect(() => {
    const drafts: Record<string, string> = {}
    for (const conn of connections) {
      const brand = BRAND[conn.provider]
      if (!brand) continue
      const cfg = conn.config_json || {}
      const list = (cfg[brand.configField] as string[] | undefined) || []
      drafts[conn.id] = list.join(', ')
    }
    setConfigDrafts((prev) => ({ ...prev, ...drafts }))
  }, [connections])

  const handleConnect = useCallback(
    async (provider: WorkplaceProviderId) => {
      const token = await getToken()
      if (!token) return
      try {
        await startOAuthFlow(provider, token)
      } catch {
        onToast?.('Could not start OAuth — check server env for this provider.', 'error')
      }
    },
    [getToken, startOAuthFlow, onToast],
  )

  const handleSaveConfig = useCallback(
    async (connectionId: string, provider: WorkplaceProviderId) => {
      const token = await getToken()
      if (!token) return
      const brand = BRAND[provider]
      const values = parseList(configDrafts[connectionId] || '')
      setSavingConfigId(connectionId)
      try {
        await updateConfig(connectionId, { [brand.configField]: values }, token)
        onToast?.('Allowlist saved', 'success')
      } catch {
        onToast?.('Failed to save allowlist', 'error')
      } finally {
        setSavingConfigId(null)
      }
    },
    [getToken, configDrafts, updateConfig, onToast],
  )

  const items: IntegrationsSectionItem[] = useMemo(() => {
    const providerList = providers.length
      ? providers
      : (Object.keys(BRAND) as WorkplaceProviderId[]).map((id) => ({
          id,
          name: BRAND[id].name,
          oauth_supported: true,
          configured: false,
        }))

    return providerList.map((p) => {
      const id = p.id as WorkplaceProviderId
      const brand = BRAND[id]
      const conn = connections.find((c) => c.provider === id && c.status === 'connected')
      const isConnecting = connecting === id
      const isSyncing = conn && syncingConnectionId === conn.id
      const configured = p.configured

      if (!conn) {
        return {
          id,
          title: p.name || id,
          description: brand.desc,
          initials: brand.initials,
          logo: { color: brand.color, bg: brand.bg, border: `${brand.color}33` },
          status: configured ? ('disconnected' as const) : ('coming_soon' as const),
          meta: configured ? undefined : 'Add OAuth credentials in backend .env',
          primaryAction: configured
            ? {
                label: isConnecting ? 'Connecting…' : 'Connect',
                onClick: () => void handleConnect(id),
                disabled: isConnecting,
                loading: isConnecting,
              }
            : undefined,
          learnMoreHref: '/help',
        }
      }

      const allowlist = (conn.config_json?.[brand.configField] as string[] | undefined) || []
      const needsAllowlist = allowlist.length === 0
      const lastSync = conn.last_sync_at
        ? new Date(conn.last_sync_at).toLocaleString()
        : 'Never synced'

      return {
        id,
        title: p.name || id,
        description: brand.desc,
        initials: brand.initials,
        logo: { color: brand.color, bg: brand.bg, border: `${brand.color}33` },
        status: conn.last_error || needsAllowlist ? ('connected_warning' as const) : ('connected' as const),
        meta: `Last sync: ${lastSync}${conn.last_error ? ` · ${conn.last_error}` : ''}`,
        primaryAction: {
          label: isSyncing ? 'Syncing…' : 'Sync now',
          onClick: () => {
            void (async () => {
              const token = await getToken()
              if (!token || !conn) return
              try {
                await runSync(conn.id, token)
                onToast?.('Workplace sync completed', 'success')
              } catch {
                onToast?.('Sync failed — check allowlist and OAuth scopes', 'error')
              }
            })()
          },
          disabled: isSyncing || needsAllowlist,
          loading: !!isSyncing,
        },
        onManage: () => {
          void (async () => {
            const token = await getToken()
            if (!token) return
            if (window.confirm(`Disconnect ${p.name}?`)) {
              await disconnect(id, token)
              onToast?.(`${p.name} disconnected`, 'success')
            }
          })()
        },
        extra: (
          <div className="space-y-2 border-t border-[color:var(--line2)] pt-3">
            <Label className="text-xs text-[color:var(--t2)]">{brand.configPlaceholder}</Label>
            <Input
              value={configDrafts[conn.id] || ''}
              onChange={(e) =>
                setConfigDrafts((d) => ({ ...d, [conn.id]: e.target.value }))
              }
              placeholder={brand.configPlaceholder}
              className="h-9 text-sm"
            />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="text-xs font-semibold text-[color:var(--blue)] hover:underline"
                disabled={savingConfigId === conn.id}
                onClick={async () => {
                  const token = await getToken()
                  if (!token) return
                  try {
                    const res = await discoverWorkplaceAllowlist(conn.id, { token })
                    const ids = res.items.map((i) => i.id).join(', ')
                    setConfigDrafts((d) => ({ ...d, [conn.id]: ids }))
                    onToast?.('Loaded IDs from provider — review and save', 'success')
                  } catch {
                    onToast?.('Could not load discovery list', 'error')
                  }
                }}
              >
                Load from provider
              </button>
              <button
                type="button"
                className="text-xs font-semibold text-[color:var(--blue)] hover:underline"
                disabled={savingConfigId === conn.id}
                onClick={() => void handleSaveConfig(conn.id, id)}
              >
                {savingConfigId === conn.id ? 'Saving…' : 'Save allowlist'}
              </button>
            </div>
          </div>
        ),
        learnMoreHref: '/help',
      }
    })
  }, [
    providers,
    connections,
    connecting,
    syncingConnectionId,
    configDrafts,
    savingConfigId,
    handleConnect,
    handleSaveConfig,
    disconnect,
    runSync,
    getToken,
    onToast,
  ])

  if (loading) return null

  return (
    <IntegrationsSection
      heading="Workplace & email"
      subheading="Connect Slack, Google Workspace, Gmail, Outlook, and Teams. After connecting, set an allowlist then run sync."
      containerClassName="!px-0 max-w-none"
      className="!pt-8"
      items={items}
    />
  )
}
