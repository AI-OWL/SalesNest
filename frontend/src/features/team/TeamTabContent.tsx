'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpDown, ChevronDown, LayoutGrid, List, Loader2, Mail, Search, UserPlus, Users, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isoDateOnly } from '@/lib/analytics/analyticsDateRange'
import { useAuthStore } from '@/store/authStore'
import { useInvitationsStore } from '@/store/invitationsStore'
import { nudgeMember, removeMember, updateMemberRole, type TeamMember } from '@/features/settings/api'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { AssignHuddleDialog, type AssignTarget } from '@/components/overview/AssignHuddleDialog'
import { BLUE_TEXT, DIVIDER, EDGE, FOCUS_RING, InlineError, Pager, PRIMARY_BTN, QUIET_BTN, TEXT_LINK, useHuddleToast } from '@/components/overview/huddleUi'
import { DateRangeFilter, FILTER_EDGE } from '@/components/overview/OverviewFilters'
import { presetRange, rangePhrase, rangeQuery, type OverviewRange } from '@/components/overview/overviewRange'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { OVERVIEW_PILL, repHref, useOverviewKpis, type OverviewKpis } from '@/components/workspace/AdminOverviewKpis'
import { OverviewKpiInfoTip } from '@/components/workspace/OverviewWeekGlanceKpi'
import { fetchTeamMonthlyGoals, parseTeamMonthlyGoal } from '@/features/home/adminTeamGoalsApi'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'
import { canManageMember, formatRoleLabel, isLeaderRole, isRepRole, memberRoleMatches } from '@/features/team/teamMemberUtils'
import { TeamMemberRowActions } from '@/features/team/TeamMemberRowActions'
import { TeamMemberCrudDialogs } from '@/features/team/TeamMemberCrudDialogs'
import { loadTeamMembers, teamMembersQueryKey, teamMembersStaleMs } from '@/features/team/teamMembersQuery'
import { useAppTopLoader } from '@/hooks/useAppTopLoader'
import { drillFor, matchesFilter, matchesSearch, ROSTER_SORTS, sortRows, teamFilters, type RosterRow, type RosterSort } from './teamRoster'
import { LeaderView, MUTED, RepGrid, RepList, REVOKE_BTN, RosterSkeleton, SURFACE, type RosterActions } from './TeamRosterViews'

const PAGE_SIZE = 12
const VIEW_KEY = 'sn-team-roster-view'
const SHELL = 'mx-auto w-full min-w-0 max-w-none space-y-4 px-4 pb-10 pt-2 sm:px-7'
const CHIP = cn('inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium transition-colors', FOCUS_RING)
const chipClass = (on: boolean) =>
  cn(CHIP, on ? cn(OVERVIEW_PILL.blue, 'ring-1 ring-inset ring-[color:var(--bb)]') : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] dark:hover:bg-[color:var(--s4)]')
const ICON_BTN = cn('inline-flex size-9 shrink-0 items-center justify-center rounded-lg border bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] dark:hover:bg-[color:var(--s4)]', FILTER_EDGE, FOCUS_RING)

/** A rolling 30 days, so scores don't vanish on the first of the month. */
function defaultRange(): OverviewRange {
  const now = new Date()
  return { preset: 'custom', start: isoDateOnly(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)), end: isoDateOnly(now) }
}

type Filter = { id: string; label: string; count: number }

function Empty({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className={cn(SURFACE, 'items-center px-5 py-12 text-center')}>
      <span className={cn('mb-3 flex size-11 items-center justify-center rounded-full', OVERVIEW_PILL.blue)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="text-[15px] font-medium text-[color:var(--t1)]">{title}</p>
      {text ? <p className={cn('mt-1 max-w-sm text-[13px]', MUTED)}>{text}</p> : null}
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  )
}

type TeamTabContentProps = {
  onViewRankings?: (userId: string) => void
  /** When false, skip NextTopLoader (tab is hidden or parent owns it). Default true. */
  driveTopLoader?: boolean
}

export function TeamTabContent({ onViewRankings, driveTopLoader = true }: TeamTabContentProps) {
  const router = useRouter()
  const { role: actorRole, initialized, user, profile } = useAuthStore()
  const queryClient = useQueryClient()
  const { show: showToast, node: toast } = useHuddleToast()
  const { invitations, fetchInvitations, revokeInvitation, checkPaywall } = useInvitationsStore()

  const [picked, setPicked] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<RosterSort>('priority')
  const [grid, setGrid] = useState(false)
  const [range, setRange] = useState(defaultRange)
  const [paging, setPaging] = useState({ key: '', page: 1 })
  const [roleplay, setRoleplay] = useState<AssignTarget | null>(null)
  const [assignTarget, setAssignTarget] = useState<TeamMember | null>(null)
  const [roleTarget, setRoleTarget] = useState<TeamMember | null>(null)
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null)
  const [pendingRole, setPendingRole] = useState<'rep' | 'admin'>('rep')
  const [saving, setSaving] = useState(false)
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null)

  useEffect(() => {
    try { setGrid(localStorage.getItem(VIEW_KEY) === 'grid') } catch { /* storage blocked */ }
  }, [])
  const chooseView = (next: boolean) => {
    setGrid(next)
    try { localStorage.setItem(VIEW_KEY, next ? 'grid' : 'list') } catch { /* storage blocked */ }
  }

  useEffect(() => {
    void fetchInvitations(false)
    void checkPaywall()
  }, [fetchInvitations, checkPaywall])

  const membersQuery = useQuery({
    queryKey: [...teamMembersQueryKey, user?.id, actorRole],
    queryFn: loadTeamMembers,
    enabled: Boolean(initialized && user?.id),
    staleTime: teamMembersStaleMs,
    retry: (failureCount, err) => {
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.toLowerCase().includes('not authenticated') && failureCount < 4) return true
      return failureCount < 2
    },
  })

  const rangeQs = rangeQuery(range)
  const kpiQuery = useOverviewKpis(null, rangeQs)
  const kpis = kpiQuery.data
  const [year, month] = range.end.split('-').map(Number) as [number, number]
  const goalsQuery = useQuery({
    queryKey: ['admin-team-goals', user?.id, year, month],
    queryFn: async () => {
      const res = await fetchTeamMonthlyGoals(year, month)
      if (res.error || !res.data) throw new Error(res.error || 'Failed to load team goals')
      return parseTeamMonthlyGoal(res.data)
    },
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  })
  const coursesQuery = useQuery({
    queryKey: ['team-assignable-courses', user?.id],
    queryFn: async () =>
      (await fetchHatchCoursesForLibrary()).filter((c) => c.status !== 'archived').map((c) => ({ id: c.id, title: c.title })),
    enabled: Boolean(user?.id),
    staleTime: 60_000,
  })
  const courses = coursesQuery.data ?? []

  const selfAvatar = user?.user_metadata?.avatar_url as string | undefined
  const members = useMemo(() => {
    const loaded = (membersQuery.data ?? []).map((m) =>
      m.is_current_user && !m.avatar_url && selfAvatar ? { ...m, avatar_url: selfAvatar } : m,
    )
    if (!user?.id || loaded.some((member) => member.id === user.id || member.is_current_user)) return loaded
    const self: TeamMember = {
      id: user.id,
      full_name: (typeof profile?.full_name === 'string' && profile.full_name.trim()) || user.email?.split('@')[0] || 'You',
      email: (typeof profile?.email === 'string' && profile.email) || user.email || '',
      role: actorRole === 'salesrep' ? 'rep' : 'admin',
      status: 'active',
      is_current_user: true,
      avatar_url: selfAvatar,
    }
    return [...loaded, self]
  }, [membersQuery.data, user, profile, actorRole, selfAvatar])

  const pageLoading = !membersQuery.isFetched && (membersQuery.isPending || membersQuery.isFetching)
  useAppTopLoader(driveTopLoader && pageLoading)

  const refreshMembers = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: teamMembersQueryKey })
    void queryClient.invalidateQueries({ queryKey: ['admin-overview-kpis'] })
    void checkPaywall()
  }, [queryClient, checkPaywall])

  const nudge = useMutation({
    mutationFn: async (member: TeamMember) => {
      const res = await nudgeMember(member.id)
      if (res.error || !res.data) throw new Error(res.error || "Couldn't send the nudge. Try again.")
      return res.data
    },
    onSuccess: (res, member) => {
      queryClient.setQueriesData<OverviewKpis>({ queryKey: ['admin-overview-kpis'] }, (d) =>
        d?.roster ? { ...d, roster: d.roster.map((r) => (r.user_id === member.id ? { ...r, nudged_at: res.nudged_at } : r)) } : d,
      )
      showToast(res.sent ? `Nudge sent to ${member.full_name}` : `${member.full_name} was already nudged today`)
    },
    onError: (err: Error) => showToast(err.message, 'error'),
  })

  const handleRoleSave = async () => {
    if (!roleTarget) return
    setSaving(true)
    const { error } = await updateMemberRole(roleTarget.id, pendingRole === 'admin' ? 'admin' : 'salesrep')
    setSaving(false)
    if (error) return showToast(error, 'error')
    showToast(`Updated role for ${roleTarget.full_name}`, 'success')
    setRoleTarget(null)
    refreshMembers()
  }

  const handleRemove = async () => {
    if (!removeTarget) return
    setSaving(true)
    const { error } = await removeMember(removeTarget.id)
    setSaving(false)
    if (error) return showToast(error, 'error')
    showToast(`${removeTarget.full_name} removed from team`, 'success')
    setRemoveTarget(null)
    refreshMembers()
  }

  const handleRevokeInvite = async (inviteId: string, email: string) => {
    setRevokingInviteId(inviteId)
    const ok = await revokeInvitation(inviteId)
    setRevokingInviteId(null)
    if (!ok) return showToast('Could not revoke invitation', 'error')
    showToast(`Revoked invite for ${email}`, 'success')
    void checkPaywall()
  }

  const rows = useMemo<RosterRow[]>(() => {
    const reps = new Map((kpis?.roster ?? []).map((r) => [r.user_id, r]))
    const skills = new Map((kpis?.skill_focus.reps ?? []).map((r) => [r.user_id, r.skills[0]]))
    return members
      .filter((m) => isRepRole(m.role))
      .map((member) => {
        const skill = skills.get(member.id) // weakest first
        return { member, rep: reps.get(member.id), skill: skill?.score != null ? { ...skill, score: skill.score } : undefined }
      })
  }, [members, kpis])
  const leaders = useMemo(() => members.filter((m) => isLeaderRole(m.role)), [members])
  const pendingInvites = useMemo(() => invitations.filter((i) => i.status === 'pending'), [invitations])

  const scored = Boolean(kpis?.roster)
  const repFilters: Filter[] = [
    { id: 'all', label: 'All' },
    ...(scored ? [{ id: 'attention', label: 'Needs attention' }, { id: 'ready', label: 'Floor ready' }, { id: 'hatch', label: 'In Hatch' }] : []),
  ].map((f) => ({ ...f, count: rows.filter((r) => matchesFilter(r, f.id)).length }))
  const teams = teamFilters(rows)
  const otherFilters: Filter[] = [
    { id: 'leaders', label: 'Managers', count: leaders.length },
    { id: 'pending', label: 'Invitations', count: pendingInvites.length },
  ]
  const known = [...repFilters, ...teams, ...otherFilters].some((f) => f.id === picked)
  const filter = picked && known ? picked : rows.length ? 'all' : 'leaders'
  const showReps = filter !== 'leaders' && filter !== 'pending'

  const shownReps = sortRows(rows.filter((r) => matchesFilter(r, filter) && matchesSearch(r.member, search, r.rep?.group)), sort)
  const shownLeaders = leaders.filter((m) => matchesSearch(m, search))
  const shownInvites = pendingInvites.filter((i) => (i.email ?? '').toLowerCase().includes(search.trim().toLowerCase()))
  const total = showReps ? shownReps.length : filter === 'leaders' ? shownLeaders.length : shownInvites.length
  const pageKey = `${filter}|${search}|${sort}`
  const page = Math.min(paging.key === pageKey ? paging.page : 1, Math.max(1, Math.ceil(total / PAGE_SIZE)))
  const slice = <T,>(list: T[]) => list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  if (pageLoading) {
    return (
      <div id="team-roster" className={SHELL}>
        <div className="sn-sk h-[54px] rounded-[14px]" />
        <RosterSkeleton grid={grid} />
      </div>
    )
  }
  if (membersQuery.isError) {
    return (
      <div id="team-roster" className={SHELL}>
        <Empty icon={Users} title="Couldn't load your team" text="Check your connection and try again.">
          <button type="button" className={PRIMARY_BTN} onClick={() => void membersQuery.refetch()}>Try again</button>
        </Empty>
      </div>
    )
  }

  const baseMenu = (member: TeamMember) => ({
    name: member.full_name,
    onViewProfile: () => router.push(repHref(member.id)),
    ...(canManageMember(actorRole, member)
      ? {
          onChangeRole: () => {
            setRoleTarget(member)
            setPendingRole(memberRoleMatches(member.role, 'admin') ? 'admin' : 'rep')
          },
          onRemove: () => setRemoveTarget(member),
        }
      : {}),
  })
  const actions: RosterActions = {
    nudging: nudge.isPending ? nudge.variables.id : null,
    onNudge: (row) => nudge.mutate(row.member),
    onAssign: (row) => {
      const { actionId, score } = drillFor(row)
      setRoleplay({ actionId, teamId: null, rep: { id: row.member.id, score }, fallback: true })
    },
    menu: (row) => {
      const { member, rep } = row
      return (
        <TeamMemberRowActions
          {...baseMenu(member)}
          onAssignRoleplay={rep && (rep.needs_attention || grid) ? () => actions.onAssign(row) : undefined}
          onNudge={rep && !rep.needs_attention && !rep.nudged_at ? () => actions.onNudge(row) : undefined}
          onAssignTraining={() =>
            courses.length ? setAssignTarget(member) : showToast('Create a Hatch course in the Library before assigning.', 'error')
          }
          onViewRankings={onViewRankings ? () => onViewRankings(member.id) : undefined}
        />
      )
    },
  }

  const chip = (f: Filter) => (
    <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setPicked(f.id)} className={chipClass(filter === f.id)}>
      {f.id === 'attention' && f.count > 0 ? <span aria-hidden className="size-1.5 rounded-full bg-[color:var(--a)]" /> : null}
      <span className="max-w-[9rem] truncate">{f.label}</span>
      <span className="font-normal tabular-nums opacity-70">{f.count}</span>
    </button>
  )
  const teamPick = teams.find((f) => f.id === filter)
  const sortLabel = ROSTER_SORTS.find((s) => s.id === sort)?.label

  const isDefault = range.preset === 'custom' && rangeQs === rangeQuery(defaultRange())
  const phrase = isDefault ? 'in the last 30 days' : rangePhrase(range)
  const wider = presetRange('sixMonths')
  const noScores = scored && rows.length > 0 && !rows.some((r) => r.rep?.practice_score != null || r.rep?.call_score != null)
  const RepView = grid ? RepGrid : RepList

  let body: ReactNode
  if (showReps && !rows.length) {
    body = (
      <Empty icon={UserPlus} title="No reps yet" text="Invite your sales team to track their progress and scores here.">
        <Link href="/team/invite" className={PRIMARY_BTN}>Invite rep</Link>
      </Empty>
    )
  } else if (showReps && kpiQuery.isPending) {
    body = <RosterSkeleton grid={grid} />
  } else if (!total) {
    body = search.trim() ? (
      <Empty icon={Search} title={`No matches for "${search.trim()}"`}>
        <button type="button" className={QUIET_BTN} onClick={() => setSearch('')}>Clear search</button>
      </Empty>
    ) : filter === 'pending' ? (
      <Empty icon={Mail} title="No pending invitations" text="People you invite show up here until they join.">
        <Link href="/team/invite" className={QUIET_BTN}>Invite rep</Link>
      </Empty>
    ) : (
      <Empty icon={Users} title={filter === 'attention' ? 'No reps need attention' : 'No one here yet'}>
        {showReps ? <button type="button" className={QUIET_BTN} onClick={() => setPicked('all')}>Show all reps</button> : null}
      </Empty>
    )
  } else if (showReps) {
    body = (
      <RepView
        rows={slice(shownReps)}
        actions={actions}
        target={kpis?.skill_focus.target ?? 80}
        goal={kpis?.weekly_practice_goal ?? 5}
        phrase={phrase}
        month={new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'long' })}
        sales={new Map((goalsQuery.data?.rows ?? []).map((r) => [r.userId.toLowerCase(), r]))}
        salesState={goalsQuery.data ? 'ready' : goalsQuery.isError ? 'error' : 'loading'}
      />
    )
  } else if (filter === 'leaders') {
    body = <LeaderView members={slice(shownLeaders)} grid={grid} menu={(m) => <TeamMemberRowActions {...baseMenu(m)} />} />
  } else {
    body = (
      <ul id="team-pending-invitations" className={cn(SURFACE, DIVIDER)}>
        {slice(shownInvites).map((inv) => (
          <li key={inv.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
            <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full border border-dashed', FILTER_EDGE, MUTED)}>
              <Mail className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium text-[color:var(--t1)]">{inv.email}</p>
              <p className={cn('text-[12.5px]', MUTED)}>{formatRoleLabel(inv.role || 'rep')} · Waiting to accept</p>
            </div>
            {actorRole === 'admin' ? (
              <button type="button" disabled={revokingInviteId === inv.id} onClick={() => void handleRevokeInvite(inv.id, inv.email)} className={REVOKE_BTN}>
                {revokingInviteId === inv.id ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
                Revoke
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    )
  }

  return (
    <section id="team-roster" aria-label="Members" className={SHELL}>
      <div className={cn(SURFACE, 'flex-row flex-wrap items-center justify-between gap-2 p-2')}>
        <div role="group" aria-label="Filter members" className="flex min-w-0 max-w-full items-center gap-1 overflow-x-auto p-0.5 [scrollbar-width:none] lg:flex-wrap">
          {repFilters.map(chip)}
          {teams.length ? (
            <DropdownMenu>
              <DropdownMenuTrigger className={chipClass(Boolean(teamPick))}>
                <span className="max-w-[9rem] truncate">{teamPick?.label ?? 'By team'}</span>
                <ChevronDown className="size-3.5" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {teams.map((f) => (
                  <DropdownMenuItem key={f.id} onClick={() => setPicked(f.id)} className="justify-between gap-4 text-[13px]">
                    {f.label} <span className={MUTED}>{f.count}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          <span aria-hidden className={cn('mx-1 h-5 shrink-0 border-l', EDGE)} />
          {otherFilters.map(chip)}
        </div>

        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:w-48">
            <Search className={cn('pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2', MUTED)} aria-hidden />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={showReps ? 'Search reps' : 'Search'}
              aria-label="Search members"
              className={cn('h-9 w-full rounded-lg border bg-transparent pl-8 pr-8 text-[13px] text-[color:var(--t1)] transition-colors placeholder:text-[color:var(--t3)] hover:border-[color:var(--bb)]', FILTER_EDGE, FOCUS_RING, 'focus-visible:ring-offset-0')}
            />
            {search ? (
              <button type="button" aria-label="Clear search" onClick={() => setSearch('')} className={cn('absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 hover:text-[color:var(--t1)]', MUTED, FOCUS_RING)}>
                <X className="size-3.5" aria-hidden />
              </button>
            ) : null}
          </div>
          {filter !== 'pending' ? (
            <div role="group" aria-label="View as" className="flex shrink-0 rounded-lg bg-[color:var(--s3)] p-0.5 dark:bg-[color:var(--s1)]">
              {([[false, 'List view', List], [true, 'Grid view', LayoutGrid]] as const).map(([value, label, Icon]) => (
                <button
                  key={label}
                  type="button"
                  aria-label={label}
                  title={label}
                  aria-pressed={grid === value}
                  onClick={() => chooseView(value)}
                  className={cn(
                    'inline-flex size-8 items-center justify-center rounded-md transition-colors',
                    FOCUS_RING,
                    grid === value ? cn('bg-[color:var(--s1)] shadow-sm ring-1 ring-[color:var(--bb)] dark:bg-[color:var(--s4)]', BLUE_TEXT) : cn(MUTED, 'hover:text-[color:var(--t1)]'),
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {showReps && rows.length ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className={cn('flex items-center gap-1.5 text-[13px]', MUTED)}>
            <span>{noScores ? `No scores ${phrase}.` : isDefault ? 'Scores from the last 30 days' : `Scores ${phrase}`}</span>
            <OverviewKpiInfoTip
              title="Rep scores"
              meaning={`Needs attention uses the same rules as Overview: flagged calls, a score below 65, overdue work, open walkarounds, or fewer than ${kpis?.weekly_practice_goal ?? 5} practice sessions. Floor ready reps finished Hatch and their readiness checks.`}
            />
            {noScores && range.start > wider.start ? (
              <button type="button" className={cn(TEXT_LINK, 'ml-1')} onClick={() => setRange(wider)}>Show last 6 months</button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger aria-label={`Sort reps: ${sortLabel}`} className={cn(ICON_BTN, 'w-auto gap-1.5 px-3 text-[13px]')}>
                <ArrowUpDown className="size-3.5" aria-hidden />
                {sortLabel}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as RosterSort)}>
                  {ROSTER_SORTS.map((s) => (
                    <DropdownMenuRadioItem key={s.id} value={s.id} className="text-[13px]">{s.label}</DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          <DateRangeFilter value={range} onChange={setRange} />
          </div>
        </div>
      ) : null}

      {showReps && (kpiQuery.isError || (kpis && !scored)) ? (
        <InlineError message="Couldn't load scores and progress." onRetry={() => void kpiQuery.refetch()} />
      ) : null}

      <div aria-busy={kpiQuery.isPlaceholderData} className={cn('transition-opacity', kpiQuery.isPlaceholderData && 'opacity-60')}>
        {body}
      </div>

      <Pager label="Member pages" page={page} pageSize={PAGE_SIZE} total={total} onChange={(n) => setPaging({ key: pageKey, page: n })} />

      <AssignHuddleDialog target={roleplay} range={rangeQs} onClose={() => setRoleplay(null)} onDone={showToast} />

      {assignTarget && courses[0] ? (
        <HatchCourseEnrollModal
          courseId={courses[0].id}
          courseTitle={courses[0].title}
          courseOptions={courses}
          initialProfileIds={[assignTarget.id]}
          onClose={() => setAssignTarget(null)}
          onEnrolled={() => {
            showToast(`Assignment updated for ${assignTarget.full_name}.`, 'success')
            setAssignTarget(null)
            void queryClient.invalidateQueries({ queryKey: ['admin-overview-kpis'] })
          }}
        />
      ) : null}

      <TeamMemberCrudDialogs
        roleTarget={roleTarget}
        removeTarget={removeTarget}
        pendingRole={pendingRole}
        saving={saving}
        onPendingRoleChange={setPendingRole}
        onRoleClose={() => setRoleTarget(null)}
        onRemoveClose={() => setRemoveTarget(null)}
        onRoleSave={() => void handleRoleSave()}
        onRemoveConfirm={() => void handleRemove()}
      />
      {toast}
    </section>
  )
}
