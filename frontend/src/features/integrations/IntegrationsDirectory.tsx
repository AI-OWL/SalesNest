'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { BrandIcon } from '@/features/integrations/BrandIcon'
import { Button } from '@/components/ui/button'
import { DataTablePagination } from '@/components/ui/data-table-pagination'
import { cn } from '@/lib/utils'
import { useIntegrations } from '@/hooks/useIntegrations'
import {
  connectIntegration,
  disconnectIntegration,
  fetchIntegrationEvents,
  syncIntegration,
  updateIntegrationSettings,
  type IntegrationItem,
} from '@/lib/api/integrationsPlatform'
import { formatIntegrationTimeAgo } from '@/lib/api/integrations'

const PAGE_SIZE = 10
const HIDDEN_PROVIDERS = new Set(['salesnest_mcp'])

const CATEGORIES: { id: string; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'crm', label: 'CRM' },
  { id: 'call_recorders', label: 'Call Recorders & Dialers' },
  { id: 'calendars', label: 'Calendars & Meetings' },
  { id: 'messaging', label: 'Messaging' },
  { id: 'knowledge', label: 'Knowledge Base' },
  { id: 'lms', label: 'LMS & Content' },
  { id: 'identity', label: 'SSO & API' },
]

const STATUS_FILTERS: { id: string; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'connected', label: 'Connected' },
  { id: 'live_sync', label: 'Live Sync' },
  { id: 'disconnected', label: 'Disconnected' },
  { id: 'error', label: 'Error' },
]

function scopeLabel(scope: string, authType: string) {
  if (authType === 'api_key') return 'API Key'
  if (scope === 'personal' || scope === 'personal_oauth') return 'Personal OAuth'
  return 'Workspace'
}

function StatusBadge({ item }: { item: IntegrationItem }) {
  const rel = item.last_synced_at ? `Synced ${formatIntegrationTimeAgo(item.last_synced_at)}` : null
  if (item.status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sn-xs text-[color:var(--g)]">
        <span className="size-1.5 rounded-full bg-[color:var(--g)]" />
        Live{rel ? ` · ${rel}` : ''}
      </span>
    )
  }
  if (item.status === 'syncing') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sn-xs text-[color:var(--blue)]">
        <span className="size-1.5 animate-pulse rounded-full bg-[color:var(--blue)]" />
        Syncing
      </span>
    )
  }
  if (item.status === 'error' || item.status === 'disconnected') {
    return (
      <span className="inline-flex max-w-[220px] items-center gap-1.5 truncate text-sn-xs text-[color:var(--r)]">
        <span className="size-1.5 shrink-0 rounded-full bg-[color:var(--r)]" />
        {item.error_message || (item.status === 'error' ? 'Error' : 'Disconnected')}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sn-xs text-[color:var(--t3)]">
      <span className="size-1.5 rounded-full bg-[color:var(--t3)]" />
      {item.live ? 'Not connected' : 'Needs setup'}
    </span>
  )
}

export function IntegrationsDirectory({
  onToast,
}: {
  onToast: (message: string, type?: 'success' | 'error') => void
}) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<IntegrationItem | null>(null)
  const [apiKeyDraft, setApiKeyDraft] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const { data, isLoading, unavailable, error, refetch } = useIntegrations()
  const catalogItems = useMemo(
    () =>
      (data?.items || []).filter(
        (item) => item.category !== 'mcp' && !HIDDEN_PROVIDERS.has(item.provider),
      ),
    [data?.items],
  )
  const kpis = useMemo(() => {
    return {
      available: catalogItems.length,
      connected: catalogItems.filter((item) => item.status === 'connected').length,
      syncing_issues: catalogItems.filter((item) =>
        ['syncing', 'error', 'disconnected'].includes(item.status),
      ).length,
      deals_and_calls_synced: data?.kpis.deals_and_calls_synced ?? 0,
    }
  }, [catalogItems, data?.kpis.deals_and_calls_synced])
  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return catalogItems.filter((item) => {
      if (q) {
        const hay = `${item.name} ${item.description} ${item.category} ${item.capabilities.join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (category !== 'all' && item.category !== category) return false
      if (status === 'live_sync') return item.status === 'connected' || item.status === 'syncing'
      if (status !== 'all' && item.status !== status) return false
      return true
    })
  }, [catalogItems, category, search, status])
  const totalPages = Math.max(1, Math.ceil(visibleItems.length / PAGE_SIZE) || 1)
  const pageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return visibleItems.slice(start, start + PAGE_SIZE)
  }, [page, visibleItems])

  useEffect(() => {
    setPage(1)
  }, [search, category, status])

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const connect = useCallback(
    async (item: IntegrationItem) => {
      setBusy(item.provider)
      try {
        const result = await connectIntegration(
          item.provider,
          item.auth_type === 'api_key' ? apiKeyDraft : undefined,
        )
        if (result.url) {
          window.location.assign(result.url)
          return
        }
        onToast(result.message || `${item.name} connected`)
        setApiKeyDraft('')
        await refetch()
      } catch (e) {
        onToast(e instanceof Error ? e.message : 'Connect failed', 'error')
      } finally {
        setBusy(null)
      }
    },
    [apiKeyDraft, onToast, refetch],
  )

  const sync = useCallback(
    async (provider: string) => {
      setBusy(provider)
      try {
        await syncIntegration(provider)
        await refetch()
        onToast('Sync finished')
      } catch (e) {
        onToast(e instanceof Error ? e.message : 'Sync failed', 'error')
      } finally {
        setBusy(null)
      }
    },
    [onToast, refetch],
  )

  if (unavailable && !data) {
    return (
      <div className="px-7 py-10">
        <p className="text-sm text-[color:var(--t1)]">Unavailable (Retry)</p>
        <p className="mt-1 text-sn-sm text-[color:var(--t3)]">
          {error || 'Integrations did not load from the database within 3 seconds.'}
        </p>
        <Button className="mt-4" size="sm" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <section aria-label="Integration metrics" className="grid grid-cols-2 gap-3 px-7 py-4 xl:grid-cols-4">
        <Kpi label="Available" value={data ? kpis.available : undefined} loading={isLoading} />
        <Kpi label="Connected" value={data ? kpis.connected : undefined} loading={isLoading} />
        <Kpi label="Syncing / Issues" value={data ? kpis.syncing_issues : undefined} loading={isLoading} />
        <Kpi
          label="Deals & Calls Synced"
          value={data ? kpis.deals_and_calls_synced : undefined}
          loading={isLoading}
        />
      </section>

      <div className="flex flex-col gap-3 px-7 pb-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 40+ integrations..."
              className="h-9 w-full rounded-md border border-[color:var(--line)] bg-[color:var(--s1)] pl-8 pr-3 text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)]"
            />
          </label>
          <div className="flex flex-wrap gap-1">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatus(f.id)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-sn-xs',
                  status === f.id
                    ? 'border-[color:var(--blue)] bg-[color:var(--bt)] text-[color:var(--blue)]'
                    : 'border-[color:var(--line)] text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={cn(
                'rounded-full px-2.5 py-1 text-sn-xs',
                category === c.id
                  ? 'bg-[color:var(--t1)] text-[color:var(--s1)]'
                  : 'bg-[color:var(--s3)] text-[color:var(--t2)] hover:bg-[color:var(--s4)]',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto border-t border-[color:var(--line)]">
        {isLoading && !data ? (
          <div className="space-y-0">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-14 border-b border-[color:var(--line)] px-7">
                <div className="sn-skeleton-shimmer mt-4 h-6 w-2/3 rounded" />
              </div>
            ))}
          </div>
        ) : (
          <>
            <ul>
              {pageItems.map((item) => {
                const connected =
                  item.status === 'connected' || item.status === 'syncing' || item.status === 'error'
                return (
                  <li key={item.provider}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelected(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setSelected(item)
                      }}
                      className="flex h-14 cursor-pointer items-center gap-3 border-b border-[color:var(--line)] px-7 hover:bg-[color:var(--s3)]/60"
                    >
                      <BrandIcon provider={item.provider} name={item.name} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-[color:var(--t1)]">
                          {item.name}
                          <span className="font-normal text-[color:var(--t3)]"> · {item.description}</span>
                        </div>
                      </div>
                      <span className="hidden shrink-0 rounded-full border border-[color:var(--line)] px-2 py-0.5 text-sn-xs text-[color:var(--t2)] sm:inline">
                        {scopeLabel(item.auth_scope, item.auth_type)}
                      </span>
                      <div className="w-[140px] shrink-0 sm:w-[180px]">
                        <StatusBadge item={item} />
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        {connected ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8"
                              disabled={busy === item.provider}
                              onClick={() => void sync(item.provider)}
                            >
                              Sync
                            </Button>
                            <Button size="sm" className="h-8" onClick={() => setSelected(item)}>
                              Manage
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            className="h-8"
                            disabled={busy === item.provider}
                            onClick={() => {
                              if (item.auth_type === 'api_key' && item.live && item.provider === 'followupboss') {
                                setSelected(item)
                                return
                              }
                              void connect(item)
                            }}
                          >
                            Connect
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
            {visibleItems.length === 0 ? (
              <p className="px-7 py-8 text-sm text-[color:var(--t3)]">No integrations match this search.</p>
            ) : (
              <DataTablePagination
                className="border-t border-[color:var(--line)] px-7 py-3 pr-24"
                currentPage={page}
                totalPages={totalPages}
                totalItems={visibleItems.length}
                itemsPerPage={PAGE_SIZE}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </div>

      {selected ? (
        <ConfigDrawer
          item={selected}
          apiKeyDraft={apiKeyDraft}
          onApiKeyDraft={setApiKeyDraft}
          onClose={() => setSelected(null)}
          onConnect={() => void connect(selected)}
          onSync={() => void sync(selected.provider)}
          onChanged={async () => {
            await refetch()
            const next = queryClient.getQueryData(['integrations']) as
              | { items: IntegrationItem[] }
              | undefined
            const refreshed = next?.items.find((i) => i.provider === selected.provider)
            if (refreshed) setSelected(refreshed)
          }}
          onToast={onToast}
        />
      ) : null}
    </div>
  )
}

function Kpi({
  label,
  value,
  loading,
}: {
  label: string
  value?: number
  loading: boolean
}) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2.5">
      <p className="text-sn-xs text-[color:var(--t3)]">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums text-[color:var(--t1)]">
        {loading && value == null ? '—' : (value ?? 0).toLocaleString()}
      </p>
    </div>
  )
}

function ConfigDrawer({
  item,
  apiKeyDraft,
  onApiKeyDraft,
  onClose,
  onConnect,
  onSync,
  onChanged,
  onToast,
}: {
  item: IntegrationItem
  apiKeyDraft: string
  onApiKeyDraft: (v: string) => void
  onClose: () => void
  onConnect: () => void
  onSync: () => void
  onChanged: () => Promise<void>
  onToast: (message: string, type?: 'success' | 'error') => void
}) {
  const [pane, setPane] = useState<'overview' | 'log' | 'settings'>('overview')
  const events = useQuery({
    queryKey: ['integration-events', item.provider],
    queryFn: () => fetchIntegrationEvents(item.provider),
    enabled: pane === 'log',
  })
  const [writeback, setWriteback] = useState(
    String(item.config_json.writeback_mode || 'needs_review'),
  )
  const [channel, setChannel] = useState(String(item.config_json.slack_channel || ''))
  const [folder, setFolder] = useState(String(item.config_json.folder_id || ''))

  return (
    <div className="fixed inset-0 z-[80] flex justify-end bg-black/20" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-[color:var(--line)] bg-[color:var(--s1)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 border-b border-[color:var(--line)] px-5 py-4">
          <BrandIcon provider={item.provider} name={item.name} />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-[color:var(--t1)]">{item.name}</h2>
            <p className="text-sn-sm text-[color:var(--t3)]">{item.description}</p>
          </div>
          <button type="button" className="text-sn-sm text-[color:var(--t2)]" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="flex gap-1 border-b border-[color:var(--line)] px-5 py-2">
          {(['overview', 'log', 'settings'] as const).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setPane(id)}
              className={cn(
                'rounded-md px-2 py-1 text-sn-xs capitalize',
                pane === id ? 'bg-[color:var(--s3)] text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
              )}
            >
              {id === 'log' ? 'Live Sync Log' : id}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
          {pane === 'overview' ? (
            <div className="space-y-3 text-sm">
              <StatusBadge item={item} />
              <p className="text-[color:var(--t2)]">
                Last sync:{' '}
                {item.last_synced_at ? formatIntegrationTimeAgo(item.last_synced_at) : 'Never'}
              </p>
              <p className="text-[color:var(--t2)]">
                Last health check:{' '}
                {item.last_health_check_at
                  ? formatIntegrationTimeAgo(item.last_health_check_at)
                  : 'Not checked yet'}
              </p>
              {item.error_message ? (
                <p className="text-[color:var(--r)]">{item.error_message}</p>
              ) : null}
              {item.auth_type === 'api_key' && item.status === 'not_connected' ? (
                <input
                  value={apiKeyDraft}
                  onChange={(e) => onApiKeyDraft(e.target.value)}
                  placeholder="Paste API key"
                  className="h-9 w-full rounded-md border border-[color:var(--line)] px-3 text-sm"
                />
              ) : null}
              <div className="flex flex-wrap gap-2 pt-2">
                {item.status === 'not_connected' || item.status === 'disconnected' ? (
                  <Button size="sm" onClick={onConnect}>
                    {item.status === 'disconnected' ? 'Reconnect' : 'Connect'}
                  </Button>
                ) : (
                  <>
                    <Button size="sm" onClick={onSync}>
                      Sync Now
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void disconnectIntegration(item.provider)
                          .then(onChanged)
                          .then(() => onToast(`${item.name} disconnected`))
                          .catch((e) => onToast(e instanceof Error ? e.message : 'Disconnect failed', 'error'))
                      }}
                    >
                      Disconnect
                    </Button>
                  </>
                )}
              </div>
            </div>
          ) : null}
          {pane === 'log' ? (
            <ul className="space-y-2">
              {(events.data || []).map((ev) => (
                <li key={ev.id} className="rounded-md border border-[color:var(--line)] px-3 py-2 text-sn-sm">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium text-[color:var(--t1)]">{ev.event_type}</span>
                    <span className="text-[color:var(--t3)]">{ev.status}</span>
                  </div>
                  <p className="text-[color:var(--t3)]">{formatIntegrationTimeAgo(ev.received_at)}</p>
                  {ev.error_message ? <p className="text-[color:var(--r)]">{ev.error_message}</p> : null}
                </li>
              ))}
              {events.isLoading ? <p className="text-sn-sm text-[color:var(--t3)]">Loading events…</p> : null}
              {!events.isLoading && !(events.data || []).length ? (
                <p className="text-sn-sm text-[color:var(--t3)]">No webhook or sync events yet.</p>
              ) : null}
            </ul>
          ) : null}
          {pane === 'settings' ? (
            <div className="space-y-3">
              <label className="block text-sn-sm text-[color:var(--t2)]">
                CRM write-back
                <select
                  className="mt-1 h-9 w-full rounded-md border border-[color:var(--line)] bg-[color:var(--s1)] px-2 text-sm"
                  value={writeback}
                  onChange={(e) => setWriteback(e.target.value)}
                >
                  <option value="needs_review">Needs rep review</option>
                  <option value="auto_sync">Auto-sync</option>
                </select>
              </label>
              <label className="block text-sn-sm text-[color:var(--t2)]">
                Slack briefing channel
                <input
                  className="mt-1 h-9 w-full rounded-md border border-[color:var(--line)] px-3 text-sm"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  placeholder="#sales-briefings"
                />
              </label>
              <label className="block text-sn-sm text-[color:var(--t2)]">
                Drive / Notion folder id
                <input
                  className="mt-1 h-9 w-full rounded-md border border-[color:var(--line)] px-3 text-sm"
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                />
              </label>
              <Button
                size="sm"
                onClick={() => {
                  void updateIntegrationSettings(item.provider, {
                    writeback_mode: writeback,
                    slack_channel: channel,
                    folder_id: folder,
                  })
                    .then(onChanged)
                    .then(() => onToast('Settings saved'))
                    .catch((e) => onToast(e instanceof Error ? e.message : 'Save failed', 'error'))
                }}
              >
                Save settings
              </Button>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  )
}

