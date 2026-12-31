'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Archive,
  BookOpen,
  ClipboardList,
  Pencil,
  Play,
  Plus,
  Search,
  Target,
  TrendingUp,
  Users,
  UsersRound,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { samePortalHref } from '@/features/admin-portal/routes';
import { Toast, useToast } from '@/app/(shell)/settings/settings-sections'
import { ScrollPop } from '@/components/ui/scroll-pop'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { CreateTeamPanel } from '@/features/team/CreateTeamPanel'
import { RepTeamsSplit } from '@/features/team/RepTeamsSplit'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import {
  addMembers,
  archiveTeam,
  completeAssignment,
  createTeam,
  fetchTeam,
  fetchTeamPerformance,
  fetchTeams,
  patchTeam,
  removeMember,
  type AdminTeamDetail,
  type AssignmentType,
  type PickerRep,
  type RepTeamDetail,
  type TeamAssignment,
  type TeamPerformance,
} from '@/features/teams/api'
import { dashDate, dashNum } from '@/features/teams/format'
import { adminTeamsListQueryKey } from '@/hooks/useAdminTeams'
import { formatRoleLabel, isRepRole } from '@/features/team/teamMemberUtils'
import {
  loadTeamMembers,
  teamMembersQueryKey,
  teamMembersStaleMs,
} from '@/features/team/teamMembersQuery'
import { useWorkspaceSalesRepsForPicker } from '@/features/team/teamPickerReps'
import type { TeamMember as SettingsTeamMember } from '@/features/settings/api'
import { isStaffRole } from '@/lib/auth/roles'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'

type StatusFilter = 'active' | 'archived' | 'all'

const primaryButtonClass =
  'inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-4 py-2 text-sn-sm font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 disabled:opacity-50'

const quietButtonClass =
  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-sn-xs font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 disabled:opacity-50'

const fieldClass =
  'mt-1 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-sn-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/20'

function isAdminDetail(team: AdminTeamDetail | RepTeamDetail): team is AdminTeamDetail {
  return 'version' in team && typeof team.version === 'number'
}

const EMPTY_METRIC = 'None'

function memberInitials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase()
}

function fail(message: string, status: number): never {
  const err = new Error(message) as Error & { status: number }
  err.status = status
  throw err
}

function scoreTone(score: number | null | undefined) {
  if (score == null || !Number.isFinite(score)) return 'text-[color:var(--t3)]'
  if (score >= 80) return 'text-[color:var(--g)]'
  if (score >= 60) return 'text-[color:var(--a)]'
  return 'text-[color:var(--r)]'
}

function assignmentTypeLabel(type: AssignmentType) {
  if (type === 'custom_task') return 'Task'
  if (type === 'module') return 'Module'
  if (type === 'scenario') return 'Scenario'
  if (type === 'course') return 'Course'
  return type
}

function assignmentHref(item: TeamAssignment): string | null {
  const ref = item.ref_id?.trim()
  if (item.assignment_type === 'course') return '/home/programs'
  if (item.assignment_type === 'module') {
    return ref ? `/hatch/learn/modules/${encodeURIComponent(ref)}` : '/home/programs'
  }
  if (item.assignment_type === 'scenario') {
    return ref ? `/training?scenario=${encodeURIComponent(ref)}` : '/training'
  }
  if (item.assignment_type === 'custom_task') return '/work-board'
  return null
}

function AssignmentTypeIcon({ type }: { type: AssignmentType }) {
  if (type === 'course' || type === 'module') return <BookOpen className="size-3.5 shrink-0" aria-hidden />
  if (type === 'scenario') return <Play className="size-3.5 shrink-0" aria-hidden />
  return <ClipboardList className="size-3.5 shrink-0" aria-hidden />
}

export function CustomTeamsTabContent({ active = true }: { active?: boolean }) {
  const role = useAuthStore((s) => s.role)
  const staff = isStaffRole(role)
  if (!staff) return <RepTeamsSplit active={active} />
  return <AdminCustomTeamsTabContent active={active} />
}

function AdminCustomTeamsTabContent({ active = true }: { active?: boolean }) {
  const qc = useQueryClient()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toast, show: showToast } = useToast()

  const creating = active && searchParams.get('create') === '1'

  const [selectedId, setSelectedId] = useState<string | null>(() => searchParams.get('team'))
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftDesc, setDraftDesc] = useState('')
  const [seededKey, setSeededKey] = useState('')
  const [adding, setAdding] = useState(false)
  const deferredSearch = useDeferredValue(search)

  function setCreateMode(next: boolean) {
    if (next) {
      setEditing(false)
      setAdding(false)
      setSeededKey('')
      router.replace(samePortalHref('/team?tab=teams&create=1'), { scroll: false })
      return
    }
    router.replace(samePortalHref('/team?tab=teams'), { scroll: false })
  }

  const listQuery = useQuery({
    queryKey: adminTeamsListQueryKey,
    queryFn: async () => {
      const res = await fetchTeams()
      if (res.error) throw new Error(res.error || 'Failed to load teams')
      return res.data || []
    },
    enabled: active,
  })

  const teams = useMemo(() => listQuery.data || [], [listQuery.data])

  const workspaceRosterQuery = useQuery({
    queryKey: teamMembersQueryKey,
    queryFn: loadTeamMembers,
    enabled: active,
    staleTime: teamMembersStaleMs,
  })

  const workspaceReps = useMemo(
    () => (workspaceRosterQuery.data ?? []).filter((m) => isRepRole(m.role)),
    [workspaceRosterQuery.data],
  )

  const bootstrapTeamMut = useMutation({
    mutationFn: async () => {
      if (workspaceReps.length === 0) {
        throw new Error('Add sales reps on the Members tab first.')
      }
      const res = await createTeam(
        {
          name: 'My sales team',
          description: 'Your workspace sales reps for coaching and assignments.',
          member_ids: workspaceReps.map((r) => r.id),
          added_source: 'manual',
        },
        crypto.randomUUID(),
      )
      if (res.error || !res.data) throw new Error(res.error || 'Could not create team')
      return res.data
    },
    onSuccess: (data) => {
      showToast(`Team created with ${workspaceReps.length} sales rep${workspaceReps.length === 1 ? '' : 's'}`, 'success')
      setSelectedId(data.id)
      setCreateMode(false)
      void invalidate()
    },
    onError: (err: Error) => showToast(err.message, 'error'),
  })

  const filteredTeams = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase()
    return teams.filter((team) => {
      const archived = Boolean(team.archived_at)
      if (statusFilter === 'active' && archived) return false
      if (statusFilter === 'archived' && !archived) return false
      if (!q) return true
      const hay = `${team.name} ${team.description ?? ''}`.toLowerCase()
      return hay.includes(q)
    })
  }, [teams, deferredSearch, statusFilter])

  // Keep selection valid as list/filter changes; auto-select first team (skip while creating).
  useEffect(() => {
    if (!active || creating || !listQuery.data) return
    if (filteredTeams.length === 0) {
      if (selectedId) setSelectedId(null)
      return
    }
    if (!selectedId || !filteredTeams.some((t) => t.id === selectedId)) {
      setSelectedId(filteredTeams[0]!.id)
      setEditing(false)
      setAdding(false)
      setSeededKey('')
    }
  }, [active, creating, filteredTeams, selectedId, listQuery.data])

  const detailQuery = useQuery({
    queryKey: ['teams', selectedId],
    queryFn: async () => {
      const res = await fetchTeam(selectedId!)
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load team')
      return res.data
    },
    enabled: active && Boolean(selectedId),
  })

  const perfQuery = useQuery({
    queryKey: ['teams', selectedId, 'performance'],
    queryFn: async () => {
      const res = await fetchTeamPerformance(selectedId!)
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load performance')
      return res.data
    },
    enabled: active && Boolean(selectedId),
  })

  const team = detailQuery.data
  const adminTeam = team && isAdminDetail(team) ? team : null
  const selectedListItem = teams.find((t) => t.id === selectedId) ?? null
  const archived = Boolean(team?.archived_at ?? selectedListItem?.archived_at)
  const canMutate = Boolean(adminTeam) && !archived

  if (editing && adminTeam) {
    const editKey = `${adminTeam.id}:${adminTeam.version}`
    if (editKey !== seededKey) {
      setSeededKey(editKey)
      setDraftName(adminTeam.name)
      setDraftDesc(adminTeam.description ?? '')
    }
  }

  useEffect(() => {
    if (active) return
    setSelectedId(null)
    setEditing(false)
    setSeededKey('')
    setAdding(false)
    setSearch('')
    setStatusFilter('active')
  }, [active])

  const invalidate = () => qc.invalidateQueries({ queryKey: ['teams'] })

  const patchMut = useMutation({
    mutationFn: async () => {
      if (!adminTeam) fail('Team is still loading', 0)
      const name = draftName.trim()
      if (name.length < 2 || name.length > 60) {
        fail('Team name must be 2 to 60 characters', 400)
      }
      const res = await patchTeam(adminTeam.id, {
        name,
        description: draftDesc.trim(),
        version: adminTeam.version,
      })
      if (res.status === 409) {
        fail(res.error || 'Team was updated by someone else; refresh and try again', 409)
      }
      if (res.error || !res.data) fail(res.error || 'Could not update team', res.status)
      return res.data
    },
    onSuccess: () => {
      setEditing(false)
      setSeededKey('')
      showToast('Team updated', 'success')
      void invalidate()
    },
    onError: (err: Error & { status?: number }) => {
      if (err.status === 409) setSeededKey('')
      showToast(err.message, 'error')
      if (err.status === 409) void invalidate()
    },
  })

  const archiveMut = useMutation({
    mutationFn: async (id: string) => {
      const res = await archiveTeam(id)
      if (res.error || !res.data) throw new Error(res.error || 'Could not archive team')
      return res.data
    },
    onSuccess: () => {
      showToast('Team archived. Members were notified once.', 'success')
      void invalidate()
    },
    onError: (err: Error) => showToast(err.message, 'error'),
  })

  const removeMut = useMutation({
    mutationFn: async (userId: string) => {
      if (!selectedId) throw new Error('No team selected')
      const res = await removeMember(selectedId, userId)
      if (res.error || !res.data) throw new Error(res.error || 'Could not remove member')
      return res.data
    },
    onSuccess: () => {
      showToast('Member removed', 'success')
      void invalidate()
    },
    onError: (err: Error) => showToast(err.message, 'error'),
  })

  const addMut = useMutation({
    mutationFn: async (userIds: string[]) => {
      if (!selectedId) throw new Error('No team selected')
      const res = await addMembers(selectedId, userIds)
      if (res.error || !res.data) throw new Error(res.error || 'Could not add members')
      return res.data
    },
    onSuccess: () => {
      setAdding(false)
      showToast('Members added', 'success')
      void invalidate()
    },
    onError: (err: Error) => showToast(err.message, 'error'),
  })

  function confirmArchive(id: string) {
    if (!window.confirm('Archiving stops new reminders. Members are notified once. Continue?')) return
    archiveMut.mutate(id)
  }

  const statusCounts = useMemo(() => {
    let activeCount = 0
    let archivedCount = 0
    for (const t of teams) {
      if (t.archived_at) archivedCount += 1
      else activeCount += 1
    }
    return { activeCount, archivedCount, all: teams.length }
  }, [teams])

  return (
    <div className="mx-auto w-full min-w-0 max-w-none space-y-4 px-4 pb-10 pt-2 sm:px-7">
      {listQuery.isLoading ? (
        <div className="grid min-h-[28rem] gap-4 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]" aria-busy>
          <div className="space-y-2 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-[10px] sn-sk" />
            ))}
          </div>
          <div className="space-y-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
            <div className="h-8 w-1/2 sn-sk rounded-md" />
            <div className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-20 sn-sk rounded-[12px]" />
              ))}
            </div>
            <div className="h-40 sn-sk rounded-[12px]" />
          </div>
        </div>
      ) : null}

      {listQuery.error ? (
        <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-10 text-center">
          <p className="text-sn-sm font-medium text-[color:var(--t1)]">Couldn’t load teams.</p>
          <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
            {(listQuery.error as Error).message || 'Check your connection and try again.'}
          </p>
          <button
            type="button"
            onClick={() => void listQuery.refetch()}
            className="mt-3 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
          >
            Retry
          </button>
        </div>
      ) : null}

      {!listQuery.isLoading && !listQuery.error ? (
        <ScrollPop>
          <div className="grid min-h-[32rem] gap-4 lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]">
            {/* ── Left: team list ─────────────────────────────────────── */}
            <aside className="flex min-h-0 flex-col overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)]">
              <div className="shrink-0 space-y-3 border-b border-[color:var(--line2)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sn-xs font-semibold uppercase tracking-[0.05em] text-[color:var(--t3)]">
                    All teams
                  </p>
                  <button
                    type="button"
                    onClick={() => setCreateMode(true)}
                    className={cn(
                      'inline-flex size-8 items-center justify-center rounded-[8px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35',
                      creating
                        ? 'bg-[color:var(--blue)] text-white'
                        : 'text-[color:var(--blue)] hover:bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))]',
                    )}
                    aria-label="Create team"
                    aria-pressed={creating}
                    title="Create team"
                  >
                    <Plus className="size-4" strokeWidth={2.25} aria-hidden />
                  </button>
                </div>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                    aria-hidden
                  />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search teams"
                    aria-label="Search teams"
                    className="h-9 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] pl-9 pr-3 text-sn-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/20"
                  />
                </div>
                <div
                  role="group"
                  aria-label="Filter by status"
                  className="flex flex-wrap gap-1"
                >
                  {(
                    [
                      { id: 'active' as const, label: 'Active', count: statusCounts.activeCount },
                      { id: 'archived' as const, label: 'Archived', count: statusCounts.archivedCount },
                      { id: 'all' as const, label: 'All', count: statusCounts.all },
                    ] as const
                  ).map((opt) => {
                    const selected = statusFilter === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setStatusFilter(opt.id)}
                        className={cn(
                          'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sn-xs font-semibold transition-colors',
                          selected
                            ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
                            : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                        )}
                      >
                        {opt.label}
                        <span className={cn('tabular-nums', selected ? 'text-white/80' : 'text-[color:var(--t3)]')}>
                          {opt.count}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <ul className="min-h-0 flex-1 overflow-y-auto p-1.5" role="listbox" aria-label="Teams">
                {filteredTeams.length === 0 ? (
                  <li className="flex flex-col items-center px-3 py-10 text-center">
                    <span className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] text-[color:var(--blue)]">
                      <UsersRound className="size-5" aria-hidden />
                    </span>
                    <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
                      {teams.length === 0 ? 'No teams yet' : 'No teams match this search.'}
                    </p>
                    <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
                      {teams.length === 0
                        ? 'Teams group reps for assignments. Your Members list does not appear here until you create a team.'
                        : 'Try a different filter or search.'}
                    </p>
                    {teams.length === 0 && workspaceReps.length > 0 ? (
                      <button
                        type="button"
                        disabled={bootstrapTeamMut.isPending}
                        onClick={() => bootstrapTeamMut.mutate()}
                        className={cn(primaryButtonClass, 'mt-4')}
                      >
                        <Users className="size-4" aria-hidden />
                        {bootstrapTeamMut.isPending ? 'Creating…' : `Set up with ${workspaceReps.length} rep${workspaceReps.length === 1 ? '' : 's'}`}
                      </button>
                    ) : teams.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setCreateMode(true)}
                        className={cn(primaryButtonClass, 'mt-4')}
                      >
                        <Plus className="size-4" aria-hidden />
                        Create team
                      </button>
                    ) : null}
                  </li>
                ) : (
                  filteredTeams.map((item) => {
                    const selected = !creating && item.id === selectedId
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            setSelectedId(item.id)
                            setEditing(false)
                            setAdding(false)
                            setSeededKey('')
                            if (creating) setCreateMode(false)
                          }}
                          className={cn(
                            'flex w-full items-start gap-3 rounded-[10px] px-3 py-2.5 text-left transition-colors',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)]/40',
                            selected
                              ? 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s1))]'
                              : 'hover:bg-[color:var(--s3)]/50',
                          )}
                        >
                          <span
                            className={cn(
                              'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full ring-1 ring-inset',
                              WORKSPACE_KPI_ICON_SHELL.violet,
                            )}
                          >
                            <Users className="size-4" aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                                {item.name}
                              </span>
                              {item.archived_at ? (
                                <span className="shrink-0 rounded-full bg-[color:var(--s3)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                                  Archived
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-0.5 block text-sn-xs tabular-nums text-[color:var(--t3)]">
                              {item.member_count} {item.member_count === 1 ? 'member' : 'members'}
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })
                )}
              </ul>
            </aside>

            {/* ── Right: create | detail + analysis ──────────────────── */}
            <section className="min-w-0 overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)]">
              {creating ? (
                <CreateTeamPanel
                  onCancel={() => setCreateMode(false)}
                  onCreated={(teamId) => {
                    showToast('Team created', 'success')
                    void invalidate()
                    setSelectedId(teamId)
                    setCreateMode(false)
                  }}
                />
              ) : !selectedId && teams.length === 0 && !creating ? (
                <TeamsBootstrapPanel
                  reps={workspaceReps}
                  loading={workspaceRosterQuery.isLoading}
                  bootstrapPending={bootstrapTeamMut.isPending}
                  onBootstrap={() => bootstrapTeamMut.mutate()}
                  onCreateCustom={() => setCreateMode(true)}
                />
              ) : !selectedId ? (
                <div className="flex h-full min-h-[20rem] flex-col items-center justify-center gap-3 px-6 text-center">
                  <p className="text-sn-sm text-[color:var(--t3)]">
                    Select a team, or create one to get started.
                  </p>
                  <button type="button" onClick={() => setCreateMode(true)} className={primaryButtonClass}>
                    <Plus className="size-4" aria-hidden />
                    Create team
                  </button>
                </div>
              ) : detailQuery.isLoading && !team ? (
                <div className="space-y-4 p-5" aria-busy aria-label="Loading team">
                  <div className="h-8 w-1/3 sn-sk rounded-md" />
                  <div className="grid grid-cols-3 gap-3">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="h-20 sn-sk rounded-[12px]" />
                    ))}
                  </div>
                  <div className="h-48 sn-sk rounded-[12px]" />
                </div>
              ) : detailQuery.error && !team ? (
                <div className="px-5 py-10 text-center">
                  <p className="text-sn-sm font-medium text-[color:var(--t1)]">Couldn’t load this team.</p>
                  <button
                    type="button"
                    className="mt-2 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
                    onClick={() => void detailQuery.refetch()}
                  >
                    Retry
                  </button>
                </div>
              ) : team ? (
                <div className="flex min-h-0 flex-col">
                  <header className="shrink-0 border-b border-[color:var(--line2)] px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-[1.15rem] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                          {team.name}
                        </h2>
                        <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
                          {archived
                            ? 'This team is archived.'
                            : team.description || 'Members assigned to this team.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canMutate && !editing ? (
                          <button type="button" className={quietButtonClass} onClick={() => setEditing(true)}>
                            <Pencil className="size-3.5" aria-hidden />
                            Edit
                          </button>
                        ) : null}
                        {canMutate ? (
                          <button
                            type="button"
                            className={cn(quietButtonClass, 'hover:text-[color:var(--r)]')}
                            onClick={() => confirmArchive(team.id)}
                          >
                            <Archive className="size-3.5" aria-hidden />
                            Archive
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {editing && adminTeam ? (
                      <form
                        className="mt-4 space-y-3 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-3"
                        onSubmit={(event) => {
                          event.preventDefault()
                          patchMut.mutate()
                        }}
                      >
                        <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
                          Name
                          <input
                            value={draftName}
                            onChange={(event) => setDraftName(event.target.value)}
                            maxLength={60}
                            autoFocus
                            className={fieldClass}
                          />
                        </label>
                        <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
                          Description
                          <textarea
                            value={draftDesc}
                            onChange={(event) => setDraftDesc(event.target.value)}
                            maxLength={500}
                            rows={2}
                            className={fieldClass}
                          />
                        </label>
                        <div className="flex gap-2">
                          <button type="submit" className={primaryButtonClass} disabled={patchMut.isPending}>
                            {patchMut.isPending ? 'Saving…' : 'Save'}
                          </button>
                          <button
                            type="button"
                            className={quietButtonClass}
                            onClick={() => {
                              setEditing(false)
                              setSeededKey('')
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : null}
                  </header>

                  <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
                    <QuickAnalysis
                      teamId={team.id}
                      perf={perfQuery.data}
                      loading={perfQuery.isPending && !perfQuery.data}
                      error={perfQuery.error ? (perfQuery.error as Error).message : null}
                      onRetry={() => void perfQuery.refetch()}
                      refreshing={perfQuery.isFetching && Boolean(perfQuery.data)}
                      assignments={team.assignments}
                      readOnly={false}
                      onAssignmentMutated={() => void invalidate()}
                    />

                    <section>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h3 className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                          Members · {team.members.length}
                        </h3>
                        {canMutate ? (
                          <button type="button" className={quietButtonClass} onClick={() => setAdding(true)}>
                            <Plus className="size-3.5" aria-hidden />
                            Add members
                          </button>
                        ) : null}
                      </div>
                      <ul className="divide-y divide-[color:var(--line2)] overflow-hidden rounded-[12px] border border-[color:var(--line2)]">
                        {team.members.length === 0 ? (
                          <TeamWorkspaceMembersEmpty
                            canMutate={canMutate}
                            existingIds={new Set((team.members || []).map((m) => m.user_id))}
                            onAdd={(ids) => addMut.mutate(ids)}
                            onOpenPicker={() => setAdding(true)}
                            pending={addMut.isPending}
                          />
                        ) : (
                          team.members.map((member) => {
                            const name = member.full_name || EMPTY_METRIC
                            const memberPerf = perfQuery.data?.members.find((m) => m.user_id === member.user_id)
                            return (
                              <li
                                key={member.user_id}
                                className="flex items-center justify-between gap-3 px-3 py-2.5 transition-colors hover:bg-[color:var(--s3)]/40"
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <span
                                    className="flex size-9 shrink-0 items-center justify-center rounded-full text-sn-xs font-semibold"
                                    style={{
                                      background: 'color-mix(in oklab, var(--blue) 15%, var(--s3))',
                                      color: 'var(--blue)',
                                    }}
                                  >
                                    {memberInitials(name)}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                                      {name}
                                    </div>
                                    <div className="text-sn-xs text-[color:var(--t3)]">
                                      {formatRoleLabel(member.role)}
                                      {memberPerf?.last_practice_at
                                        ? ` · Last practice ${dashDate(memberPerf.last_practice_at)}`
                                        : ` · Joined ${dashDate(member.joined_team_at)}`}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-3">
                                  {memberPerf ? (
                                    <div className="hidden text-right sm:block">
                                      <div className={cn('text-sn-sm font-semibold tabular-nums', scoreTone(memberPerf.overall_pct))}>
                                        {dashNum(memberPerf.overall_pct, 0)}
                                        {memberPerf.overall_pct != null ? '%' : ''}
                                      </div>
                                      <div className="text-sn-xs text-[color:var(--t3)]">
                                        {memberPerf.modules_completed} modules
                                      </div>
                                    </div>
                                  ) : null}
                                  {adminTeam ? (
                                    <button
                                      type="button"
                                      className={cn(quietButtonClass, 'hover:text-[color:var(--r)]')}
                                      disabled={removeMut.isPending}
                                      onClick={() => {
                                        if (
                                          !window.confirm(
                                            `We’ll notify ${name}. They’ll lose access to this team’s assignments.`,
                                          )
                                        ) {
                                          return
                                        }
                                        removeMut.mutate(member.user_id)
                                      }}
                                    >
                                      Remove
                                    </button>
                                  ) : null}
                                </div>
                              </li>
                            )
                          })
                        )}
                      </ul>
                    </section>
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        </ScrollPop>
      ) : null}

      <AddMembersDialog
        open={adding && Boolean(selectedId)}
        existingIds={new Set((team?.members || []).map((member) => member.user_id))}
        pending={addMut.isPending}
        onOpenChange={setAdding}
        onAdd={(ids) => addMut.mutate(ids)}
      />

      <Toast toast={toast} />
    </div>
  )
}

function QuickAnalysis({
  teamId,
  perf,
  loading,
  error,
  onRetry,
  refreshing,
  assignments,
  readOnly,
  onAssignmentMutated,
}: {
  teamId: string
  perf: TeamPerformance | undefined
  loading: boolean
  error: string | null
  onRetry: () => void
  refreshing: boolean
  assignments: TeamAssignment[]
  readOnly?: boolean
  onAssignmentMutated?: () => void
}) {
  const { show: showToast } = useToast()
  const completeMut = useMutation({
    mutationFn: async (assignmentId: string) => {
      const res = await completeAssignment(teamId, assignmentId)
      if (res.error || !res.data) throw new Error(res.error || 'Could not mark complete')
      return res.data
    },
    onSuccess: () => {
      showToast('Marked complete', 'success')
      onAssignmentMutated?.()
    },
    onError: (err: Error) => showToast(err.message, 'error'),
  })

  const agenda = useMemo(() => {
    const fromPerf = perf?.assignments ?? []
    const source = fromPerf.length > 0 ? fromPerf : assignments
    const sorted = [...source].sort((a, b) => {
      const aDue = a.due_at ? Date.parse(a.due_at) : Number.POSITIVE_INFINITY
      const bDue = b.due_at ? Date.parse(b.due_at) : Number.POSITIVE_INFINITY
      return aDue - bDue
    })
    // Reps see the full team workload; admins get a short agenda preview.
    return readOnly ? sorted : sorted.slice(0, 4)
  }, [perf?.assignments, assignments, readOnly])

  if (loading) {
    return (
      <div className="space-y-3" aria-busy>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[4.5rem] sn-sk rounded-[12px]" />
          ))}
        </div>
        <div className="h-28 sn-sk rounded-[12px]" />
      </div>
    )
  }

  if (error && !perf) {
    return (
      <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
        <p className="text-sn-sm text-[color:var(--t2)]">Couldn’t load team agenda.</p>
        {error ? (
          <p className="mt-1 text-sn-xs text-[color:var(--t3)]">{error}</p>
        ) : null}
        <button type="button" onClick={onRetry} className="mt-2 text-sn-xs font-semibold text-[color:var(--blue)] hover:underline">
          Retry
        </button>
      </div>
    )
  }

  const cards = [
    {
      label: 'Team avg score',
      value: perf?.team_avg_score != null ? `${Math.round(perf.team_avg_score)}` : EMPTY_METRIC,
      caption: perf?.skills_available ? 'From scored practice' : 'No scored practice yet',
      icon: TrendingUp,
      shell: WORKSPACE_KPI_ICON_SHELL.emerald,
    },
    {
      label: 'Assignments done',
      value:
        perf?.assignment_completion_pct != null
          ? `${Math.round(perf.assignment_completion_pct)}%`
          : EMPTY_METRIC,
      caption:
        (perf?.overdue_count ?? 0) > 0
          ? `${perf!.overdue_count} overdue`
          : agenda.length > 0
            ? `${agenda.length} on the agenda`
            : 'Nothing assigned yet',
      icon: Target,
      shell: WORKSPACE_KPI_ICON_SHELL.sky,
    },
    {
      label: 'Members',
      value: String(perf?.member_count ?? EMPTY_METRIC),
      caption:
        perf && perf.weak_skills.length > 0
          ? `Focus: ${perf.weak_skills.slice(0, 2).join(', ')}`
          : readOnly
            ? 'Your teammates'
            : 'Active on this team',
      icon: Users,
      shell: WORKSPACE_KPI_ICON_SHELL.violet,
    },
  ]

  return (
    <section
      aria-label="Team agenda"
      className={cn('transition-opacity duration-200', refreshing && 'opacity-[0.88]')}
    >
      <h3 className="mb-2 text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
        {readOnly ? 'Your team work' : 'Team agenda'}
      </h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.label}
              className="flex items-start gap-3 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-3"
            >
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full ring-1 ring-inset', card.shell)}>
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sn-xs text-[color:var(--t3)]">{card.label}</p>
                <p className="mt-0.5 text-sn-lg font-semibold tabular-nums leading-none text-[color:var(--t1)]">
                  {card.value}
                </p>
                <p className="mt-1 truncate text-sn-xs text-[color:var(--t2)]">{card.caption}</p>
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-3 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-3">
        <p className="text-sn-xs font-semibold text-[color:var(--t2)]">
          {readOnly ? 'Assigned to this team' : 'Upcoming work'}
        </p>
        {agenda.length === 0 ? (
          <p className="mt-2 text-sn-sm text-[color:var(--t3)]">
            {readOnly
              ? 'No assignments on this team yet.'
              : 'No assignments yet. Add focused practice from Courses when you’re ready.'}
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-[color:var(--line2)]">
            {agenda.map((item) => {
              const href = readOnly ? assignmentHref(item) : null
              const done = item.my_completed === true
              const overdue = (item.overdue_count ?? 0) > 0
              const meta = [
                assignmentTypeLabel(item.assignment_type),
                item.due_at ? `Due ${dashDate(item.due_at)}` : null,
                !readOnly && item.completion_pct != null
                  ? `${Math.round(item.completion_pct)}% done`
                  : null,
                readOnly && done ? 'Completed' : null,
                readOnly && item.my_completed === false ? 'Incomplete' : null,
              ]
                .filter(Boolean)
                .join(' · ')

              return (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="mt-0.5 text-[color:var(--t3)]">
                      <AssignmentTypeIcon type={item.assignment_type} />
                    </span>
                    <div className="min-w-0">
                      {href ? (
                        <Link
                          href={href}
                          className="block truncate text-sn-sm font-semibold text-[color:var(--blue)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
                        >
                          {item.title}
                        </Link>
                      ) : (
                        <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{item.title}</p>
                      )}
                      <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{meta}</p>
                      {item.note && readOnly ? (
                        <p className="mt-1 text-sn-xs text-[color:var(--t2)]">{item.note}</p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {overdue ? (
                      <span className="rounded-full bg-[color:var(--at)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--a)]">
                        Overdue
                      </span>
                    ) : null}
                    {readOnly && item.assignment_type === 'custom_task' && !done ? (
                      <button
                        type="button"
                        className={quietButtonClass}
                        disabled={completeMut.isPending}
                        onClick={() => completeMut.mutate(item.id)}
                      >
                        Mark complete
                      </button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {perf?.skills_available && perf.skills.length > 0 ? (
        <div className="mt-3 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-3">
          <p className="text-sn-xs font-semibold text-[color:var(--t2)]">Skill focus</p>
          <ul className="mt-2 space-y-1.5">
            {perf.skills.slice(0, 4).map((skill) => (
              <li key={skill.skill_id} className="flex items-center justify-between gap-3 text-sn-xs">
                <span className="truncate text-[color:var(--t1)]">{skill.skill_name}</span>
                <span className={cn('tabular-nums font-semibold', scoreTone(skill.avg_score))}>
                  {dashNum(skill.avg_score, 0)}
                  {skill.avg_score != null ? '/100' : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

function TeamsBootstrapPanel({
  reps,
  loading,
  bootstrapPending,
  onBootstrap,
  onCreateCustom,
}: {
  reps: SettingsTeamMember[]
  loading: boolean
  bootstrapPending: boolean
  onBootstrap: () => void
  onCreateCustom: () => void
}) {
  return (
    <div className="flex min-h-[20rem] flex-col p-5 sm:p-6">
      <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
        Get started
      </p>
      <h2 className="mt-1 text-[1.15rem] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
        Turn your sales reps into a team
      </h2>
      <p className="mt-2 max-w-lg text-sn-sm leading-relaxed text-[color:var(--t2)]">
        The <span className="font-medium text-[color:var(--t1)]">Members</span> tab is your full
        workspace roster. <span className="font-medium text-[color:var(--t1)]">Teams</span> are
        groups you create for coaching, agendas, and assignments. Create one to see your reps here.
      </p>

      <p className="mt-5 text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
        Sales reps on your workspace
      </p>
      {loading ? (
        <div className="mt-3 space-y-2" aria-busy>
          {[0, 1].map((i) => (
            <div key={i} className="h-12 sn-sk rounded-[10px]" />
          ))}
        </div>
      ) : reps.length === 0 ? (
        <p className="mt-3 text-sn-sm text-[color:var(--t3)]">
          No sales reps yet. Invite people from the Members tab first.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-[color:var(--line2)] overflow-hidden rounded-[12px] border border-[color:var(--line2)]">
          {reps.map((rep) => (
            <li
              key={rep.id}
              className="flex items-center gap-3 bg-[color:var(--s1)] px-3 py-2.5"
            >
              <span
                className="flex size-9 shrink-0 items-center justify-center rounded-full text-sn-xs font-semibold"
                style={{
                  background: 'color-mix(in oklab, var(--blue) 15%, var(--s3))',
                  color: 'var(--blue)',
                }}
              >
                {memberInitials(rep.full_name || rep.email)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                  {rep.full_name || rep.email}
                </span>
                <span className="block truncate text-sn-xs text-[color:var(--t3)]">{rep.email}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {reps.length > 0 ? (
          <button
            type="button"
            className={primaryButtonClass}
            disabled={bootstrapPending}
            onClick={onBootstrap}
          >
            <Users className="size-4" aria-hidden />
            {bootstrapPending
              ? 'Creating team…'
              : `Create “My sales team” with ${reps.length} rep${reps.length === 1 ? '' : 's'}`}
          </button>
        ) : null}
        <button type="button" className={quietButtonClass} onClick={onCreateCustom}>
          <Plus className="size-4" aria-hidden />
          Custom name & members
        </button>
      </div>
    </div>
  )
}

function TeamWorkspaceMembersEmpty({
  canMutate,
  existingIds,
  onAdd,
  onOpenPicker,
  pending,
}: {
  canMutate: boolean
  existingIds: Set<string>
  onAdd: (userIds: string[]) => void
  onOpenPicker: () => void
  pending: boolean
}) {
  const rosterQuery = useQuery({
    queryKey: teamMembersQueryKey,
    queryFn: loadTeamMembers,
    staleTime: teamMembersStaleMs,
  })

  const workspaceReps = useMemo(
  () =>
      (rosterQuery.data ?? []).filter((m) => isRepRole(m.role) && !existingIds.has(m.id)),
    [rosterQuery.data, existingIds],
  )

  if (rosterQuery.isLoading) {
    return (
      <li className="px-3 py-4">
        <div className="h-10 sn-sk rounded-md" aria-busy />
      </li>
    )
  }

  return (
    <li className="space-y-3 px-3 py-4">
      <p className="text-sn-sm text-[color:var(--t2)]">
        Custom teams don&apos;t copy your workspace roster automatically. Add people from your sales
        reps list to coach and assign work together.
      </p>
      {workspaceReps.length > 0 && canMutate ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={primaryButtonClass}
            disabled={pending}
            onClick={() => onAdd(workspaceReps.map((r) => r.id))}
          >
            Add all {workspaceReps.length} sales rep{workspaceReps.length === 1 ? '' : 's'}
          </button>
          <button type="button" className={quietButtonClass} disabled={pending} onClick={onOpenPicker}>
            Pick members
          </button>
        </div>
      ) : canMutate ? (
        <button type="button" className={primaryButtonClass} onClick={onOpenPicker}>
          Add members
        </button>
      ) : (
        <p className="text-sn-sm text-[color:var(--t3)]">No members on this team yet.</p>
      )}
    </li>
  )
}

function AddMembersDialog({
  open,
  existingIds,
  pending,
  onOpenChange,
  onAdd,
}: {
  open: boolean
  existingIds: Set<string>
  pending: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (userIds: string[]) => void
}) {
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const deferredSearch = useDeferredValue(search)

  useEffect(() => {
    if (open) return
    setSearch('')
    setSelected(new Set())
  }, [open])

  const { items: mergedReps, isLoading, workspaceRepCount, pickerError } = useWorkspaceSalesRepsForPicker(
    deferredSearch,
    open,
  )

  const choices = useMemo(
    () => mergedReps.filter((rep) => !existingIds.has(rep.user_id)),
    [mergedReps, existingIds],
  )

  const total = workspaceRepCount || choices.length

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setSelected(new Set())
        onOpenChange(next)
      }}
    >
      <DialogContent className="z-[130] sm:max-w-lg" overlayClassName="z-[120]">
        <DialogHeader>
          <DialogTitle className="text-[color:var(--t1)]">Add members</DialogTitle>
          <DialogDescription className="text-[color:var(--t2)]">
            Same sales reps as the Members tab. Search and add them to this team.
          </DialogDescription>
        </DialogHeader>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name"
          aria-label="Search reps"
          className={fieldClass}
        />
        <div className="max-h-64 overflow-y-auto rounded-xl border border-[color:var(--line2)]">
          {isLoading ? (
            <div className="space-y-2 p-3" aria-busy>
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-8 rounded-md sn-skeleton" />
              ))}
            </div>
          ) : null}
          {pickerError ? (
            <p className="px-3 py-4 text-sn-sm text-[color:var(--t2)]">
              Metrics picker unavailable; showing workspace roster.
            </p>
          ) : null}
          {!isLoading && choices.length === 0 ? (
            <p className="px-3 py-4 text-sn-sm text-[color:var(--t3)]">
              {search.trim()
                ? 'No reps match this search, or they are already on the team.'
                : 'Everyone on your roster is already on this team, or invite more reps first.'}
            </p>
          ) : null}
          <ul>
            {choices.map((rep: PickerRep) => {
              const label = rep.full_name || rep.email || 'Rep'
              return (
                <li key={rep.user_id} className="border-t border-[color:var(--line2)] first:border-t-0">
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors hover:bg-[color:var(--s3)]/50">
                    <input
                      type="checkbox"
                      checked={selected.has(rep.user_id)}
                      onChange={() => toggle(rep.user_id)}
                      aria-label={`Select ${label}`}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sn-sm font-medium text-[color:var(--t1)]">{label}</span>
                      <span className="block text-sn-xs text-[color:var(--t3)]">{formatRoleLabel(rep.role)}</span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        </div>
        {total > choices.length ? (
          <p className="text-sn-xs text-[color:var(--t3)]">Showing the first 25. Refine the search to find others.</p>
        ) : null}
        <DialogFooter>
          <button
            type="button"
            className={primaryButtonClass}
            disabled={pending || selected.size === 0}
            onClick={() => onAdd(Array.from(selected))}
          >
            {pending ? 'Adding…' : `Add ${selected.size || ''}`.trim()}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
