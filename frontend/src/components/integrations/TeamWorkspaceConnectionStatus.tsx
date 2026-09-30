'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, CheckCircle2, Loader2, MinusCircle, Plug } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HATCH_LEARN_LIST_PANEL_CLASS } from '@/components/hatch/hatchUiTokens'
import { useAuthStore } from '@/store/authStore'
import {
  getTeamWorkspaceConnectionStatus,
  type TeamConnectionStatusResponse,
} from '@/features/workspace/api'
import {
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableHeadRow,
  TeamTablePanel,
  teamTableDataRowClass,
  useTeamTablePagination,
} from '@/features/team/TeamTablePanel'

const CONNECTIONS_PAGE_SIZE = 8

function StatusDot({ status }: { status: string }) {
  const connected = status === 'connected' || status === 'error'
  return (
    <span
      className={cn(
        'inline-flex size-2.5 shrink-0 rounded-full',
        connected ? 'bg-[#30d158] shadow-[0_0_0_2px_color-mix(in_oklab,#30d158_25%,transparent)]' : 'bg-[color:var(--t3)]/50',
      )}
      title={connected ? 'Connected' : 'Not connected'}
      aria-hidden
    />
  )
}

function SummaryBadges({ summary }: { summary: TeamConnectionStatusResponse['summary'] }) {
  if (summary.required_count === 0) return null
  return (
    <div className="flex flex-wrap gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:color-mix(in_oklab,#30d158_35%,var(--line2))] bg-[color:color-mix(in_oklab,#30d158_8%,var(--s2))] px-2.5 py-1 text-sn-xs font-semibold text-[#30d158]">
        <CheckCircle2 className="size-3" aria-hidden />
        {summary.fully_connected} fully connected
      </span>
      {summary.partial > 0 ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:color-mix(in_oklab,#fbbf24_35%,var(--line2))] bg-[color:color-mix(in_oklab,#fbbf24_8%,var(--s2))] px-2.5 py-1 text-sn-xs font-semibold text-amber-300">
          <AlertCircle className="size-3" aria-hidden />
          {summary.partial} partial
        </span>
      ) : null}
      {summary.none_connected > 0 ? (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:color-mix(in_oklab,#ff453a_35%,var(--line2))] bg-[color:color-mix(in_oklab,#ff453a_8%,var(--s2))] px-2.5 py-1 text-sn-xs font-semibold text-[#ff6b6b]">
          <MinusCircle className="size-3" aria-hidden />
          {summary.none_connected} not connected
        </span>
      ) : null}
    </div>
  )
}

export function TeamWorkspaceConnectionStatus({ embedded = false }: { embedded?: boolean }) {
  const { getToken } = useAuthStore()
  const [data, setData] = useState<TeamConnectionStatusResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      const res = await getTeamWorkspaceConnectionStatus({ token })
      setData(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load team connection status')
    } finally {
      setLoading(false)
    }
  }, [getToken])

  useEffect(() => {
    void load()
  }, [load])

  const members = data?.members ?? []
  const connectionsPagination = useTeamTablePagination(members, CONNECTIONS_PAGE_SIZE)

  const panelShell = cn(HATCH_LEARN_LIST_PANEL_CLASS, 'scroll-mt-24 overflow-hidden')

  if (loading) {
    return (
      <div
        id="team-workspace-status"
        className={cn(
          embedded ? panelShell : '',
          'flex items-center justify-center gap-2 py-12 text-sn-sm text-[color:var(--t2)]',
          !embedded && 'border-t border-[color:var(--line)] px-7',
        )}
      >
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Loading team workspace connections…
      </div>
    )
  }

  if (error) {
    return (
      <div
        id="team-workspace-status"
        className={cn(
          embedded ? panelShell : '',
          'px-5 py-8 text-sn-sm text-[#ff6b6b]',
          !embedded && 'border-t border-[color:var(--line)] px-7',
        )}
      >
        {error}
      </div>
    )
  }

  if (!data) return null

  const { required_providers, required_provider_labels, summary } = data

  if (required_providers.length === 0) {
    return (
      <section id="team-workspace-status" className={embedded ? panelShell : 'scroll-mt-24 border-t border-[color:var(--line)] px-7 pb-10 pt-8'}>
        <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Workspace connections</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t2)]">
            Connect workspace tools in{' '}
            <Link href="/settings/integrations" className="font-medium text-[color:var(--blue)] hover:underline">
              Integrations
            </Link>{' '}
            to track which reps have connected Slack, Gmail, and other team tools.
          </p>
        </div>
      </section>
    )
  }

  if (members.length === 0) {
    return (
      <section id="team-workspace-status" className={embedded ? panelShell : 'scroll-mt-24 border-t border-[color:var(--line)] px-7 pb-10 pt-8'}>
        <div className="px-5 py-8 sm:px-6">
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Workspace connections</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t2)]">
            No sales reps on this team yet. Invite reps to see their connection status.
          </p>
        </div>
      </section>
    )
  }

  const providerColWidth = `${Math.floor(48 / Math.max(required_providers.length, 1))}%`

  return (
    <section id="team-workspace-status" className={embedded ? 'scroll-mt-24' : 'scroll-mt-24 border-t border-[color:var(--line)] px-7 pb-10 pt-8'}>
      <TeamTablePanel
        title="Workspace connections"
        description="Track which reps have connected the tools your team requires."
        icon={Plug}
        count={members.length}
          pageSize={connectionsPagination.pageSize}
          currentPage={connectionsPagination.page}
          totalPages={connectionsPagination.totalPages}
          totalItems={members.length}
          onPageChange={connectionsPagination.setPage}
          onPageSizeChange={connectionsPagination.setPageSize}
        minWidth="640px"
        headerExtra={<SummaryBadges summary={summary} />}
        thead={
          <TeamTableHeadRow>
            <TeamTableHeadCell className="w-[34%] text-left">Rep</TeamTableHeadCell>
            {required_provider_labels.map((label, i) => (
              <TeamTableHeadCell
                key={required_providers[i]}
                className="text-center"
                style={{ width: providerColWidth }}
              >
                {label}
              </TeamTableHeadCell>
            ))}
            <TeamTableHeadCell className="w-[14%] text-right">Status</TeamTableHeadCell>
          </TeamTableHeadRow>
        }
      >
        {connectionsPagination.slice.map((member) => (
          <tr key={member.profile_id} className={teamTableDataRowClass()}>
            <TeamTableCell>
              <p className="truncate font-medium text-[color:var(--t1)]">{member.full_name}</p>
              {member.email ? (
                <p className="truncate text-sn-xs text-[color:var(--t3)]">{member.email}</p>
              ) : null}
            </TeamTableCell>
            {required_providers.map((prov) => {
              const st = member.providers[prov]?.status ?? 'disconnected'
              return (
                <TeamTableCell key={prov} className="text-center">
                  <StatusDot status={st} />
                  <span className="sr-only">
                    {st === 'connected' || st === 'error' ? 'Connected' : 'Not connected'}
                  </span>
                </TeamTableCell>
              )
            })}
            <TeamTableCell className="text-right">
              {member.is_fully_connected ? (
                <span className="inline-flex items-center gap-1 text-sn-xs font-semibold text-[#30d158]">
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  All set
                </span>
              ) : member.connected_count === 0 ? (
                <span className="text-sn-xs font-semibold text-[#ff6b6b]">None</span>
              ) : (
                <span className="text-sn-xs font-semibold text-amber-300">
                  {member.connected_count}/{summary.required_count}
                </span>
              )}
            </TeamTableCell>
          </tr>
        ))}
      </TeamTablePanel>
    </section>
  )
}
