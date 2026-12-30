'use client'

import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  MinusCircle,
  Plug,
  Search,
  UserPlus,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { firstNameFromLabel } from '@/lib/utils/display'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import { useTeamConnectionsData } from '@/features/team/useTeamConnectionsData'
import { TeamPageTabLoading } from '@/features/team/TeamPageTabLoading'
import { useAppTopLoader } from '@/hooks/useAppTopLoader'
import {
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableHeadRow,
  TeamTablePanel,
  teamTableDataRowClass,
  useTeamTablePagination,
} from '@/features/team/TeamTablePanel'
import { useAuthStore } from '@/store/authStore'
import { useToast, Toast } from '@/app/(shell)/settings/settings-sections'
import { Button } from '@/components/ui/button'
import { RepConnectReminderDialog } from '@/features/team/RepConnectReminderDialog'
import {
  getRepWorkspaceConnectDraft,
  notifyRepWorkspaceConnect,
  type RepWorkspaceConnectDraft,
  type TeamMemberConnectionStatus,
} from '@/features/workspace/api'

const CONNECTIONS_PAGE_SIZE = 10

type ConnectionFilter = 'all' | 'gaps'

function ProviderStatusCell({ status, label }: { status: string; label: string }) {
  const connected = status === 'connected' || status === 'error'
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span
        className={cn(
          'inline-flex size-2.5 rounded-full',
          connected
            ? 'bg-[color:var(--g)]'
            : 'bg-[color:var(--t3)]/50',
        )}
        title={connected ? `${label}: Connected` : `${label}: Not connected`}
        aria-hidden
      />
      <span className="sr-only">{connected ? 'Connected' : 'Not connected'}</span>
      <span
        className={cn(
          'text-sn-xs font-medium',
          connected ? 'text-[color:color-mix(in_oklab,var(--g)_75%,var(--t1))]' : 'text-[color:var(--t3)]',
        )}
      >
        {connected ? 'Yes' : 'No'}
      </span>
    </div>
  )
}

function ConnectionOverallBadge({ row }: { row: TeamMemberConnectionStatus }) {
  if (row.is_fully_connected) {
    return (
      <span className="inline-flex items-center gap-1 text-sn-xs font-medium text-[color:color-mix(in_oklab,var(--g)_75%,var(--t1))]">
        <CheckCircle2 className="size-3.5" aria-hidden />
        All connected
      </span>
    )
  }
  if (row.connected_count === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-sn-xs font-medium text-[color:var(--r)]">
        <MinusCircle className="size-3.5" aria-hidden />
        Not connected
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 text-sn-xs font-medium text-[color:color-mix(in_oklab,var(--a)_60%,var(--t1))]">
      <AlertCircle className="size-3.5" aria-hidden />
      {row.connected_count}/{row.connected_count + row.missing_count}
    </span>
  )
}

export function TeamConnectionsTabContent({
  driveTopLoader = true,
}: {
  /** When false, skip NextTopLoader (tab is hidden). Default true. */
  driveTopLoader?: boolean
}) {
  const { getToken } = useAuthStore()
  const { toast, show: showToast } = useToast()
  const { connectionData, loading, error, reload } = useTeamConnectionsData()

  const [search, setSearch] = useState('')
  const [connectionFilter, setConnectionFilter] = useState<ConnectionFilter>('all')
  const [reminderOpen, setReminderOpen] = useState(false)
  const [reminderLoading, setReminderLoading] = useState(false)
  const [reminderSending, setReminderSending] = useState(false)
  const [reminderDraft, setReminderDraft] = useState<RepWorkspaceConnectDraft | null>(null)
  const [reminderTitle, setReminderTitle] = useState('')
  const [reminderBody, setReminderBody] = useState('')
  const [reminderProfileId, setReminderProfileId] = useState<string | null>(null)

  useAppTopLoader(driveTopLoader && loading)

  const requiredProviders = connectionData?.required_providers ?? []
  const requiredLabels = connectionData?.required_provider_labels ?? []
  const repConnections = useMemo(
    () => connectionData?.members ?? [],
    [connectionData?.members],
  )

  const filteredRepConnections = useMemo(() => {
    const q = search.trim().toLowerCase()
    let rows = repConnections
    if (connectionFilter === 'gaps') {
      rows = rows.filter((r) => !r.is_fully_connected)
    }
    if (!q) return rows
    return rows.filter(
      (r) =>
        r.full_name.toLowerCase().includes(q) ||
        (r.email ?? '').toLowerCase().includes(q),
    )
  }, [repConnections, search, connectionFilter])

  const connectionsPagination = useTeamTablePagination(filteredRepConnections, CONNECTIONS_PAGE_SIZE)

  const closeReminderDialog = useCallback(() => {
    if (reminderSending) return
    setReminderOpen(false)
    setReminderDraft(null)
    setReminderTitle('')
    setReminderBody('')
    setReminderProfileId(null)
  }, [reminderSending])

  const openReminderDialog = useCallback(
    async (row: TeamMemberConnectionStatus) => {
      if (row.is_fully_connected) return
      setReminderOpen(true)
      setReminderLoading(true)
      setReminderDraft(null)
      setReminderProfileId(row.profile_id)
      try {
        const token = await getToken()
        if (!token) throw new Error('Not signed in')
        const draft = await getRepWorkspaceConnectDraft({ token, profileId: row.profile_id })
        setReminderDraft(draft)
        setReminderTitle(draft.title)
        setReminderBody(draft.body)
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Could not load reminder draft', 'error')
        closeReminderDialog()
      } finally {
        setReminderLoading(false)
      }
    },
    [getToken, showToast, closeReminderDialog],
  )

  const handleSendReminder = useCallback(async () => {
    if (!reminderProfileId || !reminderTitle.trim() || !reminderBody.trim()) return
    setReminderSending(true)
    try {
      const token = await getToken()
      if (!token) throw new Error('Not signed in')
      const result = await notifyRepWorkspaceConnect({
        token,
        profileId: reminderProfileId,
        title: reminderTitle.trim(),
        body: reminderBody.trim(),
      })
      showToast(result.message || 'Reminder sent', 'success')
      closeReminderDialog()
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not send reminder', 'error')
    } finally {
      setReminderSending(false)
    }
  }, [
    reminderProfileId,
    reminderTitle,
    reminderBody,
    getToken,
    showToast,
    closeReminderDialog,
  ])

  if (loading) {
    return (
      <TeamPageTabLoading
        label="Loading workspace connections"
        srDetail="fetching rep connection status for team tools"
        topLoader={false}
      />
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full min-w-0 max-w-none px-4 py-10 text-center sm:px-7">
        <p className="text-sn-base text-[color:var(--r)]">{error}</p>
        <Button type="button" variant="outline" className="mt-4" onClick={() => void reload()}>
          Retry
        </Button>
      </div>
    )
  }

  const summary = connectionData?.summary
  const gapsCount = (summary?.partial ?? 0) + (summary?.none_connected ?? 0)
  const totalReps = summary?.total_reps ?? repConnections.length
  const fullyConnected = summary?.fully_connected ?? 0
  const requiredToolCount = requiredProviders.length

  return (
    <div className="mx-auto w-full min-w-0 max-w-none space-y-6 px-4 pb-10 pt-2 sm:px-7">
      <section aria-label="Connection overview metrics" className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <WorkspaceKpiStatisticCard
          density="compact"
          valueClassName="text-[20px] font-medium"
          title="Sales reps"
          valueDisplay={String(totalReps)}
          priorDisplay="On the roster"
          headerIcon={UserPlus}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
          explain={{
            meaning: 'Everyone on your team with the sales rep role.',
            calculation: 'Managers and admins are not counted here.',
            breakdownTitle: 'Connection status',
            breakdown: [
              { label: 'Fully connected', value: String(fullyConnected), share: totalReps ? (fullyConnected / totalReps) * 100 : 0 },
              { label: 'Missing a tool', value: String(gapsCount), share: totalReps ? (gapsCount / totalReps) * 100 : 0 },
            ],
          }}
        />
        <WorkspaceKpiStatisticCard
          density="compact"
          valueClassName="text-[20px] font-medium"
          title="Needs connection"
          valueDisplay={String(gapsCount)}
          priorDisplay="Missing at least one tool"
          headerIcon={AlertCircle}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.amber}
          explain={{
            meaning: 'Reps who haven’t linked every tool your workspace requires.',
            calculation: 'A rep counts here if even one required tool is not connected. Use Remind on their row to nudge them.',
            breakdownTitle: 'Who is missing what',
            breakdown: repConnections
              .filter((r) => !r.is_fully_connected)
              .map((r) => ({
                label: r.full_name || r.email,
                value: `${r.missing_count} missing`,
              })),
            emptyBreakdown: 'Everyone is connected.',
          }}
        />
        <WorkspaceKpiStatisticCard
          density="compact"
          valueClassName="text-[20px] font-medium"
          title="Fully connected"
          valueDisplay={
            summary && summary.required_count > 0
              ? `${fullyConnected} / ${totalReps}`
              : String(fullyConnected)
          }
          priorDisplay={
            requiredToolCount > 0
              ? `${requiredToolCount} required tool${requiredToolCount !== 1 ? 's' : ''}`
              : 'No tools configured yet'
          }
          headerIcon={CheckCircle2}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.emerald}
          explain={{
            meaning: 'Reps who have linked every required tool.',
            calculation:
              requiredToolCount > 0
                ? `Required tools: ${(connectionData?.required_provider_labels ?? requiredProviders).join(', ')}.`
                : 'No tools are required yet. Choose required tools in workspace settings.',
            breakdownTitle: 'Connected reps',
            breakdown: repConnections
              .filter((r) => r.is_fully_connected)
              .map((r) => ({ label: r.full_name || r.email, value: 'All linked' })),
            emptyBreakdown: 'No reps are fully connected yet.',
          }}
        />
      </section>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reps…"
              className="h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-3 text-sn-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/20"
            />
          </div>
          {requiredProviders.length > 0 ? (
            <div className="inline-flex items-center gap-0.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-0.5">
              {(
                [
                  { id: 'all' as const, label: 'All reps' },
                  { id: 'gaps' as const, label: `Not connected (${gapsCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setConnectionFilter(f.id)}
                  className={cn(
                    'rounded-[8px] px-3 py-1.5 text-sn-xs font-medium transition-colors',
                    connectionFilter === f.id
                      ? 'bg-[color:var(--blue)] text-white'
                      : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <Link
          href="/settings/integrations"
          className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
        >
          <Plug className="size-4" aria-hidden />
          Configure workspace tools
        </Link>
      </div>

      {requiredProviders.length === 0 ? (
        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-5 py-4 text-sn-sm text-[color:var(--t2)]">
          Connect workspace tools in{' '}
          <Link href="/settings/integrations" className="font-medium text-[color:var(--blue)] hover:underline">
            Integrations
          </Link>{' '}
          (e.g. Slack, Gmail) to track which reps have linked them and send connection reminders.
        </div>
      ) : (
        <TeamTablePanel
          title="Workspace connections"
          description="See which reps connected each team tool. Send a reminder to reps who still need to connect."
          icon={Plug}
          count={filteredRepConnections.length}
          pageSize={connectionsPagination.pageSize}
          currentPage={connectionsPagination.page}
          totalPages={connectionsPagination.totalPages}
          totalItems={filteredRepConnections.length}
          onPageChange={connectionsPagination.setPage}
          onPageSizeChange={connectionsPagination.setPageSize}
          minWidth="720px"
          thead={
            <TeamTableHeadRow>
              <TeamTableHeadCell className="w-[28%] text-left">Rep</TeamTableHeadCell>
              {requiredLabels.map((label, i) => (
                <TeamTableHeadCell key={requiredProviders[i]} className="text-center">
                  {label}
                </TeamTableHeadCell>
              ))}
              <TeamTableHeadCell className="w-[14%] text-left">Status</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[14%] text-right">Remind</TeamTableHeadCell>
            </TeamTableHeadRow>
          }
        >
          {connectionsPagination.slice.length === 0 ? (
            <tr>
              <TeamTableCell
                colSpan={requiredProviders.length + 3}
                className="py-12 text-center text-sn-sm text-[color:var(--t2)]"
              >
                {totalReps === 0
                  ? 'No sales reps on this team yet. Invite reps to see their connection status.'
                  : connectionFilter === 'gaps'
                    ? 'All reps are fully connected.'
                    : 'No sales reps on this team yet.'}
              </TeamTableCell>
            </tr>
          ) : (
            connectionsPagination.slice.map((row) => (
              <tr key={row.profile_id} className={teamTableDataRowClass()}>
                <TeamTableCell>
                  <p className="truncate font-medium text-[color:var(--t1)]">
                    {firstNameFromLabel(row.full_name) || row.full_name}
                  </p>
                  {row.email ? (
                    <p className="truncate text-sn-xs text-[color:var(--t3)]">{row.email}</p>
                  ) : null}
                </TeamTableCell>
                {requiredProviders.map((prov, i) => {
                  const st = row.providers[prov]?.status ?? 'disconnected'
                  return (
                    <TeamTableCell key={prov} className="text-center">
                      <ProviderStatusCell status={st} label={requiredLabels[i] ?? prov} />
                    </TeamTableCell>
                  )
                })}
                <TeamTableCell>
                  <ConnectionOverallBadge row={row} />
                </TeamTableCell>
                <TeamTableCell className="text-right">
                  {row.is_fully_connected ? (
                    null
                  ) : (
                    <button
                      type="button"
                      onClick={() => void openReminderDialog(row)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] px-2.5 py-1.5 text-sn-xs font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s2))]"
                    >
                      <Bell className="size-3" aria-hidden />
                      Remind
                    </button>
                  )}
                </TeamTableCell>
              </tr>
            ))
          )}
        </TeamTablePanel>
      )}

      <RepConnectReminderDialog
        open={reminderOpen}
        loading={reminderLoading}
        sending={reminderSending}
        draft={reminderDraft}
        title={reminderTitle}
        body={reminderBody}
        onTitleChange={setReminderTitle}
        onBodyChange={setReminderBody}
        onClose={closeReminderDialog}
        onSend={() => void handleSendReminder()}
      />

      <Toast toast={toast} />
    </div>
  )
}
