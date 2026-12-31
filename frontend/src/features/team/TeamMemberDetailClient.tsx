'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, BookOpen, Check, ChevronRight, Loader2, Mic, UsersRound } from 'lucide-react'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { AssignHuddleDialog, type AssignTarget } from '@/components/overview/AssignHuddleDialog'
import { AMBER_TEXT, FOCUS_RING, InlineError, noHyphens, PRIMARY_BTN, QUIET_BTN, TEXT_LINK, useHuddleToast, VIOLET } from '@/components/overview/huddleUi'
import { DateRangeFilter } from '@/components/overview/OverviewFilters'
import { presetRange, rangePhrase, rangeQuery, type OverviewRange } from '@/components/overview/overviewRange'
import { reasons } from '@/components/overview/RepsNeedingAttention'
import { repHref } from '@/components/workspace/AdminOverviewKpis'
import { nudgeMember, removeMember, updateMemberRole, type TeamMember } from '@/features/settings/api'
import { isoDateOnly } from '@/lib/analytics/analyticsDateRange'
import { authFetch } from '@/lib/api/authFetch'
import { readActiveUnitId } from '@/lib/auth/roles'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { isCall, type MemberProfile, type ProfileSession } from './memberProfile'
import { chipClass, ProfileKpis, ProfileOverview, SessionList, teamHref, TrainingList, type ProfileTab } from './MemberProfileSections'
import { TeamMemberCrudDialogs } from './TeamMemberCrudDialogs'
import { TeamMemberRowActions } from './TeamMemberRowActions'
import { loadTeamMembers, teamMembersQueryKey, teamMembersStaleMs } from './teamMembersQuery'
import { canManageMember, formatRoleLabel, isCourseAssignableMember, isRepRole, memberRoleMatches } from './teamMemberUtils'
import { drillFor, timeAgo } from './teamRoster'
import { MemberAvatar, MUTED, Pill, status, SURFACE } from './TeamRosterViews'

const TABS: ProfileTab[] = ['overview', 'roleplays', 'calls', 'training']
const SHELL = 'mx-auto w-full min-w-0 max-w-none space-y-4 px-4 pb-10 pt-5 sm:px-7'
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Same rolling 30 days as the Members list, so the numbers match. */
function defaultRange(): OverviewRange {
  const now = new Date()
  return { preset: 'custom', start: isoDateOnly(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)), end: isoDateOnly(now) }
}

class ProfileError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
      <div className={SHELL}>{children}</div>
    </div>
  )
}

function Skeleton({ header }: { header?: boolean }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading profile">
      {header ? <div className="sn-sk h-14 w-full max-w-md rounded-xl" /> : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="sn-sk h-28 rounded-xl" />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="sn-sk h-72 rounded-[14px]" />
        <div className="sn-sk h-72 rounded-[14px]" />
      </div>
    </div>
  )
}

export function TeamMemberDetailClient({ userId }: { userId: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { show: showToast, node: toast } = useHuddleToast()
  const { role: actorRole, initialized, user, profile } = useAuthStore()
  const allowed = Boolean(initialized && user?.id && actorRole !== 'salesrep')

  const [tab, setTabState] = useState<ProfileTab>('overview')
  const [range, setRange] = useState(defaultRange)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [roleplay, setRoleplay] = useState<AssignTarget | null>(null)
  const [assignOpen, setAssignOpen] = useState(false)
  const [roleTarget, setRoleTarget] = useState<TeamMember | null>(null)
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null)
  const [pendingRole, setPendingRole] = useState<'rep' | 'admin'>('rep')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (initialized && actorRole === 'salesrep') router.replace('/team')
  }, [actorRole, initialized, router])

  // Keep the tab in the URL so coming back from a session report lands in the same place.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('tab') as ProfileTab
    if (TABS.includes(fromUrl)) setTabState(fromUrl)
  }, [])
  const setTab = (next: ProfileTab, q = '', id: string | null = null) => {
    setTabState(next)
    setQuery(q)
    setOpen(id)
    window.history.replaceState(window.history.state, '', window.location.pathname + (next === 'overview' ? '' : `?tab=${next}`))
  }

  const membersQuery = useQuery({
    queryKey: [...teamMembersQueryKey, user?.id, actorRole],
    queryFn: loadTeamMembers,
    enabled: allowed,
    staleTime: teamMembersStaleMs,
  })
  const rangeQs = rangeQuery(range)
  const profileKey = ['member-profile', user?.id, readActiveUnitId(), userId]
  const profileQuery = useQuery({
    queryKey: [...profileKey, rangeQs],
    queryFn: async () => {
      const res = await authFetch<MemberProfile>(`/api/analytics/v2/members/${encodeURIComponent(userId)}/profile?${rangeQs}`)
      if (res.error || !res.data) throw new ProfileError(res.error || 'Failed to load profile', res.status)
      return res.data
    },
    enabled: allowed && Boolean(userId),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: (n, err) => n < 1 && !(err instanceof ProfileError && [403, 404, 422].includes(err.status)),
  })
  const data = profileQuery.data

  const selfAvatar = user?.user_metadata?.avatar_url as string | undefined
  const listed = membersQuery.data?.find((m) => m.id === userId)
  const member: TeamMember | undefined = listed
    ? listed.is_current_user && !listed.avatar_url && selfAvatar ? { ...listed, avatar_url: selfAvatar } : listed
    : user?.id === userId && data
      ? { id: userId, full_name: data.summary.name, email: (typeof profile?.email === 'string' && profile.email) || user.email || '', role: actorRole === 'salesrep' ? 'rep' : 'admin', status: 'active', is_current_user: true, avatar_url: selfAvatar }
      : undefined
  const canAssign = Boolean(member && isCourseAssignableMember(member))

  const coursesQuery = useQuery({
    queryKey: ['team-assignable-courses', user?.id],
    queryFn: async () =>
      (await fetchHatchCoursesForLibrary()).filter((c) => c.status !== 'archived').map((c) => ({ id: c.id, title: c.title })),
    enabled: allowed && canAssign,
    staleTime: 60_000,
  })
  const courses = coursesQuery.data ?? []

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: profileKey })
    void queryClient.invalidateQueries({ queryKey: ['admin-overview-kpis'] })
  }
  const nudge = useMutation({
    mutationFn: async () => {
      const res = await nudgeMember(userId)
      if (res.error || !res.data) throw new Error(res.error || "Couldn't send the nudge. Try again.")
      return res.data
    },
    onSuccess: (res) => {
      queryClient.setQueriesData<MemberProfile>({ queryKey: profileKey }, (d) => (d ? { ...d, summary: { ...d.summary, nudged_at: res.nudged_at } } : d))
      void queryClient.invalidateQueries({ queryKey: ['admin-overview-kpis'] })
      showToast(res.sent ? `Nudge sent to ${member?.full_name}` : `${member?.full_name} was already nudged today`)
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
    void queryClient.invalidateQueries({ queryKey: teamMembersQueryKey })
    refresh()
  }
  const handleRemove = async () => {
    if (!removeTarget) return
    setSaving(true)
    const { error } = await removeMember(removeTarget.id)
    setSaving(false)
    if (error) return showToast(error, 'error')
    setRemoveTarget(null)
    void queryClient.invalidateQueries({ queryKey: teamMembersQueryKey })
    void queryClient.invalidateQueries({ queryKey: ['admin-overview-kpis'] })
    router.push('/team')
  }

  const crumbs = (
    <nav aria-label="Breadcrumb" className={cn('flex items-center gap-1.5 text-[13px]', MUTED)}>
      <Link href="/team" className={cn('rounded transition-colors hover:text-[color:var(--blue)]', FOCUS_RING)}>Your Team</Link>
      {member ? (
        <>
          <ChevronRight className="size-3.5" aria-hidden />
          <span aria-current="page" className="truncate text-[color:var(--t1)]">{member.full_name}</span>
        </>
      ) : null}
    </nav>
  )

  if (!allowed || membersQuery.isPending || (profileQuery.isPending && !listed)) {
    return <Page>{crumbs}<Skeleton header /></Page>
  }
  const missing = profileQuery.error instanceof ProfileError && [404, 422].includes(profileQuery.error.status)
  if (!member || missing) {
    const failed = !missing && (membersQuery.isError || profileQuery.isError)
    return (
      <Page>
        {crumbs}
        <div className={cn(SURFACE, 'items-center gap-3 px-5 py-12 text-center')}>
          <p className="text-[15px] font-medium text-[color:var(--t1)]">{failed ? "Couldn't load this profile" : 'This person is not on your team'}</p>
          {failed ? (
            <button type="button" className={PRIMARY_BTN} onClick={() => { void membersQuery.refetch(); void profileQuery.refetch() }}>Try again</button>
          ) : (
            <Link href="/team" className={QUIET_BTN}>Back to Your Team</Link>
          )}
        </div>
      </Page>
    )
  }

  const isRep = isRepRole(member.role)
  const summary = data?.summary
  const badge = isRep && summary ? status(summary) : { label: formatRoleLabel(member.role), tone: VIOLET }
  const why = isRep && summary?.needs_attention && data ? reasons(summary, data.practice_goal).map((r) => noHyphens(cap(r))) : []
  const active = timeAgo(summary?.last_active_at)
  const phrase = range.preset === 'custom' && rangeQs === rangeQuery(defaultRange()) ? 'in the last 30 days' : rangePhrase(range)
  const wider = presetRange('sixMonths')
  const widen = range.start > wider.start ? <button type="button" className={TEXT_LINK} onClick={() => setRange(wider)}>Show last 6 months</button> : null
  const roleplays = data?.sessions.filter((s) => !isCall(s)) ?? []
  const calls = data?.sessions.filter(isCall) ?? []
  const tabs: [ProfileTab, string, number | null][] = [
    ['overview', 'Overview', null],
    ['roleplays', 'Roleplays', roleplays.length],
    ['calls', 'Real calls', calls.length],
    ['training', 'Training', (data?.courses.length ?? 0) + (data?.assignments.length ?? 0)],
  ]
  const openAssign = canAssign
    ? () => (courses.length ? setAssignOpen(true) : showToast('Create a Hatch course in the Library before assigning.', 'error'))
    : undefined
  const openRoleplay = () => {
    const skill = data?.focus_skills[0] // weakest first
    const { actionId, score } = drillFor({ member, rep: summary, skill: skill?.score != null ? { ...skill, score: skill.score } : undefined })
    setRoleplay({ actionId, teamId: null, rep: { id: member.id, score }, fallback: true })
  }
  const openSession = (s: ProfileSession) => setTab(isCall(s) ? 'calls' : 'roleplays', '', s.id)
  const canManage = canManageMember(actorRole, member)

  return (
    <Page>
      {crumbs}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <MemberAvatar member={member} tone={badge.tone} className="size-14 shrink-0" />
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-[22px] font-medium leading-tight tracking-[-0.015em] text-[color:var(--t1)]">{member.full_name}</h1>
              {member.is_current_user ? <span className={cn('text-[13px]', MUTED)}>(You)</span> : null}
              {!isRep || summary ? <Pill tone={badge.tone}>{badge.label}</Pill> : null}
            </div>
            <p className={cn('text-[13px]', MUTED)}>
              {[data?.job_title ? cap(data.job_title) : isRep ? formatRoleLabel(member.role) : null, member.email, summary ? (active ? `Last active: ${active}` : 'No activity yet') : null].filter(Boolean).join(' · ')}
            </p>
            {data ? (
              <ul aria-label="Teams" className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {data.teams.length ? data.teams.map((t) => (
                  <li key={t.id}>
                    <Link href={teamHref(t.id)} className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-medium transition-[filter] hover:brightness-95 dark:hover:brightness-125', VIOLET, FOCUS_RING)}>
                      <UsersRound className="size-3.5" aria-hidden />
                      {cap(t.name)}
                      {t.created ? <span className="font-normal opacity-75">· Creator</span> : null}
                    </Link>
                  </li>
                )) : (
                  <li className={cn('inline-flex items-center gap-1.5 text-[12.5px]', MUTED)}><UsersRound className="size-3.5" aria-hidden />Not on a team</li>
                )}
              </ul>
            ) : null}
            {why.length ? <p className={cn('text-[13px]', AMBER_TEXT)}>{why.join(' · ')}</p> : null}
          </div>
        </div>
        {isRep || openAssign || canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            {isRep && summary ? (
              <>
                <button type="button" className={QUIET_BTN} disabled={nudge.isPending || Boolean(summary.nudged_at)} title={summary.nudged_at ? 'You can nudge a rep once a day' : undefined} onClick={() => nudge.mutate()}>
                  {nudge.isPending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : summary.nudged_at ? <Check className="size-3.5" aria-hidden /> : <Bell className="size-3.5" aria-hidden />}
                  {summary.nudged_at ? 'Nudged' : 'Send nudge'}
                </button>
                <button type="button" className={QUIET_BTN} onClick={openRoleplay}><Mic className="size-3.5" aria-hidden />Assign roleplay</button>
              </>
            ) : null}
            {openAssign ? <button type="button" className={PRIMARY_BTN} onClick={openAssign}><BookOpen className="size-3.5" aria-hidden />Assign training</button> : null}
            {canManage ? (
              <TeamMemberRowActions
                name={member.full_name}
                onViewRankings={isRep ? () => router.push(`/team?tab=rankings&rep=${encodeURIComponent(member.id)}`) : undefined}
                onChangeRole={() => {
                  setRoleTarget(member)
                  setPendingRole(memberRoleMatches(member.role, 'admin') ? 'admin' : 'rep')
                }}
                onRemove={() => setRemoveTarget(member)}
              />
            ) : null}
          </div>
        ) : null}
      </header>

      {profileQuery.isError ? <InlineError message="Couldn't load this person's activity." onRetry={() => void profileQuery.refetch()} /> : null}

      {profileQuery.isPending ? <Skeleton /> : null}

      {data ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" aria-label="Profile sections" className={cn(SURFACE, 'w-auto max-w-full flex-row gap-1 overflow-x-auto p-1 [scrollbar-width:none]')}>
              {tabs.map(([id, label, n]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={chipClass(tab === id)}>
                  {label}
                  {n != null ? <span className="font-normal tabular-nums opacity-70">{n}</span> : null}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              {tab === 'training' ? <span className={cn('text-[13px]', MUTED)}>Training shows all progress to date</span> : null}
              <DateRangeFilter value={range} onChange={setRange} />
            </div>
          </div>
          <div role="tabpanel" aria-busy={profileQuery.isPlaceholderData} className={cn('space-y-4 transition-opacity', profileQuery.isPlaceholderData && 'opacity-60')}>
            <ProfileKpis data={data} isRep={isRep} phrase={phrase} />
            {tab === 'overview' ? (
              <ProfileOverview data={data} member={member} phrase={phrase} emptyAction={widen} onTab={setTab} onSession={openSession} onScenario={(t) => setTab('roleplays', t)} />
            ) : tab === 'training' ? (
              <TrainingList data={data} onAssign={openAssign} />
            ) : (
              <SessionList key={tab} sessions={tab === 'calls' ? calls : roleplays} calls={tab === 'calls'} target={data.target} phrase={phrase} back={`${repHref(userId)}?tab=${tab}`} query={query} onQuery={setQuery} open={open} onOpen={setOpen} emptyAction={widen} />
            )}
          </div>
        </>
      ) : null}

      <AssignHuddleDialog target={roleplay} range={rangeQs} onClose={() => setRoleplay(null)} onDone={(msg) => { showToast(msg); refresh() }} />

      {assignOpen && courses[0] ? (
        <HatchCourseEnrollModal
          courseId={courses[0].id}
          courseTitle={courses[0].title}
          courseOptions={courses}
          initialProfileIds={[member.id]}
          onClose={() => setAssignOpen(false)}
          onEnrolled={() => {
            showToast(`Assignment updated for ${member.full_name}.`, 'success')
            setAssignOpen(false)
            refresh()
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
    </Page>
  )
}
