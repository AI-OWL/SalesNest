'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Cloud,
  Loader2,
  Plug,
  RefreshCw,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useWorkspaceStore } from '@/features/workspace/workspaceStore'
import type { WorkspaceConnection, WorkspaceProviderId, WorkspaceSyncOutcome } from '@/features/workspace/api'
import { ENTERPRISE_SURFACE_PANEL, ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import {
  formatWorkspaceSyncTime,
  resolveWorkspaceLiveStatus,
  sanitizeWorkspaceError,
  workspaceProviderMeta,
  workspaceStatusLabel,
  type WorkspaceLiveStatus,
} from '@/features/workspace/workspaceProviderMeta'
import { WorkspaceSyncResultModal } from '@/components/integrations/WorkspaceSyncResultModal'

const INTEGRATIONS_HREF = '/settings/integrations?from=/companydna'

function StatusPill({ status }: { status: WorkspaceLiveStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sn-xs font-semibold uppercase tracking-[0.06em]',
        status === 'live' &&
          'bg-[color:color-mix(in_oklab,#30d158_12%,var(--s3))] text-[#30d158]',
        status === 'syncing' &&
          'bg-[color:color-mix(in_oklab,#f59e0b_12%,var(--s3))] text-amber-400',
        status === 'needs_attention' &&
          'bg-[color:color-mix(in_oklab,#f59e0b_12%,var(--s3))] text-amber-400',
        status === 'disconnected' &&
          'bg-[color:color-mix(in_oklab,#ff453a_10%,var(--s3))] text-[#ff6b6b]',
      )}
    >
      {status === 'syncing' ? (
        <Loader2 className="size-3 animate-spin" aria-hidden />
      ) : (
        <span
          className={cn(
            'size-1.5 rounded-full',
            status === 'live' && 'bg-[#30d158]',
            status === 'needs_attention' && 'bg-amber-400',
            status === 'disconnected' && 'bg-[#ff6b6b]',
          )}
          aria-hidden
        />
      )}
      {workspaceStatusLabel(status)}
    </span>
  )
}

function ConnectedWorkspaceCard({
  connection,
  busy,
  onSync,
}: {
  connection: WorkspaceConnection
  busy: boolean
  onSync: () => void
}) {
  const meta = workspaceProviderMeta(connection.provider)
  const Icon = meta.icon
  const liveStatus = resolveWorkspaceLiveStatus(connection)

  return (
    <article className={cn(ENTERPRISE_SURFACE_PANEL, 'flex h-full flex-col p-5')}>
      <div className="flex items-start justify-between gap-3">
        <span className={cn('flex size-10 items-center justify-center rounded-xl', meta.iconWrap)}>
          <Icon className={cn('size-[18px]', meta.iconColor)} aria-hidden />
        </span>
        <StatusPill status={liveStatus} />
      </div>

      <div className="mt-4 min-w-0 flex-1">
        <h3 className="text-sn-base font-semibold tracking-tight text-[color:var(--t1)]">{meta.label}</h3>
        <p className="mt-1.5 text-sn-xs leading-relaxed text-[color:var(--t2)]">
          {meta.defaultDescription}
        </p>
        <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
          {connection.last_sync_at
            ? `Last sync · ${formatWorkspaceSyncTime(connection.last_sync_at)}`
            : 'Not synced yet'}
        </p>
        {connection.last_sync_error ? (
          <p className="mt-1 text-sn-xs text-[#ff6b6b]">{connection.last_sync_error}</p>
        ) : null}
      </div>

      <div className="mt-4 flex items-center gap-2 border-t border-[color:var(--line2)] pt-4">
        <button
          type="button"
          disabled={busy || liveStatus === 'syncing'}
          onClick={onSync}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] text-sn-xs font-medium text-[color:var(--t1)] transition hover:bg-[color:var(--s3)] disabled:opacity-50"
        >
          <RefreshCw className={cn('size-3.5', busy && 'animate-spin')} aria-hidden />
          {busy || liveStatus === 'syncing' ? 'Syncing…' : 'Sync now'}
        </button>
        <Link
          href={INTEGRATIONS_HREF}
          className="inline-flex h-8 items-center justify-center rounded-lg px-3 text-sn-xs font-medium text-[color:var(--blue)] hover:underline"
        >
          Manage
        </Link>
      </div>
    </article>
  )
}

function EmptyWorkspaceState() {
  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'border-dashed px-6 py-10 text-center sm:px-10')}>
      <span className="mx-auto flex size-11 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
        <Plug className="size-5" aria-hidden />
      </span>
      <h3 className="mt-4 text-sn-base font-semibold text-[color:var(--t1)]">No workspace tools connected</h3>
      <p className="mx-auto mt-2 max-w-md text-sn-sm leading-relaxed text-[color:var(--t2)]">
        Connect Google Drive or other workspace apps from Integrations. Once linked, live sync status appears here on
        Company Information.
      </p>
      <Link
        href={INTEGRATIONS_HREF}
        className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 text-sn-sm font-semibold text-white transition hover:opacity-90"
      >
        Connect in Integrations
        <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  )
}

export function CompanyDnaWorkspaceIntegrations() {
  const { getToken } = useAuthStore()
  const { connections, loading, connectionsLoaded, error, fetchConnections, syncNow } =
    useWorkspaceStore()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [syncModalOpen, setSyncModalOpen] = useState(false)
  const [syncModalProvider, setSyncModalProvider] = useState<WorkspaceProviderId | null>(null)
  const [syncResult, setSyncResult] = useState<WorkspaceSyncOutcome | null>(null)

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    await fetchConnections(token)
  }, [getToken, fetchConnections])

  useEffect(() => {
    void load()
  }, [load])

  const connectedApps = useMemo(
    () => connections.filter((c) => c.status === 'connected' || c.status === 'error'),
    [connections],
  )

  const visibleConnections = connectedApps

  const friendlyError = sanitizeWorkspaceError(error)

  return (
    <section id="company-dna-workspace-integrations" className="mt-6 w-full scroll-mt-24 sm:mt-8">
      <div className="overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[color:var(--line2)] px-6 py-5 sm:px-7">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]">
              <Cloud className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-sn-base font-semibold tracking-tight text-[color:var(--t1)] [hyphens:none]">
                Connected workspaces
              </h2>
              <p className="text-sn-xs leading-relaxed text-[color:var(--t2)] [hyphens:none]">
                Live status for tools syncing into Company Information
              </p>
            </div>
          </div>
          <Link
            href={INTEGRATIONS_HREF}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-sn-xs font-medium text-[color:var(--t1)] transition hover:border-[color:color-mix(in_oklab,var(--blue)_25%,var(--line2))] hover:text-[color:var(--blue)]"
          >
            Manage integrations
            <ArrowRight className="size-3.5 opacity-70" aria-hidden />
          </Link>
        </div>

        <div className="px-6 py-5 sm:px-7 sm:py-6">
          {friendlyError ? (
            <p className="mb-4 rounded-lg border border-[color:color-mix(in_oklab,#ff453a_35%,var(--line2))] bg-[color:color-mix(in_oklab,#ff453a_8%,var(--s2))] px-3 py-2 text-sn-xs text-[#ff6b6b]">
              {friendlyError}
            </p>
          ) : null}

          {loading && !connectionsLoaded ? (
            <div className="flex items-center gap-2 py-8 text-sn-sm text-[color:var(--t2)]">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Loading connected workspaces…
            </div>
          ) : visibleConnections.length === 0 ? (
            <EmptyWorkspaceState />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visibleConnections.map((conn) => (
                <ConnectedWorkspaceCard
                  key={conn.id}
                  connection={conn}
                  busy={busyId === conn.provider}
                  onSync={() => {
                    void (async () => {
                      const token = await getToken()
                      if (!token) return
                      setBusyId(conn.provider)
                      try {
                        const result = await syncNow(conn.provider, token)
                        await fetchConnections(token, { force: true })
                        setSyncModalProvider(conn.provider)
                        setSyncResult(result)
                        setSyncModalOpen(true)
                      } finally {
                        setBusyId(null)
                      }
                    })()
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      {syncModalProvider ? (
        <WorkspaceSyncResultModal
          open={syncModalOpen}
          onClose={() => setSyncModalOpen(false)}
          provider={syncModalProvider}
          result={syncResult}
        />
      ) : null}
    </section>
  )
}
