'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Clock, Loader2, Trash2, UserPlus, Users, Shield } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useInvitationsStore } from '@/store/invitationsStore'
import { getTeamMembers, removeMember, updateMemberRole, type TeamMember } from '@/features/settings/api'
import { useToast, Toast } from '@/app/(shell)/settings/settings-sections'
import { RepProfileDrawer } from '@/app/(shell)/(workspace)/analytics/skills/teamSkillsAnalyticsPanels'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'
import { useRepFlags } from '@/hooks/useRepFlags'
import { useRepSkillDetail } from '@/hooks/useRepSkillDetail'
import { DEFAULT_ANALYTICS_DATE_RANGE } from '@/lib/analytics/analyticsDateRange'
import type { SkillRadarRepSeries } from '@/features/hatch-admin/types/commandCenterTypes'
import {
  canManageMember,
  isRepRole,
  memberRoleMatches,
  memberToSkillRep,
} from '@/features/team/teamMemberUtils'
import { TeamMemberRowActions } from '@/features/team/TeamMemberRowActions'
import { TeamMemberCrudDialogs } from '@/features/team/TeamMemberCrudDialogs'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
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
  if (v >= 70) return 'border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] text-[color:var(--blue)]'
  if (v >= 40) return 'border-amber-600/30 bg-amber-500/15 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300'
  return 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]'
}

function RepAttentionBadge() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-md border border-amber-600/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
      Needs attention
    </span>
  )
}

function RepSkillScore({ score }: { score: number | null }) {
  if (score === null) {
    return <span className="text-[12px] text-[color:var(--t3)]">—</span>
  }
  return (
    <span
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-full border text-[13px] font-bold tabular-nums',
        scoreBgClass(score),
      )}
    >
      {score}
    </span>
  )
}

function RepActivityCell({
  sessionCount,
  lastActiveLabel,
}: {
  sessionCount: number | null
  lastActiveLabel: string
}) {
  const hasSessions = sessionCount != null && sessionCount > 0
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[12px] font-medium tabular-nums text-[color:var(--t1)]">
        {hasSessions ? `${sessionCount} session${sessionCount !== 1 ? 's' : ''}` : 'No sessions'}
      </span>
      <span className="text-[11px] text-[color:var(--t3)]">{lastActiveLabel}</span>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Role badge
// ─────────────────────────────────────────────────────────────────────────────

function RoleBadge({ role }: { role: string }) {
  const map: Record<string, string> = {
    owner:   'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)] border-[color:color-mix(in_oklab,var(--blue)_25%,transparent)]',
    admin:   'bg-violet-500/10 text-violet-300 border-violet-500/20',
    manager: 'bg-amber-500/15 text-amber-700 border-amber-600/25 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20',
  }
  return (
    <span className={cn('inline-flex items-center rounded-md border px-2 py-[2px] text-[10px] font-bold uppercase tracking-wide', map[role] ?? 'bg-[color:var(--s3)] text-[color:var(--t2)] border-[color:var(--line2)]')}>
      {roleLabel(role)}
    </span>
  )
}

type PendingInviteRow = { id: string; email: string; role?: string | null }

function PendingInvitationsPanel({
  invites,
  isAdmin,
  revokingInviteId,
  onRevoke,
  maxRows = 5,
}: {
  invites: PendingInviteRow[]
  isAdmin: boolean
  revokingInviteId: string | null
  onRevoke: (inviteId: string, email: string) => void
  maxRows?: number
}) {
  if (invites.length === 0) return null

  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
      <div className="flex items-center justify-between border-b border-[color:var(--line2)] px-5 py-4">
        <div>
          <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">Pending invitations</h3>
          <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">Waiting to accept — reps appear here after they join</p>
        </div>
        {invites.length > maxRows && (
          <Link href="/team/invite" className="text-[12px] font-semibold text-[color:var(--blue)] hover:underline">
            View all →
          </Link>
        )}
      </div>
      <ul className="divide-y divide-[color:var(--line2)]">
        {invites.slice(0, maxRows).map((inv) => (
          <li key={inv.id} className="flex items-center gap-3 px-5 py-3">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)]">
              <Clock className="size-3 text-[color:var(--t3)]" />
            </div>
            <span className="flex-1 truncate text-[12px] text-[color:var(--t2)]">{inv.email}</span>
            <span className="shrink-0 rounded-md border border-[color:var(--line2)] px-2 py-[2px] text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]">
              {roleLabel(inv.role || 'rep')}
            </span>
            {isAdmin ? (
              <button
                type="button"
                disabled={revokingInviteId === inv.id}
                onClick={() => onRevoke(inv.id, inv.email)}
                className="inline-flex items-center gap-1 rounded-md border border-[color:var(--line2)] px-2 py-1 text-[10px] font-semibold text-[#ff6b6b] transition-colors hover:bg-[color:var(--s3)] disabled:opacity-50"
              >
                {revokingInviteId === inv.id ? (
                  <Loader2 className="size-3 animate-spin" aria-hidden />
                ) : (
                  <Trash2 className="size-3" aria-hidden />
                )}
                Revoke
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}


// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

type TeamTabContentProps = { onViewRankings?: (userId: string) => void }

export function TeamTabContent({ onViewRankings }: TeamTabContentProps) {
  const { role: actorRole } = useAuthStore()
  const { toast, show: showToast }   = useToast()
  const { flaggedRepIds, flagRep }   = useRepFlags()

  const [members, setMembers]         = useState<TeamMember[]>([])
  const [loading, setLoading]         = useState(true)
  const [rosterReady, setRosterReady] = useState(false)
  const [profileRep, setProfileRep]   = useState<SkillRadarRepSeries | null>(null)
  const [assignTarget, setAssignTarget] = useState<{ rep: SkillRadarRepSeries; initialCourseId?: string } | null>(null)
  const [libraryCourseOptions, setLibraryCourseOptions] = useState<{ id: string; title: string }[]>([])
  const [roleTarget, setRoleTarget] = useState<TeamMember | null>(null)
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null)
  const [pendingRole, setPendingRole] = useState<'rep' | 'admin'>('rep')
  const [saving, setSaving] = useState(false)
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null)

  const { invitations, fetchInvitations, revokeInvitation } = useInvitationsStore()

  const metricsEnabled = !USE_MOCK_TEAM_TAB
  const { metrics: repMetrics, enrolledInHatch, refetch: refetchRepMetrics } =
    useTeamRepMetrics(metricsEnabled)

  const loadMembers = useCallback(async () => {
    if (USE_MOCK_TEAM_TAB) {
      setLoading(false)
      setRosterReady(true)
      return
    }
    // Soft refresh when roster is already painted — avoid skeleton flash.
    if (!rosterReady) {
      setLoading(true)
    }
    const { data, error } = await getTeamMembers()
    if (error) showToast(error, 'error')
    setMembers(data?.members ?? [])
    setRosterReady(true)
    setLoading(false)
  }, [showToast, rosterReady])

  // Members roster only — metrics/invites refresh in the background without remounting.
  const pageLoading = !rosterReady && loading

  useEffect(() => {
    void loadMembers()
    if (!USE_MOCK_TEAM_TAB) void fetchInvitations(false)
    // Mount-only: do not re-run when loadMembers identity changes after rosterReady flips.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional mount bootstrap
  }, [fetchInvitations])

  const pendingInvites = useMemo(
    () => invitations.filter((i) => i.status === 'pending'),
    [invitations],
  )

  const profileUserId = profileRep?.user_id ?? null
  const { sessions, deltas, trend, courseRecs } = useRepSkillDetail(profileUserId, DEFAULT_ANALYTICS_DATE_RANGE)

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
      showToast('Create a Hatch course in the Library before assigning.', 'error')
      return
    }
    setAssignTarget({ rep: memberToSkillRep(member), initialCourseId })
  }, [libraryCourseOptions, showToast])

  const handleFlagMember = useCallback(async (member: TeamMember) => {
    if (flaggedRepIds.has(member.id)) { showToast('Already flagged for coaching follow-up.', 'success'); return }
    const result = await flagRep(member.id)
    showToast(result.ok ? `${member.full_name} flagged for coaching.` : (result.error ?? 'Could not flag rep.'), result.ok ? 'success' : 'error')
  }, [flagRep, flaggedRepIds, showToast])

  const isAdmin = actorRole === 'admin'

  const openRoleDialog = useCallback((member: TeamMember) => {
    setRoleTarget(member)
    setPendingRole(memberRoleMatches(member.role, 'admin') ? 'admin' : 'rep')
  }, [])

  const handleRoleSave = useCallback(async () => {
    if (!roleTarget) return
    setSaving(true)
    const apiRole = pendingRole === 'admin' ? 'admin' : 'salesrep'
    const { error } = await updateMemberRole(roleTarget.id, apiRole)
    setSaving(false)
    if (error) {
      showToast(error, 'error')
      return
    }
    showToast(`Updated role for ${roleTarget.full_name}`, 'success')
    setRoleTarget(null)
    void loadMembers()
  }, [roleTarget, pendingRole, showToast, loadMembers])

  const handleRemove = useCallback(async () => {
    if (!removeTarget) return
    setSaving(true)
    const { error } = await removeMember(removeTarget.id)
    setSaving(false)
    if (error) {
      showToast(error, 'error')
      return
    }
    showToast(`${removeTarget.full_name} removed from team`, 'success')
    setRemoveTarget(null)
    void loadMembers()
  }, [removeTarget, showToast, loadMembers])

  const handleRevokeInvite = useCallback(
    async (inviteId: string, email: string) => {
      setRevokingInviteId(inviteId)
      const ok = await revokeInvitation(inviteId)
      setRevokingInviteId(null)
      if (!ok) {
        showToast('Could not revoke invitation', 'error')
        return
      }
      showToast(`Revoked invite for ${email}`, 'success')
    },
    [revokeInvitation, showToast],
  )

  const memberCrudProps = useCallback(
    (member: TeamMember) =>
      canManageMember(actorRole, member)
        ? {
            onChangeRole: () => openRoleDialog(member),
            onRemove: () => setRemoveTarget(member),
          }
        : {},
    [actorRole, openRoleDialog],
  )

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
    const pendingOnly = pendingInvites.length > 0

    return (
      <div className="mx-auto w-full max-w-[1400px] space-y-5 px-7 pb-10 pt-4">
        <TeamPageEmptyPanel
          icon={pendingOnly ? Clock : Users}
          title={pendingOnly ? 'Waiting for teammates to join' : 'No teammates yet'}
          description={
            pendingOnly
              ? `You have ${pendingInvites.length} pending invite${pendingInvites.length !== 1 ? 's' : ''}. Reps will show up here once they accept their invite.`
              : "Invite reps and managers to join your workspace. When they accept, you'll see their practice activity, leaderboard standings, and coaching insights here."
          }
          action={
            <Link
              href="/team/invite"
              className="inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white hover:brightness-110 active:scale-[0.98]"
            >
              <UserPlus className="size-4" /> {pendingOnly ? 'Manage invites' : 'Invite team'}
            </Link>
          }
        />
        {pendingOnly ? (
          <PendingInvitationsPanel
            invites={pendingInvites}
            isAdmin={isAdmin}
            revokingInviteId={revokingInviteId}
            onRevoke={(inviteId, email) => void handleRevokeInvite(inviteId, email)}
            maxRows={20}
          />
        ) : null}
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
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky} />
        <WorkspaceKpiStatisticCard title="Sales reps" valueDisplay={String(reps.length)} deltaDisplay="—" tone="neutral"
          comparisonLead="practice seats" priorDisplay="Rep role" headerIcon={UserPlus}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet} />
        <WorkspaceKpiStatisticCard title="Pending invites" valueDisplay={String(pendingInvites.length)} deltaDisplay="—" tone="neutral"
          comparisonLead="awaiting accept" priorDisplay="Email invites" headerIcon={Clock}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.orange} />
        <WorkspaceKpiStatisticCard title="Managers & admins"
          valueDisplay={String(leaders.length)} deltaDisplay="—" tone="neutral"
          comparisonLead="leadership seats" priorDisplay="Can manage team" headerIcon={Shield}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky} />
      </section>

      {enrolledInHatch > 0 ? (
        <p className="text-[12px] text-[color:var(--t3)]">
          {enrolledInHatch} rep{enrolledInHatch !== 1 ? 's' : ''} enrolled in Hatch training programs.
        </p>
      ) : null}

      {/* Attention banner — only show when there are reps needing coaching */}
      {needsAttentionCount > 0 && (
        <div className="flex items-start gap-3 rounded-[12px] border border-amber-600/25 bg-amber-500/[0.08] px-4 py-3.5 text-[13px] dark:border-amber-500/25 dark:bg-amber-500/[0.06]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="leading-relaxed text-[color:var(--t2)]">
            <span className="font-semibold text-amber-700 dark:text-amber-400">{needsAttentionCount} rep{needsAttentionCount !== 1 ? 's' : ''} need{needsAttentionCount === 1 ? 's' : ''} attention</span>
            {' — '}low skill scores or inactive for 14+ days. Open their profile to assign a course or schedule coaching.
          </span>
        </div>
      )}

      {/* Pending invites */}
      <PendingInvitationsPanel
        invites={pendingInvites}
        isAdmin={isAdmin}
        revokingInviteId={revokingInviteId}
        onRevoke={(inviteId, email) => void handleRevokeInvite(inviteId, email)}
      />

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
                  <TeamMemberRowActions
                    member={member}
                    actorRole={actorRole}
                    {...memberCrudProps(member)}
                  />
                </TeamTableCell>
              </tr>
            )
          })}
        </TeamTablePanel>
      ) : null}

      {/* Sales reps */}
      {reps.length > 0 ? (
        <TeamTablePanel
          title="Sales reps"
          description="Skill scores, practice activity, and coaching tools for each rep on your team."
          icon={Users}
          count={reps.length}
          pageSize={TEAM_REPS_PAGE_SIZE}
          currentPage={repsPagination.page}
          totalPages={repsPagination.totalPages}
          totalItems={reps.length}
          onPageChange={repsPagination.setPage}
          minWidth="720px"
          thead={
            <TeamTableHeadRow>
              <TeamTableHeadCell className="w-[38%] text-left">Rep</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[12%] text-left">Skill</TeamTableHeadCell>
              <TeamTableHeadCell className="hidden w-[22%] text-left md:table-cell">Activity</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[28%] text-right">
                <span className="sr-only">Actions</span>
              </TeamTableHeadCell>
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
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-1',
                        needsCoach
                          ? 'ring-amber-500/30'
                          : 'ring-[color:var(--line2)]',
                      )}
                      style={{ background: colors.bg, color: colors.text }}
                    >
                      {memberInitials(member.full_name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                          {member.full_name}
                        </span>
                        {needsCoach ? <RepAttentionBadge /> : null}
                      </div>
                      <p className="truncate text-[11px] text-[color:var(--t3)]">{member.email}</p>
                      <p className="mt-0.5 text-[11px] text-[color:var(--t3)] md:hidden">
                        {sessionCount != null && sessionCount > 0
                          ? `${sessionCount} session${sessionCount !== 1 ? 's' : ''} · `
                          : 'No sessions · '}
                        {lastActiveLabel}
                      </p>
                    </div>
                  </div>
                </TeamTableCell>
                <TeamTableCell>
                  <RepSkillScore score={skillScore} />
                </TeamTableCell>
                <TeamTableCell className="hidden md:table-cell">
                  <RepActivityCell sessionCount={sessionCount} lastActiveLabel={lastActiveLabel} />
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
                    {...memberCrudProps(member)}
                  />
                </TeamTableCell>
              </tr>
            )
          })}
        </TeamTablePanel>
      ) : null}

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
            showToast('Create a Hatch course in the Library before assigning.', 'error')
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
          onClose={() => setAssignTarget(null)}
          onEnrolled={() => {
            showToast(`Assignment updated for ${assignTarget.rep.name}.`, 'success')
            setAssignTarget(null)
            void refetchRepMetrics()
          }}
        />
      )}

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

      <Toast toast={toast} />
    </div>
  )
}