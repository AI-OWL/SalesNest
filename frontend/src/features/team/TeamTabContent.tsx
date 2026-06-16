'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Clock, UserPlus, Users, Shield } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useInvitationsStore } from '@/store/invitationsStore'
import { getTeamMembers, type TeamMember } from '@/features/settings/api'
import { useToast, Toast } from '@/app/settings/settings-sections'
import { RepProfileDrawer } from '@/app/(workspace)/analytics/skills/teamSkillsAnalyticsPanels'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'
import { useRepFlags } from '@/hooks/useRepFlags'
import { useRepSkillDetail } from '@/hooks/useRepSkillDetail'
import { DEFAULT_ANALYTICS_DATE_RANGE } from '@/lib/analytics/analyticsDateRange'
import type { SkillRadarRepSeries } from '@/features/hatch-admin/types/commandCenterTypes'
import {
  buildAssignableFromMembers,
  isRepRole,
  memberToSkillRep,
} from '@/features/team/teamMemberUtils'
import { TeamMemberRowActions } from '@/features/team/TeamMemberRowActions'
import { TeamWorkspaceConnectionStatus } from '@/components/integrations/TeamWorkspaceConnectionStatus'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { USE_MOCK_TEAM_TAB } from '@/features/team/teamTabMock'
import { TeamPageEmptyPanel } from '@/features/team/TeamPageEmptyPanel'
import { TeamPageTabLoading } from '@/features/team/TeamPageTabLoading'
import {
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableHeadRow,
  TeamTablePanel,
  teamTableDataRowClass,
  useTeamTablePagination,
} from '@/features/team/TeamTablePanel'
import {
  formatLastActive,
  repNeedsCoaching,
  useTeamRepMetrics,
} from '@/features/team/useTeamRepMetrics'

const TEAM_LEADERS_PAGE_SIZE = 3
const TEAM_REPS_PAGE_SIZE = 8

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function roleLabel(role: string): string {
  const map: Record<string, string> = {
    salesrep: 'Rep', rep: 'Rep', manager: 'Manager', admin: 'Admin', owner: 'Owner',
  }
  return map[role] ?? role
}

function memberInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase()
}

function formatJoined(iso?: string): string {
  if (!iso) return '—'
  try { return new Date(iso).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) }
  catch { return '—' }
}

function avatarColors(_name: string): { bg: string; text: string } {
  return { bg: 'color-mix(in oklab, var(--blue) 15%, var(--s3))', text: 'var(--blue)' }
}

function scoreBgClass(v: number): string {
  if (v >= 70) return 'bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] text-[color:var(--blue)]'
  if (v >= 40) return 'bg-amber-500/10 text-amber-400'
  return 'bg-[color:var(--s3)] text-[color:var(--t2)]'
}

// ─────────────────────────────────────────────────────────────────────────────
// Role badge
// ─────────────────────────────────────────────────────────────────────────────

function RoleBadge({ role }: { role: string }) {
  const map: Record<string, string> = {
    owner:   'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)] border-[color:color-mix(in_oklab,var(--blue)_25%,transparent)]',
    admin:   'bg-violet-500/10 text-violet-300 border-violet-500/20',
    manager: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  }
  return (
    <span className={cn('inline-flex items-center rounded-md border px-2 py-[2px] text-[10px] font-bold uppercase tracking-wide', map[role] ?? 'bg-[color:var(--s3)] text-[color:var(--t2)] border-[color:var(--line2)]')}>
      {roleLabel(role)}
    </span>
  )
}


// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

type TeamTabContentProps = { onViewRankings?: (userId: string) => void }

export function TeamTabContent({ onViewRankings }: TeamTabContentProps) {
  const { profile, role: actorRole } = useAuthStore()
  const { toast, show: showToast }   = useToast()
  const { flaggedRepIds, flagRep }   = useRepFlags()

  const [members, setMembers]         = useState<TeamMember[]>([])
  const [loading, setLoading]         = useState(true)
  const [profileRep, setProfileRep]   = useState<SkillRadarRepSeries | null>(null)
  const [assignTarget, setAssignTarget] = useState<{ rep: SkillRadarRepSeries; initialCourseId?: string } | null>(null)
  const [libraryCourseOptions, setLibraryCourseOptions] = useState<{ id: string; title: string }[]>([])

  const { invitations, loading: invitesLoading, fetchInvitations } = useInvitationsStore()

  const metricsEnabled = !USE_MOCK_TEAM_TAB
  const { metrics: repMetrics, loading: metricsLoading, enrolledInHatch, refetch: refetchRepMetrics } =
    useTeamRepMetrics(metricsEnabled)

  const loadMembers = useCallback(async () => {
    if (USE_MOCK_TEAM_TAB) {
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error } = await getTeamMembers()
    if (error) showToast(error, 'error')
    setMembers(data?.members ?? [])
    setLoading(false)
  }, [showToast])

  const pageLoading = USE_MOCK_TEAM_TAB ? loading : loading || invitesLoading || metricsLoading

  useEffect(() => {
    void loadMembers()
    if (!USE_MOCK_TEAM_TAB) void fetchInvitations(true)
  }, [loadMembers, fetchInvitations])

  const pendingInvites = useMemo(
    () => invitations.filter((i) => i.status === 'pending'),
    [invitations],
  )

  const profileUserId = profileRep?.user_id ?? null
  const { sessions, deltas, trend, courseRecs } = useRepSkillDetail(profileUserId, DEFAULT_ANALYTICS_DATE_RANGE)
  const assignableReps = useMemo(() => buildAssignableFromMembers(members), [members])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const courses = await fetchHatchCoursesForLibrary()
      if (cancelled) return
      setLibraryCourseOptions(courses.filter((c) => c.status !== 'archived').map((c) => ({ id: c.id, title: c.title })))
    })()
    return () => { cancelled = true }
  }, [])

  const openAssignForMember = useCallback((member: TeamMember, initialCourseId?: string) => {
    if (libraryCourseOptions.length === 0) {
      showToast('Publish a Hatch course in the Library before assigning.', 'error')
      return
    }
    setAssignTarget({ rep: memberToSkillRep(member), initialCourseId })
  }, [libraryCourseOptions, showToast])

  const handleFlagMember = useCallback(async (member: TeamMember) => {
    if (flaggedRepIds.has(member.id)) { showToast('Already flagged for coaching follow-up.', 'success'); return }
    const result = await flagRep(member.id)
    showToast(result.ok ? `${member.full_name} flagged for coaching.` : (result.error ?? 'Could not flag rep.'), result.ok ? 'success' : 'error')
  }, [flagRep, flaggedRepIds, showToast])

  // ── Derived lists ─────────────────────────────────────────────────────────

  const reps = useMemo(() => members.filter((m) => isRepRole(m.role)), [members])
  const leaders = useMemo(() => members.filter((m) => !isRepRole(m.role)), [members])
  const needsAttentionCount = useMemo(
    () => reps.filter((m) => repNeedsCoaching(m.id, repMetrics, flaggedRepIds)).length,
    [reps, repMetrics, flaggedRepIds],
  )
  const hasTeam = members.filter((m) => !m.is_current_user).length > 0

  const leadersPagination = useTeamTablePagination(leaders, TEAM_LEADERS_PAGE_SIZE)
  const repsPagination = useTeamTablePagination(reps, TEAM_REPS_PAGE_SIZE)

  // ── Early returns ─────────────────────────────────────────────────────────

  if (pageLoading) {
    return (
      <TeamPageTabLoading
        label="Loading team roster"
        srDetail="fetching members, invites, and coaching metrics"
      />
    )
  }

  if (!hasTeam) {
    return (
      <div className="mx-auto w-full max-w-[1400px] px-7 pb-10 pt-4">
        <TeamPageEmptyPanel
          icon={Users}
          title="No teammates yet"
          description="Invite reps and managers to join your workspace. When they accept, you'll see their practice activity, leaderboard standings, and coaching insights here."
          action={
            <Link
              href="/team/invite"
              className="inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white hover:brightness-110 active:scale-[0.98]"
            >
              <UserPlus className="size-4" /> Invite team
            </Link>
          }
        />
        {pendingInvites.length > 0 && (
          <p className="mt-4 text-center text-[12px] text-[color:var(--t3)]">
            {pendingInvites.length} pending invite{pendingInvites.length !== 1 ? 's' : ''} already out —{' '}
            <Link href="/team/invite" className="font-medium text-[color:var(--blue)] hover:underline">
              Team invites
            </Link>
            .
          </p>
        )}
      </div>
    )
  }

  // ── Main render ───────────────────────────────────────────────────────────

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-6 px-7 pb-10 pt-2 [font-family:var(--font-inter),system-ui,sans-serif]">

      {/* Mock banner */}
      {USE_MOCK_TEAM_TAB && (
        <div className="flex items-center gap-3 rounded-lg border border-[color:color-mix(in_oklab,var(--blue)_25%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_6%,transparent)] px-4 py-2.5 text-[12px] text-[color:var(--t2)]">
          <span className="size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" />
          <span>
            <span className="font-semibold text-[color:var(--blue)]">Preview data</span>
            {' — '}Set <code className="rounded bg-[color:var(--s3)] px-1 py-0.5 text-[11px] text-[color:var(--t1)]">USE_MOCK_TEAM_TAB = false</code> for live data.
          </span>
        </div>
      )}

      {/* KPIs */}
      <section aria-label="Team overview metrics" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <WorkspaceKpiStatisticCard title="Total members" valueDisplay={String(members.length)} deltaDisplay="—" tone="neutral"
          comparisonLead="on the roster" priorDisplay="Including you" headerIcon={Users}
          headerIconShellClassName="bg-sky-500/10 text-sky-400 ring-sky-500/25" />
        <WorkspaceKpiStatisticCard title="Sales reps" valueDisplay={String(reps.length)} deltaDisplay="—" tone="neutral"
          comparisonLead="practice seats" priorDisplay="Rep role" headerIcon={UserPlus}
          headerIconShellClassName="bg-violet-500/10 text-violet-300 ring-violet-500/25" />
        <WorkspaceKpiStatisticCard title="Pending invites" valueDisplay={String(pendingInvites.length)} deltaDisplay="—" tone="neutral"
          comparisonLead="awaiting accept" priorDisplay="Email invites" headerIcon={Clock}
          headerIconShellClassName="bg-orange-500/10 text-orange-300 ring-orange-400/30" />
        <WorkspaceKpiStatisticCard title="Managers & admins"
          valueDisplay={String(leaders.length)} deltaDisplay="—" tone="neutral"
          comparisonLead="leadership seats" priorDisplay="Can manage team" headerIcon={Shield}
          headerIconShellClassName="bg-sky-500/10 text-sky-400 ring-sky-500/25" />
      </section>

      {enrolledInHatch > 0 ? (
        <p className="text-[12px] text-[color:var(--t3)]">
          {enrolledInHatch} rep{enrolledInHatch !== 1 ? 's' : ''} enrolled in Hatch training programs.
        </p>
      ) : null}

      {/* Attention banner — only show when there are reps needing coaching */}
      {needsAttentionCount > 0 && (
        <div className="flex items-start gap-3 rounded-[12px] border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3.5 text-[13px]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" />
          <span className="leading-relaxed text-[color:var(--t2)]">
            <span className="font-semibold text-amber-400">{needsAttentionCount} rep{needsAttentionCount !== 1 ? 's' : ''} need{needsAttentionCount === 1 ? 's' : ''} attention</span>
            {' — '}low skill scores or inactive for 14+ days. Open their profile to assign a course or schedule coaching.
          </span>
        </div>
      )}

      {/* Pending invites */}
      {pendingInvites.length > 0 && (
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
          <div className="flex items-center justify-between border-b border-[color:var(--line2)] px-5 py-4">
            <div>
              <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">Pending invitations</h3>
              <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">Waiting to accept</p>
            </div>
            {pendingInvites.length > 5 && (
              <Link href="/settings?tab=team" className="text-[12px] font-semibold text-[color:var(--blue)] hover:underline">View all →</Link>
            )}
          </div>
          <ul className="divide-y divide-[color:var(--line2)]">
            {pendingInvites.slice(0, 5).map((inv) => (
              <li key={inv.id} className="flex items-center gap-3 px-5 py-3">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)]">
                  <Clock className="size-3 text-[color:var(--t3)]" />
                </div>
                <span className="flex-1 truncate text-[12px] text-[color:var(--t2)]">{inv.email}</span>
                <span className="shrink-0 rounded-md border border-[color:var(--line2)] px-2 py-[2px] text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]">
                  {roleLabel(inv.role || 'rep')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Managers & admins — compact fixed-height table */}
      {leaders.length > 0 ? (
        <TeamTablePanel
          title="Managers & admins"
          description="Workspace owners, admins, and managers who can manage the team."
          icon={Shield}
          count={leaders.length}
          pageSize={TEAM_LEADERS_PAGE_SIZE}
          currentPage={leadersPagination.page}
          totalPages={leadersPagination.totalPages}
          totalItems={leaders.length}
          onPageChange={leadersPagination.setPage}
          minWidth="720px"
          compact
          thead={
            <TeamTableHeadRow>
              <TeamTableHeadCell className="w-[38%] text-left">Member</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[14%] text-left">Role</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[18%] text-left">Joined</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[30%] text-right">Actions</TeamTableHeadCell>
            </TeamTableHeadRow>
          }
        >
          {leadersPagination.slice.map((member) => {
            const colors = avatarColors(member.full_name)
            return (
              <tr
                key={member.id}
                className={teamTableDataRowClass({ emphasis: member.is_current_user })}
              >
                <TeamTableCell compact>
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ring-1 ring-[color:var(--line2)]"
                      style={{ background: colors.bg, color: colors.text }}
                    >
                      {memberInitials(member.full_name)}
                    </div>
                    <div className="min-w-0">
                      <div
                        className={cn(
                          'truncate text-[13px] font-semibold leading-tight',
                          member.is_current_user ? 'text-[color:var(--blue)]' : 'text-[color:var(--t1)]',
                        )}
                      >
                        {member.full_name}
                        {member.is_current_user ? (
                          <span className="ml-1.5 text-[9px] font-bold uppercase opacity-60">You</span>
                        ) : null}
                      </div>
                      <div className="truncate text-[11px] text-[color:var(--t3)]">{member.email}</div>
                    </div>
                  </div>
                </TeamTableCell>
                <TeamTableCell compact>
                  <RoleBadge role={member.role} />
                </TeamTableCell>
                <TeamTableCell compact className="text-[11px] text-[color:var(--t3)]">
                  {formatJoined(member.joined_at)}
                </TeamTableCell>
                <TeamTableCell compact className="text-right">
                  <TeamMemberRowActions member={member} actorRole={actorRole} />
                </TeamTableCell>
              </tr>
            )
          })}
        </TeamTablePanel>
      ) : null}

      {/* Sales reps — taller fixed-height table */}
      {reps.length > 0 ? (
        <TeamTablePanel
          title="Sales reps"
          description="Practice activity, skill scores, and coaching actions for each rep."
          icon={Users}
          count={reps.length}
          pageSize={TEAM_REPS_PAGE_SIZE}
          currentPage={repsPagination.page}
          totalPages={repsPagination.totalPages}
          totalItems={reps.length}
          onPageChange={repsPagination.setPage}
          minWidth="800px"
          thead={
            <TeamTableHeadRow>
              <TeamTableHeadCell className="w-[32%] text-left">Rep</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[12%] text-left">Skill</TeamTableHeadCell>
              <TeamTableHeadCell className="hidden w-[16%] text-left md:table-cell">Sessions</TeamTableHeadCell>
              <TeamTableHeadCell className="hidden w-[16%] text-left lg:table-cell">Last active</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[24%] text-right">Actions</TeamTableHeadCell>
            </TeamTableHeadRow>
          }
        >
          {repsPagination.slice.map((member) => {
            const colors = avatarColors(member.full_name)
            const rowMetrics = repMetrics[member.id]
            const needsCoach = repNeedsCoaching(member.id, repMetrics, flaggedRepIds)
            const skillScore = rowMetrics?.skillScore ?? null
            const sessionCount = rowMetrics?.sessionCount ?? null
            const lastActiveLabel = formatLastActive(rowMetrics?.lastActiveAt)

            return (
              <tr
                key={member.id}
                className={teamTableDataRowClass({ attention: needsCoach })}
              >
                <TeamTableCell>
                  <div className="flex items-center gap-2.5">
                    {needsCoach ? (
                      <span className="size-1.5 shrink-0 rounded-full bg-amber-400" title="Needs attention" />
                    ) : (
                      <span className="size-1.5 shrink-0" aria-hidden />
                    )}
                    <div
                      className="flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-1 ring-[color:var(--line2)]"
                      style={{ background: colors.bg, color: colors.text }}
                    >
                      {memberInitials(member.full_name)}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                        {member.full_name}
                      </div>
                      <div className="truncate text-[11px] text-[color:var(--t3)]">{member.email}</div>
                    </div>
                  </div>
                </TeamTableCell>
                <TeamTableCell>
                  {skillScore !== null ? (
                    <span
                      className={cn(
                        'inline-flex h-7 min-w-[2.25rem] items-center justify-center rounded-lg px-2 text-[12px] font-bold tabular-nums',
                        scoreBgClass(skillScore),
                      )}
                    >
                      {skillScore}
                    </span>
                  ) : (
                    <span className="text-[11px] text-[color:var(--t3)]">—</span>
                  )}
                </TeamTableCell>
                <TeamTableCell className="hidden md:table-cell">
                  {sessionCount != null && sessionCount > 0 ? (
                    <span className="text-[12px] tabular-nums text-[color:var(--t2)]">
                      {sessionCount}
                    </span>
                  ) : (
                    <span className="text-[11px] text-[color:var(--t3)]">—</span>
                  )}
                </TeamTableCell>
                <TeamTableCell className="hidden lg:table-cell">
                  <span className="text-[12px] text-[color:var(--t2)]">{lastActiveLabel}</span>
                </TeamTableCell>
                <TeamTableCell className="text-right">
                  <TeamMemberRowActions
                    member={member}
                    actorRole={actorRole}
                    isFlagged={flaggedRepIds.has(member.id)}
                    needsCoaching={needsCoach}
                    onViewProfile={() => setProfileRep(memberToSkillRep(member))}
                    onViewRankings={onViewRankings ? () => onViewRankings(member.id) : undefined}
                    onAssignTraining={() => openAssignForMember(member)}
                  />
                </TeamTableCell>
              </tr>
            )
          })}
        </TeamTablePanel>
      ) : null}

      <TeamWorkspaceConnectionStatus embedded />

      {/* Modals & drawers */}
      <RepProfileDrawer
        rep={profileRep}
        sessions={sessions}
        deltas={deltas}
        trend={trend}
        courseRecs={courseRecs}
        onClose={() => setProfileRep(null)}
        onAssignCourse={(rep, courseId) => {
          const member = members.find((m) => m.id === rep.user_id)
          if (member) openAssignForMember(member, courseId)
          else if (libraryCourseOptions.length === 0) {
            showToast('Publish a Hatch course in the Library before assigning.', 'error')
          } else {
            setAssignTarget({ rep, initialCourseId: courseId })
          }
        }}
        onFlagRep={(rep) => {
          const member = members.find((m) => m.id === rep.user_id)
          if (member) void handleFlagMember(member)
        }}
        isFlagged={Boolean(profileUserId && flaggedRepIds.has(profileUserId))}
      />

      {assignTarget && libraryCourseOptions.length > 0 && (
        <HatchCourseEnrollModal
          courseId={assignTarget.initialCourseId ?? libraryCourseOptions[0]!.id}
          courseTitle={
            libraryCourseOptions.find((c) => c.id === (assignTarget.initialCourseId ?? libraryCourseOptions[0]!.id))
              ?.title ?? 'Training program'
          }
          courseOptions={libraryCourseOptions}
          initialCourseId={assignTarget.initialCourseId}
          initialProfileIds={assignTarget.rep.user_id ? [assignTarget.rep.user_id] : []}
          assignableReps={assignableReps}
          onClose={() => setAssignTarget(null)}
          onEnrolled={() => {
            showToast(`Assignment updated for ${assignTarget.rep.name}.`, 'success')
            setAssignTarget(null)
            void refetchRepMetrics()
          }}
        />
      )}

      <Toast toast={toast} />
    </div>
  )
}