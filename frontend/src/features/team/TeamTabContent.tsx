'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Clock, UserPlus, Users, Shield } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useInvitationsStore } from '@/store/invitationsStore'
import { getTeamMembers, type TeamMember } from '@/features/settings/api'
import { TeamInviteModal } from '@/features/invitations/components/TeamInviteModal'
import { useToast, Toast } from '@/app/settings/settings-sections'
import { RepProfileDrawer } from '@/app/analytics/skills/teamSkillsAnalyticsPanels'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'
import { useRepFlags } from '@/hooks/useRepFlags'
import { useRepSkillDetail } from '@/hooks/useRepSkillDetail'
import type { SkillRadarRepSeries } from '@/features/hatch-admin/types/commandCenterTypes'
import {
  buildAssignableFromMembers,
  isRepRole,
  memberToSkillRep,
} from '@/features/team/teamMemberUtils'
import { TeamMemberRowActions } from '@/features/team/TeamMemberRowActions'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { USE_MOCK_TEAM_TAB } from '@/features/team/teamTabMock'
import { TeamPageEmptyPanel } from '@/features/team/TeamPageEmptyPanel'
import { DataTablePagination } from '@/components/ui/data-table-pagination'
import {
  formatLastActive,
  repNeedsCoaching,
  useTeamRepMetrics,
} from '@/features/team/useTeamRepMetrics'

const TEAM_REPS_PAGE_SIZE = 10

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
// Loading skeleton
// ─────────────────────────────────────────────────────────────────────────────

function TeamTabLoadingSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5 px-7 pb-10 pt-4" aria-busy aria-label="Loading team">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <div className="h-3 w-20 rounded sn-skeleton" />
          <div className="h-6 w-32 rounded sn-skeleton" />
          <div className="h-4 w-64 rounded sn-skeleton" />
        </div>
        <div className="h-9 w-28 rounded-[10px] sn-skeleton" />
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[1,2,3,4].map((i) => <div key={i} className="h-[110px] rounded-xl sn-skeleton" />)}
      </div>
      <div className="overflow-hidden rounded-xl border border-white/[0.05] bg-[color:var(--s2)]">
        <div className="space-y-2 p-5">
          {[1,2,3,4,5].map((i) => <div key={i} className="h-14 rounded-lg sn-skeleton" />)}
        </div>
      </div>
    </div>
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
  const [inviteOpen, setInviteOpen]   = useState(false)
  const [profileRep, setProfileRep]   = useState<SkillRadarRepSeries | null>(null)
  const [assignTarget, setAssignTarget] = useState<{ rep: SkillRadarRepSeries; courseId: string; courseTitle: string } | null>(null)
  const [libraryCourseOptions, setLibraryCourseOptions] = useState<{ id: string; title: string }[]>([])
  const [repsPage, setRepsPage] = useState(1)

  const { invitations, sending, loading: invitesLoading, fetchInvitations, sendInvitations, createInviteLink } = useInvitationsStore()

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

  const onInviteSuccess = useCallback(() => {
    void loadMembers()
    void fetchInvitations(true)
    void refetchRepMetrics()
  }, [loadMembers, fetchInvitations, refetchRepMetrics])

  const profileUserId = profileRep?.user_id ?? null
  const { sessions, deltas, trend, courseRecs } = useRepSkillDetail(profileUserId, 30)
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

  const resolveCourseForAssign = useCallback(() => {
    return libraryCourseOptions.find((c) => c.id)?.id ?? null
  }, [libraryCourseOptions])

  const openAssignForMember = useCallback((member: TeamMember) => {
    const courseId = resolveCourseForAssign()
    if (!courseId) { showToast('Publish a Hatch course in the Library before assigning.', 'error'); return }
    const lib = libraryCourseOptions.find((c) => c.id === courseId)
    setAssignTarget({ rep: memberToSkillRep(member), courseId, courseTitle: lib?.title ?? 'Training program' })
  }, [libraryCourseOptions, resolveCourseForAssign, showToast])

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

  const repsTotalPages = Math.max(1, Math.ceil(reps.length / TEAM_REPS_PAGE_SIZE))
  const paginatedReps = useMemo(() => {
    const start = (repsPage - 1) * TEAM_REPS_PAGE_SIZE
    return reps.slice(start, start + TEAM_REPS_PAGE_SIZE)
  }, [reps, repsPage])

  useEffect(() => {
    setRepsPage(1)
  }, [reps.length])

  useEffect(() => {
    if (repsPage > repsTotalPages) setRepsPage(repsTotalPages)
  }, [repsPage, repsTotalPages])

  // ── Early returns ─────────────────────────────────────────────────────────

  if (pageLoading) return <TeamTabLoadingSkeleton />

  if (!hasTeam) {
    return (
      <div className="mx-auto w-full max-w-[1400px] px-7 pb-10 pt-4">
        <TeamPageEmptyPanel
          icon={Users}
          title="No teammates yet"
          description="Invite reps and managers to join your workspace. When they accept, you'll see their practice activity, leaderboard standings, and coaching insights here."
          action={
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white hover:brightness-110 active:scale-[0.98]"
            >
              <UserPlus className="size-4" /> Invite team
            </button>
          }
        />
        {pendingInvites.length > 0 && (
          <p className="mt-4 text-center text-[12px] text-[color:var(--t3)]">
            {pendingInvites.length} pending invite{pendingInvites.length !== 1 ? 's' : ''} already out —{' '}
            <Link href="/settings?tab=team" className="font-medium text-[color:var(--blue)] hover:underline">
              Settings → Team
            </Link>
            .
          </p>
        )}
        <TeamInviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} sending={sending}
          onSendInvites={sendInvitations} onCreateInviteLink={createInviteLink} onSendSuccess={onInviteSuccess} />
      </div>
    )
  }

  // ── Main render ───────────────────────────────────────────────────────────

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5 px-7 pb-10 pt-4 [font-family:var(--font-inter),system-ui,sans-serif]">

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

      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[color:var(--line)] pb-5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--t3)]">Organization</p>
          <h2 className="mt-1 text-[1.4rem] font-bold tracking-tight text-[color:var(--t1)]">Team</h2>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">
            {members.length} member{members.length !== 1 ? 's' : ''} · {enrolledInHatch} enrolled in Hatch
          </p>
        </div>
        <button type="button" onClick={() => setInviteOpen(true)}
          className="inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-4 py-2 text-[13px] font-semibold text-white hover:brightness-110 active:scale-[0.98]">
          <UserPlus className="size-4" /> Invite rep
        </button>
      </div>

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

      {/* Attention banner — only show when there are reps needing coaching */}
      {needsAttentionCount > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-[12px]">
          <AlertTriangle className="size-4 shrink-0 text-amber-400" />
          <span className="text-[color:var(--t2)]">
            <span className="font-semibold text-amber-400">{needsAttentionCount} rep{needsAttentionCount !== 1 ? 's' : ''} need{needsAttentionCount === 1 ? 's' : ''} attention</span>
            {' — '}low skill scores or inactive for 14+ days. Open their profile to assign a course or schedule a coaching session.
          </span>
        </div>
      )}

      {/* Pending invites */}
      {pendingInvites.length > 0 && (
        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.04]">
            <div>
              <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">Pending invitations</h3>
              <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">Waiting to accept</p>
            </div>
            {pendingInvites.length > 5 && (
              <Link href="/settings?tab=team" className="text-[12px] font-semibold text-[color:var(--blue)] hover:underline">View all →</Link>
            )}
          </div>
          <ul className="divide-y divide-white/[0.03]">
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

      {/* ── MAIN TABLE ─────────────────────────────────────────────────────── */}
      <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] pb-2">

        {/* ── MANAGERS & ADMINS section ─────────────────────────────────── */}
        {leaders.length > 0 && (
          <>
            <div className="flex items-center gap-2 border-b border-white/[0.04] bg-[color:var(--s1)] px-5 py-2.5">
              <Shield className="size-3 text-[color:var(--t3)]" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--t3)]">
                Managers & admins
              </span>
            </div>
            <table className="w-full border-collapse text-left text-[13px]">
              <tbody className="divide-y divide-white/[0.03]">
                {leaders.map((member) => {
                  const colors = avatarColors(member.full_name)
                  return (
                    <tr key={member.id} className="group transition-colors hover:bg-[color:var(--s3)]/40">
                      <td className="py-3 pl-5 pr-4 w-[280px]">
                        <div className="flex items-center gap-2.5">
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-1 ring-[color:var(--line2)]"
                            style={{ background: colors.bg, color: colors.text }}>
                            {memberInitials(member.full_name)}
                          </div>
                          <div className="min-w-0">
                            <div className={cn('truncate text-[13px] font-semibold', member.is_current_user ? 'text-[color:var(--blue)]' : 'text-[color:var(--t1)]')}>
                              {member.full_name}
                              {member.is_current_user && <span className="ml-1.5 text-[9px] font-bold uppercase opacity-60">You</span>}
                            </div>
                            <div className="truncate text-[11px] text-[color:var(--t3)]">{member.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4"><RoleBadge role={member.role} /></td>
                      <td className="py-3 pr-4 text-[11px] text-[color:var(--t3)]">
                        Joined {formatJoined(member.joined_at)}
                      </td>
                      <td className="py-3 pr-5 text-right">
                        <TeamMemberRowActions
                          member={member}
                          actorRole={actorRole}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </>
        )}

        {/* ── SALES REPS section ────────────────────────────────────────── */}
        {reps.length > 0 && (
          <>
            <div className={cn('flex items-center gap-2 border-b border-white/[0.04] bg-[color:var(--s1)] px-5 py-2.5', leaders.length > 0 && 'border-t border-white/[0.04]')}>
              <Users className="size-3 text-[color:var(--t3)]" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--t3)]">
                Sales reps
              </span>
            </div>
            <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[color:var(--line2)] text-[10px] uppercase tracking-widest text-[color:var(--t3)]">
                  <th className="py-2.5 pl-5 pr-4 font-semibold w-[260px]">Rep</th>
                  <th className="py-2.5 pr-4 font-semibold">Skill score</th>
                  <th className="hidden py-2.5 pr-4 font-semibold md:table-cell">Sessions</th>
                  <th className="hidden py-2.5 pr-4 font-semibold lg:table-cell">Last active</th>
                  <th className="min-w-[200px] py-2.5 pr-5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.03]">
                {paginatedReps.map((member) => {
                  const colors = avatarColors(member.full_name)
                  const rowMetrics = repMetrics[member.id]
                  const needsCoach = repNeedsCoaching(member.id, repMetrics, flaggedRepIds)
                  const skillScore = rowMetrics?.skillScore ?? null
                  const sessionCount = rowMetrics?.sessionCount ?? null
                  const lastActiveLabel = formatLastActive(rowMetrics?.lastActiveAt)

                  return (
                    <tr
                      key={member.id}
                      className={cn(
                        'group transition-colors hover:bg-[color:var(--s3)]/40',
                        needsCoach && 'bg-amber-500/[0.03]',
                      )}
                    >
                      <td className="py-3 pl-5 pr-4">
                        <div className="flex items-center gap-2.5">
                          {needsCoach && (
                            <span className="size-1.5 shrink-0 rounded-full bg-amber-400" title="Needs attention" />
                          )}
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-1 ring-[color:var(--line2)]"
                            style={{ background: colors.bg, color: colors.text }}>
                            {memberInitials(member.full_name)}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                              {member.full_name}
                            </div>
                            <div className="truncate text-[11px] text-[color:var(--t3)]">{member.email}</div>
                          </div>
                        </div>
                      </td>

                      {/* Skill score */}
                      <td className="py-3 pr-4">
                        {skillScore !== null ? (
                          <span className={cn('inline-flex h-6 min-w-[2rem] items-center justify-center rounded-md px-2 text-[11px] font-bold tabular-nums', scoreBgClass(skillScore))}>
                            {skillScore}
                          </span>
                        ) : (
                          <span className="text-[11px] text-[color:var(--t3)]">—</span>
                        )}
                      </td>

                      <td className="hidden py-3 pr-4 md:table-cell">
                        {sessionCount != null && sessionCount > 0 ? (
                          <span className="text-[12px] tabular-nums text-[color:var(--t2)]">{sessionCount} sessions</span>
                        ) : (
                          <span className="text-[11px] text-[color:var(--t3)]">No sessions yet</span>
                        )}
                      </td>

                      <td className="hidden py-3 pr-4 lg:table-cell">
                        <span className="text-[11px] text-[color:var(--t3)]">{lastActiveLabel}</span>
                      </td>

                      {/* Action */}
                      <td className="py-3 pr-5 align-middle">
                        <TeamMemberRowActions
                          member={member}
                          actorRole={actorRole}
                          isFlagged={flaggedRepIds.has(member.id)}
                          needsCoaching={needsCoach}
                          onViewProfile={() => setProfileRep(memberToSkillRep(member))}
                          onViewRankings={onViewRankings ? () => onViewRankings(member.id) : undefined}
                          onAssignTraining={() => openAssignForMember(member)}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
            {reps.length > TEAM_REPS_PAGE_SIZE && (
              <DataTablePagination
                currentPage={repsPage}
                totalPages={repsTotalPages}
                totalItems={reps.length}
                itemsPerPage={TEAM_REPS_PAGE_SIZE}
                onPageChange={setRepsPage}
                className="!rounded-none border-t border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-5 py-3 sm:flex-row [&_p]:text-[12px] [&_p]:text-[color:var(--t2)]"
              />
            )}
          </>
        )}
      </div>

      {/* Modals & drawers */}
      <TeamInviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} sending={sending}
        onSendInvites={sendInvitations} onCreateInviteLink={createInviteLink} onSendSuccess={onInviteSuccess} />

      <RepProfileDrawer
        rep={profileRep}
        sessions={sessions}
        deltas={deltas}
        trend={trend}
        courseRecs={courseRecs}
        onClose={() => setProfileRep(null)}
        onAssignCourse={(rep, courseId) => {
          const member = members.find((m) => m.id === rep.user_id)
          if (member) openAssignForMember(member)
          else if (courseId && rep.user_id) {
            const lib = libraryCourseOptions.find((c) => c.id === courseId)
            setAssignTarget({ rep, courseId, courseTitle: lib?.title ?? 'Training program' })
          }
        }}
        onFlagRep={(rep) => {
          const member = members.find((m) => m.id === rep.user_id)
          if (member) void handleFlagMember(member)
        }}
        isFlagged={Boolean(profileUserId && flaggedRepIds.has(profileUserId))}
      />

      {assignTarget && (
        <HatchCourseEnrollModal
          courseId={assignTarget.courseId}
          courseTitle={assignTarget.courseTitle}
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