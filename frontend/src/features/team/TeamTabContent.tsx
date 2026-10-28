'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertTriangle, Clock, Loader2, Search, Trash2, UserPlus, Users, Shield } from 'lucide-react'
import { cn } from '@/lib/utils'
import { firstNameFromLabel } from '@/lib/utils/display'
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
import { InsightSidePanel } from '@/components/analytics/InsightSidePanel'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { USE_MOCK_TEAM_TAB } from '@/features/team/teamTabMock'
import { TeamPageEmptyPanel } from '@/features/team/TeamPageEmptyPanel'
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
import {
  formatAttentionDetailLine,
  formatGraduatedAt,
  formatLastPracticed,
  getRepAttentionFlags,
  resolveTrainingProgressDisplay,
  useTeamRepMetrics,
} from '@/features/team/useTeamRepMetrics'
import {
  getRepStatus,
  managerActionForStatus,
  REP_STATUS_LABELS,
  type RepStatus,
} from '@/features/team/getRepStatus'
import {
  collectProgramFilterOptions,
  filterAndSortReps,
  REP_TABLE_SORT_OPTIONS,
  type RepTableSort,
  type RepTableStatusFilter,
} from '@/features/team/teamRepTableControls'
import {
  parseTeamTrainingProgressStage,
  TEAM_TRAINING_PROGRESS_LABELS,
  type TeamTrainingProgressStage,
} from '@/features/team/teamTrainingProgress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  APP_FILTER_SELECT_CONTENT,
  APP_FILTER_SELECT_ITEM,
  APP_FILTER_SELECT_TRIGGER,
} from '@/components/hatch/hatchUiTokens'

const TEAM_LEADERS_PAGE_SIZE = 3
const TEAM_REPS_PAGE_SIZE = 8

/** Roster subset driven by summary KPI cards / attention CTA. Default = all members. */
type RosterFilter = 'all' | 'reps' | 'pending' | 'leaders' | 'attention'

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
  if (!iso) return '0'
  try { return new Date(iso).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) }
  catch { return '0' }
}

function pluralizeCount(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}

/** Supporting line under "Total members" — role breakdown of unique people. */
function formatMemberRoleBreakdown(members: TeamMember[]): string {
  // count: roles among unique members (not seats / enrollments)
  let repCount = 0
  let managerCount = 0
  let adminCount = 0
  let ownerCount = 0
  let otherCount = 0

  for (const member of members) {
    const role = member.role.toLowerCase()
    if (isRepRole(member.role)) repCount += 1
    else if (role === 'manager') managerCount += 1
    else if (role === 'admin') adminCount += 1
    else if (role === 'owner') ownerCount += 1
    else otherCount += 1
  }

  const parts: string[] = []
  if (repCount > 0) parts.push(pluralizeCount(repCount, 'rep', 'reps'))
  if (managerCount > 0) parts.push(pluralizeCount(managerCount, 'manager', 'managers'))
  if (adminCount > 0) parts.push(pluralizeCount(adminCount, 'admin', 'admins'))
  if (ownerCount > 0) parts.push(pluralizeCount(ownerCount, 'owner', 'owners'))
  if (otherCount > 0) parts.push(pluralizeCount(otherCount, 'other member', 'other members'))

  if (parts.length === 0) return 'No members yet'
  if (parts.length === 1) return `Includes ${parts[0]}`
  if (parts.length === 2) return `Includes ${parts[0]} and ${parts[1]}`
  return `Includes ${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`
}

function pendingInvitationsSupportCopy(count: number): string {
  if (count === 0) return 'No invitations awaiting acceptance'
  if (count === 1) return '1 invitation awaiting acceptance'
  return `${count} invitations awaiting acceptance`
}

function hatchEnrollmentSupportCopy(count: number): string {
  // count: enrollments (member→program), not unique members
  if (count === 1) return '1 active Hatch training enrollment.'
  return `${count} active Hatch training enrollments.`
}

function avatarColors(_name: string): { bg: string; text: string } {
  return { bg: 'color-mix(in oklab, var(--blue) 15%, var(--s3))', text: 'var(--blue)' }
}

function scoreBgClass(v: number): string {
  if (v >= 70) return 'border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] text-[color:var(--blue)]'
  if (v >= 40) return 'border-amber-600/30 bg-amber-500/15 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300'
  return 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]'
}

const AVERAGE_SCORE_TOOLTIP =
  'Average of scored Hatch assessments and practice calls (0–100). Reflects assessed performance, not roster size or enrollment count.'

/** Certified with no Team-visible score/sessions — show graduation provenance instead of blanks. */
function hasCertifiedWithoutScoredActivity(
  status: RepStatus,
  averageScore: number | null,
  sessionCount: number | null,
): boolean {
  return status === 'certified' && averageScore == null && (sessionCount == null || sessionCount <= 0)
}

function formatCertifiedProvenance(graduatedAt: string | null): string {
  const dateLabel = formatGraduatedAt(graduatedAt)
  return dateLabel ? `Certified · graduated ${dateLabel}` : 'Certified · graduation date unavailable'
}

function RepAverageScore({
  score,
  certifiedWithoutActivity,
  graduatedAt,
}: {
  score: number | null
  certifiedWithoutActivity?: boolean
  graduatedAt?: string | null
}) {
  if (certifiedWithoutActivity) {
    return (
      <span
        className="text-sn-xs font-medium leading-snug text-[color:var(--t2)]"
        title="Enrollment is graduated; no scored assessments or practice sessions are attached on this Team view."
      >
        {formatCertifiedProvenance(graduatedAt ?? null)}
      </span>
    )
  }
  if (score === null) {
    return (
      <span
        className="text-sn-xs text-[color:var(--t3)]"
        title="No scored practice or assessments yet."
      >
        No score yet
      </span>
    )
  }
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-full border px-2.5 py-1 text-sn-xs font-bold tabular-nums',
        scoreBgClass(score),
      )}
      title={AVERAGE_SCORE_TOOLTIP}
    >
      {score}/100
    </span>
  )
}

function RepActivityCell({
  sessionCount,
  lastActiveAt,
  certifiedWithoutActivity,
}: {
  sessionCount: number | null
  lastActiveAt: string | null
  certifiedWithoutActivity?: boolean
}) {
  if (certifiedWithoutActivity) {
    return (
      <span className="text-sn-xs font-medium text-[color:var(--t3)]">
        No scored activity on record
      </span>
    )
  }

  const sessions = sessionCount ?? 0
  const lastPracticed = formatLastPracticed(lastActiveAt)

  if (sessions <= 0) {
    return (
      <span className="text-sn-xs font-medium text-[color:var(--t3)]">No practice yet</span>
    )
  }

  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-sn-xs font-medium tabular-nums text-[color:var(--t1)]">
        {sessions} practice session{sessions !== 1 ? 's' : ''}
      </span>
      {lastPracticed ? (
        <span className="text-sn-xs text-[color:var(--t3)]">{lastPracticed}</span>
      ) : null}
    </div>
  )
}

function RepTrainingProgressCell({
  label,
  disagreesWithCertified,
}: {
  label: string
  disagreesWithCertified: boolean
}) {
  return (
    <span
      className="text-sn-xs font-semibold tabular-nums text-[color:var(--t1)]"
      title={
        disagreesWithCertified
          ? 'Graduated status, but module completion is not 100% on record'
          : undefined
      }
    >
      {label}
    </span>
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
    <span className={cn('inline-flex items-center rounded-md border px-2 py-[2px] text-sn-xs font-bold uppercase tracking-wide', map[role] ?? 'bg-[color:var(--s3)] text-[color:var(--t2)] border-[color:var(--line2)]')}>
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
  forceShow = false,
}: {
  invites: PendingInviteRow[]
  isAdmin: boolean
  revokingInviteId: string | null
  onRevoke: (inviteId: string, email: string) => void
  maxRows?: number
  /** When filtering to pending, show the panel even if empty. */
  forceShow?: boolean
}) {
  if (invites.length === 0 && !forceShow) return null

  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')} id="team-pending-invitations">
      <div className="flex items-center justify-between border-b border-[color:var(--line2)] px-5 py-4">
        <div>
          <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">Pending invitations</h3>
          <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">Waiting to accept — members appear here after they join</p>
        </div>
        {invites.length > maxRows && (
          <Link href="/team/invite" className="text-sn-xs font-semibold text-[color:var(--blue)] hover:underline">
            View all →
          </Link>
        )}
      </div>
      {invites.length === 0 ? (
        <p className="px-5 py-6 text-sn-sm text-[color:var(--t3)]">No invitations awaiting acceptance.</p>
      ) : (
        <ul className="divide-y divide-[color:var(--line2)]">
          {invites.slice(0, maxRows).map((inv) => (
            <li key={inv.id} className="flex items-center gap-3 px-5 py-3">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)]">
                <Clock className="size-3 text-[color:var(--t3)]" />
              </div>
              <span className="flex-1 truncate text-sn-xs text-[color:var(--t2)]">{inv.email}</span>
              <span className="shrink-0 rounded-md border border-[color:var(--line2)] px-2 py-[2px] text-sn-xs font-bold uppercase tracking-wide text-[color:var(--t2)]">
                {roleLabel(inv.role || 'rep')}
              </span>
              {isAdmin ? (
                <button
                  type="button"
                  disabled={revokingInviteId === inv.id}
                  onClick={() => onRevoke(inv.id, inv.email)}
                  className="inline-flex items-center gap-1 rounded-md border border-[color:var(--line2)] px-2 py-1 text-sn-xs font-semibold text-[#ff6b6b] transition-colors hover:bg-[color:var(--s3)] disabled:opacity-50"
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
      )}
    </div>
  )
}


// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

type TeamTabContentProps = {
  onViewRankings?: (userId: string) => void
  /** When false, skip NextTopLoader (tab is hidden or parent owns it). Default true. */
  driveTopLoader?: boolean
}

export function TeamTabContent({ onViewRankings, driveTopLoader = true }: TeamTabContentProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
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
  // Default/reset: show full roster (unique members, all roles)
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>('all')
  const [kpiTitle, setKpiTitle] = useState<string | null>(null)
  const rosterSectionRef = useRef<HTMLDivElement | null>(null)
  // Sales-rep table controls — client-side (roster is not server-paginated)
  const [repSearch, setRepSearch] = useState('')
  const [repStatusFilter, setRepStatusFilter] = useState<RepTableStatusFilter>('all')
  const [repProgressFilter, setRepProgressFilter] = useState<TeamTrainingProgressStage | 'all'>(() =>
    parseTeamTrainingProgressStage(searchParams.get('progress')) ?? 'all',
  )
  const [repProgramFilter, setRepProgramFilter] = useState('all')
  const [repSort, setRepSort] = useState<RepTableSort>('default')

  const progressParam = searchParams.get('progress')
  useEffect(() => {
    const fromUrl = parseTeamTrainingProgressStage(progressParam) ?? 'all'
    setRepProgressFilter((prev) => (prev === fromUrl ? prev : fromUrl))
  }, [progressParam])

  const writeProgressToUrl = useCallback(
    (next: TeamTrainingProgressStage | 'all') => {
      const params = new URLSearchParams(searchParams.toString())
      params.set('tab', 'team')
      if (next === 'all') params.delete('progress')
      else params.set('progress', next)
      const qs = params.toString()
      router.replace(qs ? `/team?${qs}` : '/team?tab=team', { scroll: false })
    },
    [router, searchParams],
  )

  const { invitations, fetchInvitations, revokeInvitation } = useInvitationsStore()

  const metricsEnabled = !USE_MOCK_TEAM_TAB
  const { metrics: repMetrics, hatchEnrollmentCount, refetch: refetchRepMetrics } =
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
    // count: unique members from workspace roster API (people, not enrollments/seats)
    setMembers(data?.members ?? [])
    setRosterReady(true)
    setLoading(false)
  }, [showToast, rosterReady])

  // Members roster only — metrics/invites refresh in the background without remounting.
  const pageLoading = !rosterReady && loading
  useAppTopLoader(driveTopLoader && pageLoading)

  useEffect(() => {
    void loadMembers()
    if (!USE_MOCK_TEAM_TAB) void fetchInvitations(false)
    // Mount-only: do not re-run when loadMembers identity changes after rosterReady flips.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional mount bootstrap
  }, [fetchInvitations])

  // count: pending invitation records (not unique members)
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

  /**
   * Opens the in-page rep profile surface (RepProfileDrawer).
   * FLAG: there is no dedicated individual profile *route* on Team today —
   * name, row, and "View profile" all share this same drawer callback.
   */
  const openMemberProfile = useCallback((member: TeamMember) => {
    setProfileRep(memberToSkillRep(member))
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

  const applyRosterFilter = useCallback((next: RosterFilter, options?: { force?: boolean }) => {
    setRosterFilter((prev) => {
      if (!options?.force && next !== 'all' && prev === next) return 'all'
      return next
    })
    // Scroll roster into view after filter change (cards sit above the tables)
    requestAnimationFrame(() => {
      rosterSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, [])

  // ── Derived lists ─────────────────────────────────────────────────────────

  // count: unique members with sales-rep role (role classification, not enrollments)
  // FLAG: Profile.role is a single string from the API — a member cannot be both
  // admin and salesrep in roster data; multi-role display needs a backend change.
  const reps = useMemo(() => members.filter((m) => isRepRole(m.role)), [members])
  // count: unique members with team-management roles (manager/admin/owner)
  const leaders = useMemo(() => members.filter((m) => !isRepRole(m.role)), [members])

  // Attention breakdown from getRepStatus (shared with table badges). Zero sessions alone ≠ attention.
  const attentionBreakdown = useMemo(() => {
    let lowSkillCount = 0
    let inactiveCount = 0
    const attentionReps: TeamMember[] = []
    for (const m of reps) {
      const flags = getRepAttentionFlags(m.id, repMetrics, flaggedRepIds, m.joined_at)
      if (flags.lowSkill) lowSkillCount += 1
      if (flags.inactive14d) inactiveCount += 1
      if (flags.needsAttention && (flags.lowSkill || flags.inactive14d)) {
        attentionReps.push(m)
      }
    }
    return { lowSkillCount, inactiveCount, attentionReps }
  }, [reps, repMetrics, flaggedRepIds])

  // count: unique reps needing attention (people), not enrollments
  const needsAttentionCount = attentionBreakdown.attentionReps.length

  // Seat usage includes the admin; show them on the roster (with You / Admin badges)
  // instead of treating a solo-admin org as an empty team.
  const hasTeam = members.length > 0

  const showLeadersTable = rosterFilter === 'all' || rosterFilter === 'leaders'
  const showRepsTable =
    rosterFilter === 'all' || rosterFilter === 'reps' || rosterFilter === 'attention'
  const showPendingPanel = rosterFilter === 'all' || rosterFilter === 'pending'
  const pendingFilterActive = rosterFilter === 'pending'

  // When filtering to attention, show only affected reps (people), not the full roster
  const attentionOrAllReps =
    rosterFilter === 'attention' ? attentionBreakdown.attentionReps : reps

  const programFilterOptions = useMemo(
    () => collectProgramFilterOptions(repMetrics, libraryCourseOptions),
    [repMetrics, libraryCourseOptions],
  )

  const displayedReps = useMemo(
    () =>
      filterAndSortReps({
        reps: attentionOrAllReps,
        metrics: repMetrics,
        search: repSearch,
        statusFilter: repStatusFilter,
        progressFilter: repProgressFilter,
        programFilter: repProgramFilter,
        sort: repSort,
      }),
    [
      attentionOrAllReps,
      repMetrics,
      repSearch,
      repStatusFilter,
      repProgressFilter,
      repProgramFilter,
      repSort,
    ],
  )

  const repsTableResetKey = `${rosterFilter}|${repSearch}|${repStatusFilter}|${repProgressFilter}|${repProgramFilter}|${repSort}`

  const leadersPagination = useTeamTablePagination(leaders, TEAM_LEADERS_PAGE_SIZE)
  const repsPagination = useTeamTablePagination(
    displayedReps,
    TEAM_REPS_PAGE_SIZE,
    repsTableResetKey,
  )

  const profileMember = useMemo(
    () => (profileUserId ? members.find((m) => m.id === profileUserId) ?? null : null),
    [members, profileUserId],
  )
  const profileMetrics = profileUserId ? repMetrics[profileUserId] : undefined
  const profileStatus = profileMember
    ? getRepStatus({
        sessionCount: profileMetrics?.sessionCount ?? null,
        averageScore: profileMetrics?.averageScore ?? profileMetrics?.skillScore ?? null,
        lastActiveAt: profileMetrics?.lastActiveAt ?? null,
        enrolledAt: profileMetrics?.enrolledAt ?? null,
        joinedAt: profileMember.joined_at,
        enrollmentStatus: profileMetrics?.enrollmentStatus ?? null,
      }).status
    : undefined
  const profileTraining = profileStatus
    ? (() => {
        const progress = resolveTrainingProgressDisplay({
          status: profileStatus,
          progressPercent: profileMetrics?.progressPercent ?? null,
          completedModules: profileMetrics?.completedModules ?? null,
          totalModules: profileMetrics?.totalModules ?? null,
        })
        const courseTitle = profileMetrics?.courseId
          ? libraryCourseOptions.find((c) => c.id === profileMetrics.courseId)?.title ?? null
          : null
        return {
          percent: progress.percent,
          label: progress.label,
          completedModules: profileMetrics?.completedModules ?? null,
          totalModules: profileMetrics?.totalModules ?? null,
          courseTitle,
          enrollmentStatus: profileMetrics?.enrollmentStatus ?? null,
          graduatedAt: profileMetrics?.graduatedAt ?? null,
        }
      })()
    : null

  // ── Early returns ─────────────────────────────────────────────────────────

  if (pageLoading) {
    return (
      <TeamPageTabLoading
        label="Loading team roster"
        srDetail="fetching members, invites, and coaching metrics"
        topLoader={false}
      />
    )
  }

  if (!hasTeam) {
    const pendingOnly = pendingInvites.length > 0

    return (
      <div className="mx-auto w-full min-w-0 max-w-none space-y-5 px-4 pb-10 pt-4 sm:px-7">
        <TeamPageEmptyPanel
          icon={pendingOnly ? Clock : Users}
          title={pendingOnly ? 'Waiting for teammates to join' : 'No teammates yet'}
          description={
            pendingOnly
              ? `You have ${pendingInvites.length} pending invite${pendingInvites.length !== 1 ? 's' : ''}. Members will show up here once they accept their invite.`
              : "Invite reps and managers to join your workspace. When they accept, you'll see their practice activity, leaderboard standings, and coaching insights here."
          }
          action={
            <Link
              href="/team/invite"
              className="inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-5 py-2.5 text-sn-sm font-semibold text-white hover:brightness-110 active:scale-[0.98]"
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
    <div className="mx-auto w-full min-w-0 max-w-none space-y-6 px-4 pb-10 pt-2 sm:px-7">

      {/* Mock banner */}
      {USE_MOCK_TEAM_TAB && (
        <div className="flex items-center gap-3 rounded-lg border border-[color:color-mix(in_oklab,var(--blue)_25%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_6%,transparent)] px-4 py-2.5 text-sn-xs text-[color:var(--t2)]">
          <span className="size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" />
          <span>
            <span className="font-semibold text-[color:var(--blue)]">Preview data</span>
            {' — '}Set <code className="rounded bg-[color:var(--s3)] px-1 py-0.5 text-sn-xs text-[color:var(--t1)]">USE_MOCK_TEAM_TAB = false</code> for live data.
          </span>
        </div>
      )}

      {/* KPIs — clickable roster filters; values use the definitions above */}
      <section aria-label="Team overview metrics" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <WorkspaceKpiStatisticCard
          title="Total members"
          // count: unique members (people in the workspace)
          valueDisplay={String(members.length)}
          priorDisplay={formatMemberRoleBreakdown(members)}
          headerIcon={Users}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
          selected={kpiTitle === 'Total members'}
          onClick={() => {
            applyRosterFilter('all')
            setKpiTitle('Total members')
          }}
          ariaLabel="Show all members"
        />
        <WorkspaceKpiStatisticCard
          title="Sales reps"
          // count: unique members with sales-rep role
          valueDisplay={String(reps.length)}
          priorDisplay="Members assigned the sales rep role"
          headerIcon={UserPlus}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
          selected={rosterFilter === 'reps' || kpiTitle === 'Sales reps'}
          onClick={() => {
            applyRosterFilter('reps')
            setKpiTitle('Sales reps')
          }}
          ariaLabel="Filter roster to sales reps"
        />
        <WorkspaceKpiStatisticCard
          title="Pending invitations"
          // count: pending invitation records (not members)
          valueDisplay={String(pendingInvites.length)}
          priorDisplay={pendingInvitationsSupportCopy(pendingInvites.length)}
          headerIcon={Clock}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.orange}
          selected={rosterFilter === 'pending' || kpiTitle === 'Pending invitations'}
          onClick={() => {
            applyRosterFilter('pending')
            setKpiTitle('Pending invitations')
          }}
          ariaLabel="Filter to pending invitations"
        />
        <WorkspaceKpiStatisticCard
          title="Managers and admins"
          // count: unique members with team-management roles
          valueDisplay={String(leaders.length)}
          priorDisplay="Members with team-management access"
          headerIcon={Shield}
          headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
          selected={rosterFilter === 'leaders' || kpiTitle === 'Managers and admins'}
          onClick={() => {
            applyRosterFilter('leaders')
            setKpiTitle('Managers and admins')
          }}
          ariaLabel="Filter roster to managers and admins"
        />
      </section>
      <InsightSidePanel
        open={kpiTitle != null}
        onClose={() => setKpiTitle(null)}
        title={kpiTitle ?? ''}
        value={
          kpiTitle === 'Sales reps'
            ? String(reps.length)
            : kpiTitle === 'Pending invitations'
              ? String(pendingInvites.length)
              : kpiTitle === 'Managers and admins'
                ? String(leaders.length)
                : String(members.length)
        }
        summary={
          kpiTitle === 'Sales reps'
            ? 'Sales reps are members assigned the rep role. Their practice is what fills the leaderboard and training progress.'
            : kpiTitle === 'Pending invitations'
              ? 'These invitations are sent and not accepted yet. They are not members until they join.'
              : kpiTitle === 'Managers and admins'
                ? 'Managers and admins can review the team, assign training, and see progress. This count is people, not invitations.'
                : 'Everyone who has joined this workspace. Reps, managers, and admins are all included.'
        }
        facts={[
          { label: 'Members', detail: String(members.length) },
          { label: 'Sales reps', detail: String(reps.length) },
          { label: 'Managers and admins', detail: String(leaders.length) },
          { label: 'Pending invitations', detail: String(pendingInvites.length) },
        ]}
        learnTitle="What to do"
        learn={
          kpiTitle === 'Pending invitations'
            ? ['Resend or revoke an invitation from the list so the roster only includes people who can practice.']
            : ['Open a person in the roster to see their role, then point reps at the next scenario.']
        }
      />

      {/* count: enrollments from /api/hatch/admin/progress — not unique people */}
      {hatchEnrollmentCount > 0 ? (
        <p className="text-sn-xs text-[color:var(--t3)]">
          {hatchEnrollmentSupportCopy(hatchEnrollmentCount)}
        </p>
      ) : null}

      {rosterFilter !== 'all' ? (
        <div className="flex flex-wrap items-center gap-2 text-sn-xs text-[color:var(--t2)]">
          <span>
            Showing{' '}
            <span className="font-semibold text-[color:var(--t1)]">
              {rosterFilter === 'reps'
                ? 'sales reps'
                : rosterFilter === 'leaders'
                  ? 'managers and admins'
                  : rosterFilter === 'attention'
                    ? 'reps that need attention'
                    : 'pending invitations'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => applyRosterFilter('all')}
            className="rounded-md border border-[color:var(--line2)] px-2 py-1 text-sn-xs font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s3)]"
          >
            Show all members
          </button>
        </div>
      ) : null}

      {/* Attention banner — specific low-skill vs inactivity breakdown; no "schedule coaching" */}
      {needsAttentionCount > 0 && showRepsTable ? (
        <div className="flex items-start gap-3 rounded-[12px] border border-amber-600/25 bg-amber-500/[0.08] px-4 py-3.5 text-sn-sm dark:border-amber-500/25 dark:bg-amber-500/[0.06]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="min-w-0 leading-relaxed text-[color:var(--t2)]">
            <p className="font-semibold text-amber-700 dark:text-amber-400">
              {needsAttentionCount} rep{needsAttentionCount !== 1 ? 's' : ''} need
              {needsAttentionCount === 1 ? 's' : ''} attention
            </p>
            <p className="mt-1">
              {formatAttentionDetailLine(
                attentionBreakdown.lowSkillCount,
                attentionBreakdown.inactiveCount,
              )}{' '}
              <button
                type="button"
                onClick={() => applyRosterFilter('attention', { force: true })}
                className="font-semibold text-[color:var(--blue)] underline-offset-2 hover:underline"
              >
                Review reps
              </button>
            </p>
          </div>
        </div>
      ) : null}

      <div ref={rosterSectionRef} className="space-y-6">
        {/* Pending invites — invitation records, not members */}
        {showPendingPanel ? (
          <PendingInvitationsPanel
            invites={pendingInvites}
            isAdmin={isAdmin}
            revokingInviteId={revokingInviteId}
            onRevoke={(inviteId, email) => void handleRevokeInvite(inviteId, email)}
            forceShow={pendingFilterActive}
            maxRows={pendingFilterActive ? 20 : 5}
          />
        ) : null}

        {/* Managers & admins — unique members with management roles */}
        {showLeadersTable && leaders.length > 0 ? (
          <TeamTablePanel
            title="Managers & admins"
            description="Members with permission to manage the workspace or team."
            icon={Shield}
            // count: unique members (leaders)
            count={leaders.length}
            pageSize={leadersPagination.pageSize}
            currentPage={leadersPagination.page}
            totalPages={leadersPagination.totalPages}
            totalItems={leaders.length}
            onPageChange={leadersPagination.setPage}
            onPageSizeChange={leadersPagination.setPageSize}
            minWidth="720px"
            compact
            fitContent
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
                        className="flex size-7 shrink-0 items-center justify-center rounded-full text-sn-xs font-bold ring-1 ring-[color:var(--line2)]"
                        style={{ background: colors.bg, color: colors.text }}
                      >
                        {memberInitials(member.full_name)}
                      </div>
                      <div className="min-w-0">
                        <div
                          className={cn(
                            'truncate text-sn-sm font-semibold leading-tight',
                            member.is_current_user ? 'text-[color:var(--blue)]' : 'text-[color:var(--t1)]',
                          )}
                        >
                          {firstNameFromLabel(member.full_name) || member.full_name}
                          {member.is_current_user ? (
                            <span className="ml-1.5 text-[9px] font-bold uppercase opacity-60">You</span>
                          ) : null}
                        </div>
                        <div className="truncate text-sn-xs text-[color:var(--t3)]">{member.email}</div>
                      </div>
                    </div>
                  </TeamTableCell>
                  <TeamTableCell compact>
                    {/* Single Profile.role from API — cannot show "Admin · Sales rep" without backend multi-role support */}
                    <RoleBadge role={member.role} />
                  </TeamTableCell>
                  <TeamTableCell compact className="text-sn-xs text-[color:var(--t3)]">
                    {formatJoined(member.joined_at)}
                  </TeamTableCell>
                  <TeamTableCell compact className="text-right">
                    <TeamMemberRowActions
                      member={member}
                      actorRole={actorRole}
                      viewLabel="View member"
                      onViewProfile={() => openMemberProfile(member)}
                      {...memberCrudProps(member)}
                    />
                  </TeamTableCell>
                </tr>
              )
            })}
          </TeamTablePanel>
        ) : null}

        {showLeadersTable && leaders.length === 0 && rosterFilter === 'leaders' ? (
          <p className="text-sn-sm text-[color:var(--t3)]">No managers or admins on this team yet.</p>
        ) : null}

        {/* Sales reps — unique members with sales-rep role */}
        {showRepsTable && attentionOrAllReps.length > 0 ? (
          <TeamTablePanel
            title={rosterFilter === 'attention' ? 'Reps that need attention' : 'Sales reps'}
            description={
              rosterFilter === 'attention'
                ? 'Reps with low average scores or 14+ days of inactivity.'
                : "Review each rep's training progress, practice activity, and coaching needs."
            }
            icon={Users}
            // count: unique members after search/filter (people)
            count={displayedReps.length}
            pageSize={repsPagination.pageSize}
            currentPage={repsPagination.page}
            totalPages={repsPagination.totalPages}
            totalItems={displayedReps.length}
            onPageChange={repsPagination.setPage}
            onPageSizeChange={repsPagination.setPageSize}
            minWidth="860px"
            fitContent
            tableToolbar={
              <>
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" />
                  <input
                    type="search"
                    value={repSearch}
                    onChange={(e) => setRepSearch(e.target.value)}
                    placeholder="Search name or email…"
                    className="h-9 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] pl-9 pr-3 text-sn-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] transition-[border-color,box-shadow] focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/20"
                    aria-label="Search sales reps by name or email"
                  />
                </div>
                <Select
                  value={repStatusFilter}
                  onValueChange={(v) => {
                    setRepStatusFilter(v as RepTableStatusFilter)
                    if (repProgressFilter !== 'all') {
                      setRepProgressFilter('all')
                      writeProgressToUrl('all')
                    }
                  }}
                >
                  <SelectTrigger
                    className={cn(APP_FILTER_SELECT_TRIGGER, 'min-w-[9.5rem]')}
                    aria-label="Filter by status"
                  >
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent className={APP_FILTER_SELECT_CONTENT}>
                    <SelectItem value="all" className={APP_FILTER_SELECT_ITEM}>
                      All statuses
                    </SelectItem>
                    {(Object.keys(REP_STATUS_LABELS) as RepStatus[]).map((s) => (
                      <SelectItem key={s} value={s} className={APP_FILTER_SELECT_ITEM}>
                        {REP_STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {repProgressFilter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRepProgressFilter('all')
                      writeProgressToUrl('all')
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-3 text-sn-sm font-medium text-[color:var(--blue)]"
                    aria-label={`Clear progress filter ${TEAM_TRAINING_PROGRESS_LABELS[repProgressFilter]}`}
                  >
                    Progress: {TEAM_TRAINING_PROGRESS_LABELS[repProgressFilter]}
                    <span aria-hidden>×</span>
                  </button>
                ) : null}
                <Select value={repProgramFilter} onValueChange={setRepProgramFilter}>
                  <SelectTrigger
                    className={cn(APP_FILTER_SELECT_TRIGGER, 'min-w-[10rem]')}
                    aria-label="Filter by program"
                  >
                    <SelectValue placeholder="Program" />
                  </SelectTrigger>
                  <SelectContent className={APP_FILTER_SELECT_CONTENT}>
                    <SelectItem value="all" className={APP_FILTER_SELECT_ITEM}>
                      All programs
                    </SelectItem>
                    <SelectItem value="none" className={APP_FILTER_SELECT_ITEM}>
                      No program assigned
                    </SelectItem>
                    {programFilterOptions.map((p) => (
                      <SelectItem key={p.id} value={p.id} className={APP_FILTER_SELECT_ITEM}>
                        {p.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={repSort}
                  onValueChange={(v) => setRepSort(v as RepTableSort)}
                >
                  <SelectTrigger
                    className={cn(APP_FILTER_SELECT_TRIGGER, 'min-w-[10.5rem]')}
                    aria-label="Sort sales reps"
                  >
                    <SelectValue placeholder="Sort" />
                  </SelectTrigger>
                  <SelectContent className={APP_FILTER_SELECT_CONTENT}>
                    {REP_TABLE_SORT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} className={APP_FILTER_SELECT_ITEM}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {/*
                  FLAG — Most improvement sort: roster metrics have no trend delta
                  (drawer loads trend per-rep via skill-analytics only).
                  FLAG — manager/team filter: TeamMember has no manager_id / reports_to;
                  Hatch cohorts are courses (same as program), not managers.
                  FLAG — location filter: team members API does not expose location.
                */}
              </>
            }
            thead={
              <TeamTableHeadRow>
                <TeamTableHeadCell className="w-[24%] text-left">Rep</TeamTableHeadCell>
                <TeamTableHeadCell className="w-[16%] text-left">Status</TeamTableHeadCell>
                <TeamTableHeadCell className="w-[14%] text-left">Training progress</TeamTableHeadCell>
                <TeamTableHeadCell className="w-[12%] text-left" title={AVERAGE_SCORE_TOOLTIP}>
                  Average score
                </TeamTableHeadCell>
                <TeamTableHeadCell className="hidden w-[14%] text-left md:table-cell">
                  Practice activity
                </TeamTableHeadCell>
                <TeamTableHeadCell className="w-[20%] text-right">
                  <span className="sr-only">Actions</span>
                </TeamTableHeadCell>
              </TeamTableHeadRow>
            }
          >
            {displayedReps.length === 0 ? (
              <tr>
                <TeamTableCell colSpan={6} className="py-8 text-center text-sn-sm text-[color:var(--t3)]">
                  No reps match the current search or filters.
                </TeamTableCell>
              </tr>
            ) : (
              repsPagination.slice.map((member) => {
              const colors = avatarColors(member.full_name)
              const rowMetrics = repMetrics[member.id]
              const statusResult = getRepStatus({
                sessionCount: rowMetrics?.sessionCount ?? null,
                averageScore: rowMetrics?.averageScore ?? rowMetrics?.skillScore ?? null,
                lastActiveAt: rowMetrics?.lastActiveAt ?? null,
                enrolledAt: rowMetrics?.enrolledAt ?? null,
                joinedAt: member.joined_at,
                enrollmentStatus: rowMetrics?.enrollmentStatus ?? null,
              })
              const attention = getRepAttentionFlags(
                member.id,
                repMetrics,
                flaggedRepIds,
                member.joined_at,
              )
              const needsCoach = attention.needsAttention
              const averageScore = rowMetrics?.averageScore ?? rowMetrics?.skillScore ?? null
              const sessionCount = rowMetrics?.sessionCount ?? null
              const lastActiveAt = rowMetrics?.lastActiveAt ?? null
              const graduatedAt = rowMetrics?.graduatedAt ?? null
              const lastPracticed = formatLastPracticed(lastActiveAt)
              const certifiedWithoutActivity = hasCertifiedWithoutScoredActivity(
                statusResult.status,
                averageScore,
                sessionCount,
              )
              const trainingProgress = resolveTrainingProgressDisplay({
                status: statusResult.status,
                progressPercent: rowMetrics?.progressPercent ?? null,
                completedModules: rowMetrics?.completedModules ?? null,
                totalModules: rowMetrics?.totalModules ?? null,
              })

              return (
                <tr
                  key={member.id}
                  className={cn(
                    teamTableDataRowClass(),
                    'cursor-pointer',
                  )}
                  // Same profile surface as name click and "View profile"
                  onClick={() => openMemberProfile(member)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      openMemberProfile(member)
                    }
                  }}
                  tabIndex={0}
                  role="link"
                  aria-label={`Open profile for ${member.full_name}`}
                >
                  <TeamTableCell>
                    <div className="flex items-center gap-3">
                      <div
                        className="flex size-9 shrink-0 items-center justify-center rounded-full text-sn-xs font-bold ring-1 ring-[color:var(--line2)]"
                        style={{ background: colors.bg, color: colors.text }}
                      >
                        {memberInitials(member.full_name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          className="truncate text-left text-sn-sm font-semibold text-[color:var(--t1)] hover:text-[color:var(--blue)] hover:underline"
                          onClick={(event) => {
                            event.stopPropagation()
                            openMemberProfile(member)
                          }}
                        >
                          {firstNameFromLabel(member.full_name) || member.full_name}
                        </button>
                        <p className="truncate text-sn-xs text-[color:var(--t3)]">{member.email}</p>
                        {certifiedWithoutActivity ? (
                          <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
                            No scored activity on record
                          </p>
                        ) : (
                          <div className="mt-0.5 space-y-0.5 text-sn-xs text-[color:var(--t3)] md:hidden">
                            <p>{REP_STATUS_LABELS[statusResult.status]}</p>
                            <p>Training {trainingProgress.label}</p>
                            {sessionCount != null && sessionCount > 0 ? (
                              <>
                                <p>
                                  {sessionCount} practice session{sessionCount !== 1 ? 's' : ''}
                                </p>
                                {lastPracticed ? <p>{lastPracticed}</p> : null}
                              </>
                            ) : (
                              <p>No practice yet</p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </TeamTableCell>
                  <TeamTableCell>
                    <span className="text-sn-xs font-medium text-[color:var(--t1)]">
                      {REP_STATUS_LABELS[statusResult.status]}
                    </span>
                  </TeamTableCell>
                  <TeamTableCell>
                    <RepTrainingProgressCell
                      label={trainingProgress.label}
                      disagreesWithCertified={trainingProgress.disagreesWithCertified}
                    />
                  </TeamTableCell>
                  <TeamTableCell>
                    <RepAverageScore
                      score={averageScore}
                      certifiedWithoutActivity={certifiedWithoutActivity}
                      graduatedAt={graduatedAt}
                    />
                  </TeamTableCell>
                  <TeamTableCell className="hidden md:table-cell">
                    <RepActivityCell
                      sessionCount={sessionCount}
                      lastActiveAt={lastActiveAt}
                      certifiedWithoutActivity={certifiedWithoutActivity}
                    />
                  </TeamTableCell>
                  <TeamTableCell className="text-right">
                    <TeamMemberRowActions
                      member={member}
                      actorRole={actorRole}
                      isFlagged={flaggedRepIds.has(member.id)}
                      needsCoaching={needsCoach}
                      onViewProfile={() => openMemberProfile(member)}
                      onViewRankings={onViewRankings ? () => onViewRankings(member.id) : undefined}
                      onAssignTraining={() => openAssignForMember(member)}
                      {...memberCrudProps(member)}
                    />
                  </TeamTableCell>
                </tr>
              )
            })
            )}
          </TeamTablePanel>
        ) : null}

        {showRepsTable && attentionOrAllReps.length === 0 && (rosterFilter === 'reps' || rosterFilter === 'attention') ? (
          <p className="text-sn-sm text-[color:var(--t3)]">
            {rosterFilter === 'attention'
              ? 'No reps currently need attention.'
              : 'No sales reps on this team yet.'}
          </p>
        ) : null}
      </div>

      {/* Modals & drawers — shared profile surface (no dedicated /team/[id] route) */}
      <RepProfileDrawer
        rep={profileRep}
        sessions={sessions}
        deltas={deltas}
        trend={trend}
        courseRecs={courseRecs}
        status={profileStatus}
        managerAction={profileStatus ? managerActionForStatus(profileStatus) : undefined}
        trainingProgress={profileTraining}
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
