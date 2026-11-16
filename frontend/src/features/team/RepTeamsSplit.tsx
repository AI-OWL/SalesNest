'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  ListChecks,
  Play,
  Search,
  Target,
  TrendingUp,
  Users,
  UsersRound,
} from 'lucide-react'
import Link from 'next/link'
import { Toast, useToast } from '@/app/(shell)/settings/settings-sections'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import {
  completeAssignment,
  fetchTeam,
  fetchTeamPerformance,
  fetchTeams,
  type AssignmentType,
  type RepTeamDetail,
  type TeamAssignment,
  type TeamListItem,
  type TeamPerformance,
} from '@/features/teams/api'
import { dashDate, dashNum } from '@/features/teams/format'
import { cn } from '@/lib/utils'

function memberInitials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase()
}

function teamInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
  if (!parts.length) return 'T'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
}

function roleLabel(role: string) {
  if (role === 'salesrep' || role === 'rep') return 'Rep'
  if (role === 'admin') return 'Admin'
  if (role === 'owner') return 'Owner'
  if (role === 'manager') return 'Manager'
  return role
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

function scoreTone(score: number | null | undefined) {
  if (score == null || !Number.isFinite(score)) return 'text-[color:var(--t3)]'
  if (score >= 80) return 'text-[color:var(--g)]'
  if (score >= 60) return 'text-[color:var(--a)]'
  return 'text-[color:var(--r)]'
}

/**
 * Rep “Your teams” — same composition as the leaderboard page:
 * KPI strip → card list + sticky highlights panel.
 */
export function RepTeamsSplit({ active = true }: { active?: boolean }) {
  const reduceMotion = useReducedMotion()
  const qc = useQueryClient()
  const { toast, show: showToast } = useToast()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)

  const listQuery = useQuery({
    queryKey: ['teams', 'list'],
    queryFn: async () => {
      const res = await fetchTeams()
      if (res.error) throw new Error(res.error || 'Failed to load teams')
      return res.data || []
    },
    enabled: active,
  })

  const teams = useMemo(() => listQuery.data || [], [listQuery.data])
  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase()
    return teams.filter((t) => {
      if (t.archived_at) return false
      if (!q) return true
      return `${t.name} ${t.description ?? ''}`.toLowerCase().includes(q)
    })
  }, [teams, deferredSearch])

  useEffect(() => {
    if (!active) return
    if (filtered.length === 0) {
      if (selectedId) setSelectedId(null)
      return
    }
    if (!selectedId || !filtered.some((t) => t.id === selectedId)) {
      setSelectedId(filtered[0]!.id)
    }
  }, [active, filtered, selectedId])

  useEffect(() => {
    if (active) return
    setSelectedId(null)
    setSearch('')
  }, [active])

  const detailQuery = useQuery({
    queryKey: ['teams', selectedId],
    queryFn: async () => {
      const res = await fetchTeam(selectedId!)
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load team')
      return res.data as RepTeamDetail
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
  const perf = perfQuery.data
  const selectedList = filtered.find((t) => t.id === selectedId) ?? null

  const teammateSeats = useMemo(
    () => teams.reduce((sum, t) => sum + (t.archived_at ? 0 : t.member_count), 0),
    [teams],
  )

  const assignmentCount = team?.assignments.length ?? 0
  const completionPct = perf?.assignment_completion_pct
  const teamAvg = perf?.team_avg_score

  const snapshotKpis = [
    {
      title: 'Your teams',
      value: String(teams.filter((t) => !t.archived_at).length),
      hint: teams.length === 0 ? 'Not on a team yet' : 'Active memberships',
      icon: UsersRound,
      shell: REP_KPI_ICON_SHELL.violet,
    },
    {
      title: 'Teammates',
      value: String(teammateSeats),
      hint: 'Across your teams',
      icon: Users,
      shell: REP_KPI_ICON_SHELL.sky,
    },
    {
      title: 'Assignments',
      value: selectedId ? String(assignmentCount) : '—',
      hint: selectedList ? `On ${selectedList.name}` : 'Pick a team',
      icon: ClipboardList,
      shell: REP_KPI_ICON_SHELL.orange,
    },
    {
      title: 'Team progress',
      value:
        completionPct != null
          ? `${Math.round(completionPct)}%`
          : teamAvg != null
            ? `${Math.round(teamAvg)}`
            : '—',
      hint:
        completionPct != null
          ? 'Assignments complete'
          : teamAvg != null
            ? 'Avg practice score'
            : 'No scored practice yet',
      icon: Target,
      shell: REP_KPI_ICON_SHELL.emerald,
    },
  ] as const

  if (listQuery.isLoading) {
    return (
      <div className="mx-auto w-full min-w-0 max-w-none space-y-6 px-4 pb-10 pt-2 sm:px-7" aria-busy>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[88px] rounded-[12px] sn-skeleton" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(300px,400px)_minmax(0,1fr)]">
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[96px] rounded-[14px] sn-skeleton" />
            ))}
          </div>
          <div className="h-[28rem] rounded-[16px] sn-skeleton" />
        </div>
      </div>
    )
  }

  if (listQuery.error) {
    return (
      <div className="mx-auto w-full max-w-none px-4 pb-10 pt-2 sm:px-7">
        <div className="rounded-[16px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-5 py-10 text-center">
          <p className="text-sn-sm font-medium text-[color:var(--t1)]">Couldn’t load teams.</p>
          <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
            {(listQuery.error as Error).message || 'Check your connection and try again.'}
          </p>
          <button
            type="button"
            onClick={() => void listQuery.refetch()}
            className="mt-3 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-none space-y-8 px-4 pb-10 pt-2 sm:px-7">
      <section aria-label="Your teams snapshot">
        <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
          {snapshotKpis.map((item, i) => (
            <WorkspaceKpiStatisticCard
              key={item.title}
              title={item.title}
              valueDisplay={item.value}
              priorDisplay={item.hint}
              headerIcon={item.icon}
              headerIconShellClassName={item.shell}
              motionDelayMs={reduceMotion ? 0 : 70 + i * 75}
            />
          ))}
        </div>
      </section>

      <section aria-label="Your teams" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Your teams</h2>
          <div className="relative w-full sm:max-w-[280px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
              aria-hidden
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search teams…"
              aria-label="Search teams"
              className="h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-3 text-sn-sm text-[color:var(--t1)] placeholder:text-[color:var(--t2)] outline-none transition-colors focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]/25"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[16px] border border-dashed border-[color:var(--line2)] px-6 py-16 text-center">
            <UsersRound className="size-5 text-[color:var(--t2)]" aria-hidden />
            <p className="mt-3 text-sn-base font-semibold text-[color:var(--t1)]">
              {search.trim() ? `No results for “${search.trim()}”` : 'You’re not on a team yet'}
            </p>
            <p className="mt-1.5 max-w-sm text-sn-sm leading-snug text-[color:var(--t2)]">
              {search.trim()
                ? 'Try a different name or clear the search.'
                : 'When an admin adds you to a team, it shows up here with members and assigned work.'}
            </p>
          </div>
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(300px,400px)_minmax(0,1fr)]">
            <ol className="space-y-3" aria-label="Teams you belong to">
              {filtered.map((row, index) => (
                <TeamCard
                  key={row.id}
                  row={row}
                  index={index}
                  active={row.id === selectedId}
                  assignmentCount={row.id === selectedId ? assignmentCount : null}
                  onSelect={() => setSelectedId(row.id)}
                />
              ))}
            </ol>
            <div className="lg:sticky lg:top-4">
              {selectedId ? (
                <TeamHighlights
                  key={selectedId}
                  listItem={selectedList}
                  team={team}
                  perf={perf}
                  loading={detailQuery.isPending && !team}
                  error={detailQuery.error ? (detailQuery.error as Error).message : null}
                  onRetry={() => void detailQuery.refetch()}
                  perfLoading={perfQuery.isPending && !perf}
                  onAssignmentMutated={() => {
                    void qc.invalidateQueries({ queryKey: ['teams', selectedId] })
                    void qc.invalidateQueries({ queryKey: ['teams', selectedId, 'performance'] })
                  }}
                  showToast={showToast}
                />
              ) : null}
            </div>
          </div>
        )}
      </section>

      <Toast toast={toast} />
    </div>
  )
}

function TeamCard({
  row,
  index,
  active,
  assignmentCount,
  onSelect,
}: {
  row: TeamListItem
  index: number
  active: boolean
  assignmentCount: number | null
  onSelect: () => void
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={active}
        onClick={onSelect}
        className={cn(
          'w-full rounded-[14px] border bg-[color:var(--s1)] p-4 text-left transition-[border-color,box-shadow,background-color] duration-150',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35',
          active
            ? 'border-[color:var(--blue)] shadow-[0_0_0_1px_var(--blue)]'
            : 'border-[color:var(--line2)] hover:border-[color:var(--line)] hover:bg-[color:var(--s2)]',
        )}
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 w-7 shrink-0 text-sn-sm font-bold tabular-nums text-[color:var(--t3)]">
            #{index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-sn-base font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
                {row.name}
              </p>
              {active ? (
                <span className="rounded-full bg-[color:var(--blue)]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[color:var(--blue)]">
                  Viewing
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">
              {row.member_count} {row.member_count === 1 ? 'member' : 'members'}
              {assignmentCount != null
                ? ` · ${assignmentCount} assignment${assignmentCount === 1 ? '' : 's'}`
                : ''}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--t1)]">
                {row.member_count} people
              </span>
              {row.description ? (
                <span className="max-w-[14rem] truncate rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]">
                  {row.description}
                </span>
              ) : (
                <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--t1)]">
                  Team group
                </span>
              )}
            </div>
          </div>
        </div>
      </button>
    </li>
  )
}

function TeamHighlights({
  listItem,
  team,
  perf,
  loading,
  error,
  onRetry,
  perfLoading,
  onAssignmentMutated,
  showToast,
}: {
  listItem: TeamListItem | null
  team: RepTeamDetail | undefined
  perf: TeamPerformance | undefined
  loading: boolean
  error: string | null
  onRetry: () => void
  perfLoading: boolean
  onAssignmentMutated: () => void
  showToast: (message: string, tone?: 'success' | 'error') => void
}) {
  const reduceMotion = useReducedMotion()
  const name = team?.name ?? listItem?.name ?? 'Team'
  const members = team?.members ?? []
  const assignments = useMemo(() => {
    const source = (perf?.assignments?.length ? perf.assignments : team?.assignments) ?? []
    return [...source].sort((a, b) => {
      const aDue = a.due_at ? Date.parse(a.due_at) : Number.POSITIVE_INFINITY
      const bDue = b.due_at ? Date.parse(b.due_at) : Number.POSITIVE_INFINITY
      return aDue - bDue
    })
  }, [perf?.assignments, team?.assignments])

  const completeMut = useMutation({
    mutationFn: async (assignmentId: string) => {
      if (!team) throw new Error('Team still loading')
      const res = await completeAssignment(team.id, assignmentId)
      if (res.error || !res.data) throw new Error(res.error || 'Could not mark complete')
      return res.data
    },
    onSuccess: () => {
      showToast('Marked complete', 'success')
      onAssignmentMutated()
    },
    onError: (err: Error) => showToast(err.message, 'error'),
  })

  const tiles = [
    {
      label: 'Members',
      value: String(perf?.member_count ?? (members.length || listItem?.member_count || 0)),
      icon: Users,
      shell: REP_KPI_ICON_SHELL.violet,
    },
    {
      label: 'Assignments',
      value: String(assignments.length),
      icon: ClipboardList,
      shell: REP_KPI_ICON_SHELL.orange,
    },
    {
      label: 'Avg score',
      value: perf?.team_avg_score != null ? String(Math.round(perf.team_avg_score)) : '—',
      icon: TrendingUp,
      shell: REP_KPI_ICON_SHELL.emerald,
    },
    {
      label: 'Done',
      value:
        perf?.assignment_completion_pct != null
          ? `${Math.round(perf.assignment_completion_pct)}%`
          : '—',
      icon: Target,
      shell: REP_KPI_ICON_SHELL.sky,
    },
  ]

  const openWork = assignments.filter((a) => a.my_completed !== true)
  const strengths = [
    members.length > 0 ? `${members.length} teammate${members.length === 1 ? '' : 's'} on this group` : null,
    assignments.length > 0
      ? `${assignments.length} shared assignment${assignments.length === 1 ? '' : 's'} for the team`
      : null,
    perf?.skills_available && perf.skills[0]
      ? `Strongest signal so far: ${perf.skills[0].skill_name}`
      : null,
  ].filter(Boolean) as string[]

  const nextMoves = openWork.slice(0, 3).map((a) => {
    const due = a.due_at ? ` · due ${dashDate(a.due_at)}` : ''
    return `${a.title} (${assignmentTypeLabel(a.assignment_type)}${due})`
  })

  if (loading) {
    return (
      <div className="space-y-3 rounded-[16px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-6" aria-busy>
        <div className="h-12 w-2/3 sn-skeleton rounded-md" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 sn-skeleton rounded-[12px]" />
          ))}
        </div>
        <div className="h-28 sn-skeleton rounded-[12px]" />
      </div>
    )
  }

  if (error && !team) {
    return (
      <div className="rounded-[16px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-10 text-center">
        <p className="text-sn-sm text-[color:var(--t2)]">{error}</p>
        <button type="button" onClick={onRetry} className="mt-2 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline">
          Retry
        </button>
      </div>
    )
  }

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="sn-v3-scrollbar overflow-hidden rounded-[16px] border border-[color:var(--line2)] bg-[color:var(--s1)] lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto"
      aria-label={`${name} highlights`}
    >
      <header className="border-b border-[color:var(--line2)] px-6 py-5">
        <div className="flex items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-sn-sm font-bold text-white">
            {teamInitials(name)}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sn-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {name}
            </h3>
            <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
              {members.length || listItem?.member_count || 0} members
              {assignments.length ? ` · ${assignments.length} assignments` : ''}
            </p>
          </div>
        </div>
        <p className="mt-4 text-sn-sm font-medium leading-relaxed text-[color:var(--t1)]">
          {team?.description?.trim() ||
            team?.friendly_message?.trim() ||
            'Members, shared work, and practice signals for this team.'}
        </p>
      </header>

      <div className="space-y-6 px-6 py-5">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map((t) => (
            <div
              key={t.label}
              className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3"
            >
              <dt className="flex items-center gap-1.5 text-sn-xs font-medium text-[color:var(--t2)]">
                <span className={cn('flex size-5 items-center justify-center rounded-md', t.shell)}>
                  <t.icon className="size-3" aria-hidden />
                </span>
                {t.label}
              </dt>
              <dd
                className={cn(
                  'mt-1.5 text-sn-lg font-bold tabular-nums text-[color:var(--t1)]',
                  t.label === 'Avg score' && scoreTone(perf?.team_avg_score),
                )}
              >
                {perfLoading && t.label !== 'Members' && t.label !== 'Assignments' ? '…' : t.value}
              </dd>
            </div>
          ))}
        </dl>

        {strengths.length ? (
          <div className="rounded-[12px] border border-[color:color-mix(in_oklab,var(--blue)_18%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))] px-4 py-3.5">
            <p className="mb-2 flex items-center gap-1.5 text-sn-xs font-semibold uppercase tracking-[0.05em] text-[color:var(--t2)]">
              <CheckCircle2 className="size-3.5 text-[color:var(--blue)]" aria-hidden />
              What’s on this team
            </p>
            <ul className="space-y-2">
              {strengths.map((line) => (
                <li key={line} className="flex gap-2 text-sn-sm leading-relaxed text-[color:var(--t1)]">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div>
          <p className="mb-2 flex items-center gap-1.5 text-sn-xs font-semibold uppercase tracking-[0.05em] text-[color:var(--t3)]">
            <ClipboardList className="size-3.5" aria-hidden />
            Assigned work
          </p>
          {assignments.length === 0 ? (
            <p className="rounded-[12px] border border-dashed border-[color:var(--line2)] px-4 py-5 text-sn-sm text-[color:var(--t2)]">
              No assignments on this team yet.
            </p>
          ) : (
            <ul className="divide-y divide-[color:var(--line2)] overflow-hidden rounded-[12px] border border-[color:var(--line2)]">
              {assignments.map((item) => {
                const href = assignmentHref(item)
                const done = item.my_completed === true
                const overdue = (item.overdue_count ?? 0) > 0
                const meta = [
                  assignmentTypeLabel(item.assignment_type),
                  item.due_at ? `Due ${dashDate(item.due_at)}` : null,
                  done ? 'Completed' : item.my_completed === false ? 'Incomplete' : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
                return (
                  <li key={item.id} className="flex items-start justify-between gap-3 px-3.5 py-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 text-[color:var(--t3)]">
                        <AssignmentTypeIcon type={item.assignment_type} />
                      </span>
                      <div className="min-w-0">
                        {href ? (
                          <Link
                            href={href}
                            className="block truncate text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
                          >
                            {item.title}
                          </Link>
                        ) : (
                          <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{item.title}</p>
                        )}
                        <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{meta}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      {overdue ? (
                        <span className="rounded-full bg-[color:var(--at)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--a)]">
                          Overdue
                        </span>
                      ) : null}
                      {item.assignment_type === 'custom_task' && !done ? (
                        <button
                          type="button"
                          disabled={completeMut.isPending}
                          onClick={() => completeMut.mutate(item.id)}
                          className="rounded-md px-2 py-1 text-sn-xs font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s3)]"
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

        {nextMoves.length ? (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-sn-xs font-semibold uppercase tracking-[0.05em] text-[color:var(--t3)]">
              <ListChecks className="size-3.5" aria-hidden />
              Keep it going
            </p>
            <ol className="space-y-2">
              {nextMoves.map((move, i) => (
                <li key={move} className="flex gap-3 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-bold tabular-nums text-[color:var(--t2)]">
                    {i + 1}
                  </span>
                  <span>{move}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        <div>
          <p className="mb-2 flex items-center gap-1.5 text-sn-xs font-semibold uppercase tracking-[0.05em] text-[color:var(--t3)]">
            <Users className="size-3.5" aria-hidden />
            Members · {members.length}
          </p>
          <ul className="divide-y divide-[color:var(--line2)] overflow-hidden rounded-[12px] border border-[color:var(--line2)]">
            {members.length === 0 ? (
              <li className="px-3 py-4 text-sn-sm text-[color:var(--t3)]">No members yet.</li>
            ) : (
              members.map((member) => {
                const fullName = member.full_name || '—'
                const memberPerf = perf?.members.find((m) => m.user_id === member.user_id)
                return (
                  <li key={member.user_id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex size-9 shrink-0 items-center justify-center rounded-full text-sn-xs font-semibold"
                        style={{
                          background: 'color-mix(in oklab, var(--blue) 15%, var(--s3))',
                          color: 'var(--blue)',
                        }}
                      >
                        {memberInitials(fullName)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{fullName}</div>
                        <div className="text-sn-xs text-[color:var(--t3)]">
                          {roleLabel(member.role)}
                          {memberPerf?.last_practice_at
                            ? ` · Last practice ${dashDate(memberPerf.last_practice_at)}`
                            : ` · Joined ${dashDate(member.joined_team_at)}`}
                        </div>
                      </div>
                    </div>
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
                  </li>
                )
              })
            )}
          </ul>
        </div>
      </div>
    </motion.section>
  )
}
