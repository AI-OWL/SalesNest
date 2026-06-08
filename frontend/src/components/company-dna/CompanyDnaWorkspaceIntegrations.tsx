'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Cloud,
  Loader2,
  RefreshCw,
  Unplug,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useWorkspaceStore } from '@/features/workspace/workspaceStore'
import type { SyncMode, WorkspaceProviderId } from '@/features/workspace/api'
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome'

const PROVIDER_LABELS: Record<string, string> = {
  google_drive: 'Google Drive',
  google_gmail: 'Gmail',
  slack: 'Slack',
}

const SYNC_MODE_LABELS: Record<SyncMode, string> = {
  pull: 'Scheduled pull',
  webhook: 'Webhook push',
  hybrid: 'Hybrid (recommended)',
}

export function CompanyDnaWorkspaceIntegrations() {
  const { getToken } = useAuthStore()
  const {
    providers,
    connections,
    loading,
    connecting,
    error,
    fetchProviders,
    fetchConnections,
    startOAuth,
    setWatch,
    setSyncMode,
    syncNow,
    disconnect,
    getConnection,
  } = useWorkspaceStore()

  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    await Promise.all([fetchProviders(token), fetchConnections(token)])
  }, [getToken, fetchProviders, fetchConnections])

  useEffect(() => {
    void load()
  }, [load])

  const onConnect = async (provider: WorkspaceProviderId) => {
    const token = await getToken()
    if (!token) return
    await startOAuth(provider, token, '/companydna')
  }

  const driveConn = getConnection('google_drive')

  return (
    <section
      id="company-dna-workspace-integrations"
      className={cn('mt-8 scroll-mt-24', ENTERPRISE_SURFACE_PANEL)}
    >
      <div className="border-b border-[color:var(--line2)] px-6 py-5 sm:px-7">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]">
            <Cloud className="size-4" aria-hidden />
          </span>
          <div>
            <h2 className="text-[14px] font-semibold tracking-tight text-[color:var(--t1)]">
              Workspace tools
            </h2>
            <p className="text-[12px] text-[color:var(--t2)]">
              Connect Google Drive and other tools to feed Company DNA and coaching signals.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4 px-6 py-5 sm:px-7 sm:py-6">
        {error ? (
          <p className="rounded-lg border border-[color:color-mix(in_oklab,#ff453a_35%,var(--line2))] bg-[color:color-mix(in_oklab,#ff453a_8%,var(--s2))] px-3 py-2 text-[12px] text-[#ff6b6b]">
            {error}
          </p>
        ) : null}

        {loading && !providers.length ? (
          <div className="flex items-center gap-2 text-[13px] text-[color:var(--t2)]">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Loading integrations…
          </div>
        ) : null}

        {(providers.length ? providers : [{ id: 'google_drive' as const, name: 'Google Drive', description: '', auth_type: 'oauth2', sync_modes: ['hybrid' as SyncMode] }]).map(
          (p) => {
            const conn = getConnection(p.id)
            const connected = conn?.status === 'connected'
            const isConnecting = connecting === p.id

            return (
              <div
                key={p.id}
                className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[13px] font-semibold text-[color:var(--t1)]">
                      {PROVIDER_LABELS[p.id] ?? p.name}
                    </p>
                    <p className="mt-0.5 max-w-xl text-[12px] text-[color:var(--t2)]">
                      {p.description || 'Sync files and activity into your workspace context.'}
                    </p>
                    {connected ? (
                      <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#30d158]">
                        <CheckCircle2 className="size-3.5" aria-hidden />
                        Connected
                        {conn?.last_sync_at
                          ? ` · Last sync ${new Date(conn.last_sync_at).toLocaleString()}`
                          : ''}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!connected ? (
                      <button
                        type="button"
                        disabled={isConnecting}
                        onClick={() => void onConnect(p.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 text-[12px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                      >
                        {isConnecting ? (
                          <Loader2 className="size-3.5 animate-spin" aria-hidden />
                        ) : null}
                        Connect
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busy === p.id}
                          onClick={async () => {
                            const token = await getToken()
                            if (!token) return
                            setBusy(p.id)
                            try {
                              await syncNow(p.id, token)
                            } finally {
                              setBusy(null)
                            }
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[12px] font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                        >
                          <RefreshCw className={cn('size-3.5', busy === p.id && 'animate-spin')} aria-hidden />
                          Sync now
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const token = await getToken()
                            if (!token) return
                            await disconnect(p.id, token)
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[color:var(--line2)] px-3 text-[12px] font-medium text-[color:var(--t2)] hover:text-[#ff6b6b]"
                        >
                          <Unplug className="size-3.5" aria-hidden />
                          Disconnect
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {connected && conn ? (
                  <div className="mt-4 flex flex-wrap gap-4 border-t border-[color:var(--line2)] pt-4">
                    <label className="flex items-center gap-2 text-[12px] text-[color:var(--t2)]">
                      <input
                        type="checkbox"
                        checked={conn.watch_enabled}
                        onChange={async (e) => {
                          const token = await getToken()
                          if (!token) return
                          await setWatch(p.id, e.target.checked, token)
                        }}
                        className="rounded border-[color:var(--line2)]"
                      />
                      Auto-sync (heartbeat)
                    </label>
                    <label className="flex items-center gap-2 text-[12px] text-[color:var(--t2)]">
                      Mode
                      <select
                        value={conn.sync_mode}
                        onChange={async (e) => {
                          const token = await getToken()
                          if (!token) return
                          await setSyncMode(p.id, e.target.value as SyncMode, token)
                        }}
                        className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-2 py-1 text-[12px] text-[color:var(--t1)]"
                      >
                        {(p.sync_modes || ['pull', 'webhook', 'hybrid']).map((m) => (
                          <option key={m} value={m}>
                            {SYNC_MODE_LABELS[m as SyncMode] ?? m}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : null}
              </div>
            )
          },
        )}

        {driveConn?.status === 'connected' ? (
          <p className="text-[11px] text-[color:var(--t3)]">
            MCP tools for this org are registered automatically. Enable them under workspace settings
            when the admin tools UI ships.
          </p>
        ) : null}
      </div>
    </section>
  )
}
