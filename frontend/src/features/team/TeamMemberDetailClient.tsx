'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  BarChart3,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Headphones,
  Layers,
  RefreshCw,
  Search,
  UserCog,
  UserPlus,
} from 'lucide-react'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Toast, useToast } from '@/app/(shell)/settings/settings-sections'
import {
  fetchHatchAdminProgress,
  fetchRepDetailedProgress,
  type HatchRepDetailedProgressPayload,
  type HatchRepModuleProgressRow,
  type HatchRepProgressRow,
} from '@/features/hatch-admin/api'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'
import { getTeamMembers, removeMember, updateMemberRole, type TeamMember } from '@/features/settings/api'
import { TeamMemberCrudDialogs } from '@/features/team/TeamMemberCrudDialogs'
import { TeamRosterSummaryStrip, TeamSampleDataPill } from '@/features/team/TeamRosterSummaryStrip'
import { MOCK_TEAM_MEMBERS, USE_MOCK_TEAM_TAB } from '@/features/team/teamTabMock'
import { canManageMember, formatRoleLabel, memberRoleMatches } from '@/features/team/teamMemberUtils'
import { useRepSkillDetail, type RepSkillDetailSession } from '@/hooks/useRepSkillDetail'
import type { AnalyticsPresetDays } from '@/lib/analytics/analyticsDateRange'
import { firstNameFromLabel } from '@/lib/utils/display'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'

type DetailTab = 'progress' | 'assigned' | 'practice'
type AssignmentFilter = 'all' | 'in_progress' | 'completed' | 'overdue'

const DETAIL_TABS: { id: DetailTab; label: string; icon: typeof BarChart3 }[] = [
  { id: 'progress', label: 'Progress', icon: BarChart3 },
  { id: 'assigned', label: 'Assigned training', icon: Layers },
  { id: 'practice', label: 'Practice history', icon: Headphones },
]

function memberInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase()
}

function formatShortDate(iso?: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function formatTimeSpent(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes} min`
  return `${seconds}s`
}

function isCompletedAssignment(row: HatchRepProgressRow): boolean {
  const status = (row.enrollment_status || '').toLowerCase()
  return status === 'completed' || status === 'graduated' || (row.progress_percent ?? 0) >= 100
}

function assignmentStatusLabel(row: HatchRepProgressRow): string {
  return isCompletedAssignment(row) ? 'Completed' : 'In progress'
}

function courseTitleFor(row: HatchRepProgressRow, titles: Map<string, string>): string {
  if (row.course_id && titles.has(row.course_id)) return titles.get(row.course_id)!
  return 'Training program'
}

function assignmentKey(row: HatchRepProgressRow): string {
  return `${row.course_id ?? 'course'}:${row.enrolled_at}`
}

function detailMatchesRow(row: HatchRepProgressRow, detail: HatchRepDetailedProgressPayload | null): boolean {
  if (!detail) return false
  const sameStatus = (row.enrollment_status || '').toLowerCase() === (detail.enrollment_status || '').toLowerCase()
  const sameCounts =
    row.completed_modules === detail.completed_modules && row.total_modules === detail.total_modules
  const sameDay = (row.enrolled_at || '').slice(0, 10) === (detail.enrolled_at || '').slice(0, 10)
  return sameStatus && sameCounts && sameDay
}

function moduleIsDone(module: HatchRepModuleProgressRow): boolean {
  return (module.status || '').toLowerCase() === 'completed'
}

function scoreTone(score: number): string {
  if (score >= 80) {
    return 'bg-[color:color-mix(in_oklab,var(--g)_16%,var(--s1))] text-[color:var(--g)]'
  }
  if (score >= 60) {
    return 'bg-[color:color-mix(in_oklab,var(--a)_18%,var(--s1))] text-[color:var(--a)]'
  }
  return 'bg-[color:var(--s3)] text-[color:var(--t1)]'
}

function lastPracticeLabel(sessions: RepSkillDetailSession[]): string | null {
  const raw = sessions[0]?.date
  if (!raw || raw === '—') return null
  const parsed = Date.parse(raw)
  if (Number.isNaN(parsed)) return raw
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const day = new Date(parsed)
  day.setHours(0, 0, 0, 0)
  const diff = Math.round((today.getTime() - day.getTime()) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff > 1 && diff < 14) return `${diff} days ago`
  return raw
}

const outlineButtonClass =
  'inline-flex items-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2 text-sn-sm font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40'

const solidButtonClass =
  'inline-flex items-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-3.5 py-2 text-sn-sm font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40'

const tabClass = (selected: boolean) =>
  cn(
    'inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sn-sm font-semibold transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
    selected
      ? 'bg-[color:var(--blue)] text-white'
      : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
  )

export function TeamMemberDetailClient({ userId }: { userId: string }) {
  const router = useRouter()
  const { toast, show: showToast } = useToast()
  const actorRole = useAuthStore((s) => s.role)
  const initialized = useAuthStore((s) => s.initialized)

  const [tab, setTab] = useState<DetailTab>('assigned')
  const [member, setMember] = useState<TeamMember | null>(null)
  const [memberLoading, setMemberLoading] = useState(true)
  const [memberMissing, setMemberMissing] = useState(false)
  const [rows, setRows] = useState<HatchRepProgressRow[]>([])
  const [detail, setDetail] = useState<HatchRepDetailedProgressPayload | null>(null)
  const [assignLoading, setAssignLoading] = useState(true)
  const [courseOptions, setCourseOptions] = useState<{ id: string; title: string }[]>([])
  const [assignmentFilter, setAssignmentFilter] = useState<AssignmentFilter>('all')
  const [assignmentQuery, setAssignmentQuery] = useState('')
  const [selectedAssignmentKey, setSelectedAssignmentKey] = useState<string | null>(null)
  const [rangeDays, setRangeDays] = useState<AnalyticsPresetDays>(30)
  const [sessionQuery, setSessionQuery] = useState('')
  const [selectedSessionIndex, setSelectedSessionIndex] = useState(0)
  const [feedbackPane, setFeedbackPane] = useState<'feedback' | 'transcript'>('feedback')
  const [assignOpen, setAssignOpen] = useState(false)
  const [assignCourseId, setAssignCourseId] = useState<string | undefined>(undefined)
  const [roleTarget, setRoleTarget] = useState<TeamMember | null>(null)
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null)
  const [pendingRole, setPendingRole] = useState<'rep' | 'admin'>('rep')
  const [saving, setSaving] = useState(false)

  const practiceRange = useMemo(
    () => ({ mode: 'preset' as const, days: rangeDays }),
    [rangeDays],
  )
  const { sessions, deltas, trend, courseRecs, loading: sessionsLoading } = useRepSkillDetail(
    userId || null,
    practiceRange,
  )

  useEffect(() => {
    if (!initialized) return
    if (actorRole === 'salesrep') router.replace('/team')
  }, [actorRole, initialized, router])

  const loadMember = useCallback(async () => {
    setMemberLoading(true)
    const { data, error } = await getTeamMembers()
    let found = data?.members.find((row) => row.id === userId) ?? null
    if (!found && USE_MOCK_TEAM_TAB) {
      found = MOCK_TEAM_MEMBERS.find((row) => row.id === userId) ?? null
    }
    if (error && !found) showToast(error, 'error')
    setMember(found)
    setMemberMissing(!found)
    setMemberLoading(false)
  }, [showToast, userId])

  const loadAssignments = useCallback(async () => {
    if (!userId || USE_MOCK_TEAM_TAB) {
      setRows([])
      setDetail(null)
      setAssignLoading(false)
      return
    }
    setAssignLoading(true)
    const [progressRes, detailRes] = await Promise.all([
      fetchHatchAdminProgress(),
      fetchRepDetailedProgress(userId),
    ])
    const mine = (progressRes.data?.reps ?? []).filter((row) => row.user_id === userId)
    setRows(mine)
    setDetail(detailRes.data ?? null)
    setAssignLoading(false)
  }, [userId])

  useEffect(() => {
    void loadMember()
  }, [loadMember])

  useEffect(() => {
    void loadAssignments()
  }, [loadAssignments])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const courses = await fetchHatchCoursesForLibrary()
      if (cancelled) return
      setCourseOptions(
        courses.filter((course) => course.status !== 'archived').map((course) => ({ id: course.id, title: course.title })),
      )
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const titles = useMemo(() => new Map(courseOptions.map((course) => [course.id, course.title])), [courseOptions])

  const completedCount = rows.filter(isCompletedAssignment).length
  const inProgressCount = rows.length - completedCount
  // Hatch enrollment rows do not include a due date.
  const overdueCount = 0

  const visibleRows = useMemo(() => {
    const query = assignmentQuery.trim().toLowerCase()
    return rows.filter((row) => {
      if (assignmentFilter === 'completed' && !isCompletedAssignment(row)) return false
      if (assignmentFilter === 'in_progress' && isCompletedAssignment(row)) return false
      if (assignmentFilter === 'overdue') return false
      if (!query) return true
      return courseTitleFor(row, titles).toLowerCase().includes(query)
    })
  }, [assignmentFilter, assignmentQuery, rows, titles])

  const checklistKey = useMemo(() => {
    if (!detail || rows.length === 0) return null
    if (rows.length === 1) return assignmentKey(rows[0]!)
    const matches = rows.filter((row) => detailMatchesRow(row, detail))
    return matches.length === 1 ? assignmentKey(matches[0]!) : null
  }, [detail, rows])

  useEffect(() => {
    if (visibleRows.length === 0) {
      setSelectedAssignmentKey(null)
      return
    }
    setSelectedAssignmentKey((current) => {
      if (current && visibleRows.some((row) => assignmentKey(row) === current)) return current
      const preferred = visibleRows.find((row) => !isCompletedAssignment(row)) ?? visibleRows[0]!
      return assignmentKey(preferred)
    })
  }, [visibleRows])

  const selectedAssignment = visibleRows.find((row) => assignmentKey(row) === selectedAssignmentKey) ?? null

  const filteredSessions = useMemo(() => {
    const query = sessionQuery.trim().toLowerCase()
    if (!query) return sessions
    return sessions.filter((session) => session.name.toLowerCase().includes(query))
  }, [sessionQuery, sessions])

  useEffect(() => {
    setSelectedSessionIndex(0)
  }, [filteredSessions])

  const selectedSession = filteredSessions[selectedSessionIndex] ?? null
  const firstName = firstNameFromLabel(member?.full_name) || member?.full_name || 'This member'

  const openAssign = useCallback(
    (courseId?: string) => {
      if (courseOptions.length === 0) {
        showToast('Create a Hatch course in the Library before assigning.', 'error')
        return
      }
      setAssignCourseId(courseId)
      setAssignOpen(true)
    },
    [courseOptions.length, showToast],
  )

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
    void loadMember()
  }, [loadMember, pendingRole, roleTarget, showToast])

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
    router.push('/team')
  }, [removeTarget, router, showToast])

  if (!initialized || memberLoading || actorRole === 'salesrep') {
    return (
      <div className="mx-auto w-full max-w-none space-y-4 px-4 py-6 sm:px-7" aria-busy>
        <div className="h-4 w-40 rounded sn-skeleton" />
        <div className="h-16 w-full max-w-xl rounded-[14px] sn-skeleton" />
        <div className="h-24 rounded-[14px] sn-skeleton" />
      </div>
    )
  }

  if (memberMissing || !member) {
    return (
      <div className="mx-auto w-full max-w-none px-4 py-10 sm:px-7">
        <p className="text-sn-sm text-[color:var(--t2)]">This teammate is not on your roster.</p>
        <Link href="/team" className="mt-3 inline-flex text-sn-sm font-semibold text-[color:var(--blue)] hover:underline">
          Back to My Team
        </Link>
        <Toast toast={toast} />
      </div>
    )
  }

  const canManage = canManageMember(actorRole, member)
  const improved = Object.entries(deltas).filter(([, value]) => value > 0)
  const dropped = Object.entries(deltas).filter(([, value]) => value < 0)

  return (
    <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
      <div className="mx-auto w-full min-w-0 max-w-none space-y-5 px-4 pb-10 pt-5 sm:px-7">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sn-xs text-[color:var(--t3)]">
          <Link href="/team" className="font-medium text-[color:var(--t2)] hover:text-[color:var(--blue)]">
            My Team
          </Link>
          <ChevronRight className="size-3.5" aria-hidden />
          <span className="truncate text-[color:var(--t1)]">{member.full_name}</span>
        </nav>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex size-12 shrink-0 items-center justify-center rounded-full text-sn-sm font-bold ring-1 ring-[color:var(--line2)]"
              style={{ background: 'color-mix(in oklab, var(--blue) 15%, var(--s3))', color: 'var(--blue)' }}
            >
              {memberInitials(member.full_name)}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-[length:var(--text-xl)] font-semibold leading-tight text-[color:var(--t1)]">
                  {member.full_name}
                </h1>
                <TeamSampleDataPill />
              </div>
              <p className="mt-0.5 truncate text-sn-sm text-[color:var(--t2)]">
                {formatRoleLabel(member.role)} · {member.email}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManage ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className={outlineButtonClass}>
                    <UserCog className="size-4" aria-hidden />
                    Manage member
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 border-[color:var(--line2)] bg-[color:var(--s2)]">
                  <DropdownMenuItem
                    className="text-sn-sm"
                    onClick={() => {
                      setRoleTarget(member)
                      setPendingRole(memberRoleMatches(member.role, 'admin') ? 'admin' : 'rep')
                    }}
                  >
                    Change role
                  </DropdownMenuItem>
                  <DropdownMenuItem className="text-sn-sm text-[#ff6b6b]" onClick={() => setRemoveTarget(member)}>
                    Remove from team
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            <button type="button" className={solidButtonClass} onClick={() => openAssign()}>
              <UserPlus className="size-4" aria-hidden />
              Assign training
            </button>
          </div>
        </div>

        <div role="tablist" aria-label="Member" className="flex flex-wrap items-center gap-1">
          {DETAIL_TABS.map((item) => {
            const Icon = item.icon
            const selected = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={tabClass(selected)}
                onClick={() => setTab(item.id)}
              >
                <Icon className="size-4" aria-hidden />
                {item.label}
              </button>
            )
          })}
        </div>

        {tab === 'progress' ? (
          <section className="space-y-4" aria-label="Progress">
            <div>
              <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Progress</h2>
              <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
                Training and skill change for {firstName}. Figures come from Hatch progress and scored practice.
              </p>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
                <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">Training</p>
                {assignLoading ? (
                  <div className="mt-3 h-16 rounded-lg sn-skeleton" />
                ) : detail ? (
                  <div className="mt-3 space-y-2">
                    <p className="text-[length:var(--text-xl)] font-semibold tabular-nums text-[color:var(--t1)]">
                      {Math.round(detail.progress_percent)}%
                    </p>
                    <p className="text-sn-sm text-[color:var(--t2)]">
                      {detail.completed_modules} of {detail.total_modules} modules complete
                    </p>
                    {formatTimeSpent(detail.total_time_spent_seconds) ? (
                      <p className="text-sn-xs text-[color:var(--t3)]">
                        Time in modules: {formatTimeSpent(detail.total_time_spent_seconds)}
                      </p>
                    ) : (
                      <p className="text-sn-xs text-[color:var(--t3)]">No module time recorded yet.</p>
                    )}
                  </div>
                ) : (
                  <p className="mt-3 text-sn-sm text-[color:var(--t2)]">No Hatch enrollment is on record yet.</p>
                )}
              </div>
              <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
                <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  Skill change this period
                </p>
                {sessionsLoading ? (
                  <div className="mt-3 h-16 rounded-lg sn-skeleton" />
                ) : (
                  <div className="mt-3 space-y-2">
                    <p className="text-[length:var(--text-xl)] font-semibold tabular-nums text-[color:var(--t1)]">
                      {trend > 0 ? `+${trend}` : trend}
                    </p>
                    <p className="text-sn-sm text-[color:var(--t2)]">
                      Average skill points versus the prior period. This is not a single-session score.
                    </p>
                  </div>
                )}
              </div>
            </div>
            {!sessionsLoading && (improved.length > 0 || dropped.length > 0) ? (
              <ul className="divide-y divide-[color:var(--line2)] overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)]">
                {[...improved, ...dropped].map(([name, value]) => (
                  <li key={name} className="flex items-center justify-between gap-3 px-5 py-3 text-sn-sm">
                    <span className="text-[color:var(--t1)]">{name}</span>
                    <span
                      className={cn(
                        'font-semibold tabular-nums',
                        value > 0 ? 'text-[color:var(--g)]' : 'text-[color:var(--a)]',
                      )}
                    >
                      {value > 0 ? `+${value}` : value}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {courseRecs.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">Suggested focus</h3>
                {courseRecs.map((rec) => (
                  <div
                    key={`${rec.course_id}-${rec.title}`}
                    className="flex items-center justify-between gap-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sn-sm font-semibold text-[color:var(--t1)]">{rec.title}</p>
                      <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">{rec.reason}</p>
                    </div>
                    <button type="button" className={outlineButtonClass} onClick={() => openAssign(rec.course_id || undefined)}>
                      Assign
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {tab === 'assigned' ? (
          <section className="space-y-4" aria-label="Assigned training">
            <div>
              <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Assigned training</h2>
              <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
                See what {firstName} has completed and what comes next.
              </p>
            </div>
            {assignLoading ? (
              <div className="h-[72px] rounded-[14px] sn-skeleton" />
            ) : (
              <TeamRosterSummaryStrip
                ariaLabel="Assignment summary"
                labelPlacement="stacked"
                activeId={assignmentFilter === 'all' ? 'assigned' : assignmentFilter}
                onSelect={(id) => setAssignmentFilter(id === 'assigned' ? 'all' : (id as AssignmentFilter))}
                cells={[
                  {
                    id: 'assigned',
                    value: rows.length,
                    label: 'assigned',
                    icon: Layers,
                    iconShellClassName: WORKSPACE_KPI_ICON_SHELL.blue,
                    motionDelayMs: 70,
                  },
                  {
                    id: 'completed',
                    value: completedCount,
                    label: 'completed',
                    icon: CheckCircle2,
                    iconShellClassName: WORKSPACE_KPI_ICON_SHELL.emerald,
                    motionDelayMs: 120,
                  },
                  {
                    id: 'in_progress',
                    value: inProgressCount,
                    label: 'in progress',
                    icon: RefreshCw,
                    iconShellClassName: WORKSPACE_KPI_ICON_SHELL.sky,
                    motionDelayMs: 170,
                  },
                  {
                    id: 'overdue',
                    value: overdueCount,
                    label: 'overdue',
                    caption: 'No due dates',
                    icon: Clock,
                    iconShellClassName: WORKSPACE_KPI_ICON_SHELL.orange,
                    motionDelayMs: 220,
                  },
                ]}
              />
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['all', `All ${rows.length}`],
                    ['in_progress', `In progress ${inProgressCount}`],
                    ['completed', `Completed ${completedCount}`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setAssignmentFilter(id)}
                    className={cn(
                      'rounded-full px-3 py-1.5 text-sn-xs font-semibold transition-colors',
                      assignmentFilter === id
                        ? 'bg-[color:var(--blue)] text-white'
                        : 'border border-[color:var(--line2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" />
                <input
                  type="search"
                  value={assignmentQuery}
                  onChange={(event) => setAssignmentQuery(event.target.value)}
                  placeholder="Search training"
                  aria-label="Search training"
                  className="h-9 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-3 text-sn-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/30"
                />
              </div>
            </div>

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="space-y-4">
                {assignLoading ? (
                  <div className="h-40 rounded-[14px] sn-skeleton" />
                ) : visibleRows.length === 0 ? (
                  <p className="rounded-[14px] border border-dashed border-[color:var(--line2)] px-5 py-8 text-sn-sm text-[color:var(--t3)]">
                    {assignmentFilter === 'overdue'
                      ? 'No assignments are overdue. These enrollments do not have due dates.'
                      : rows.length === 0
                        ? 'No training is assigned yet.'
                        : 'No training matches this filter.'}
                  </p>
                ) : (
                  <AssignmentGroup
                    title={
                      assignmentFilter === 'completed'
                        ? 'Completed'
                        : assignmentFilter === 'in_progress'
                          ? 'In progress'
                          : assignmentFilter === 'overdue'
                            ? 'Overdue'
                            : 'Assignments'
                    }
                    rows={visibleRows}
                    titles={titles}
                    selectedKey={selectedAssignmentKey}
                    onSelect={setSelectedAssignmentKey}
                  />
                )}
              </div>
              <AssignmentDetail
                row={selectedAssignment}
                titles={titles}
                modules={selectedAssignment && assignmentKey(selectedAssignment) === checklistKey ? detail?.modules ?? [] : []}
                showChecklist={Boolean(selectedAssignment && assignmentKey(selectedAssignment) === checklistKey)}
              />
            </div>
          </section>
        ) : null}

        {tab === 'practice' ? (
          <PracticeHistory
            firstName={firstName}
            rangeDays={rangeDays}
            onRangeDays={setRangeDays}
            query={sessionQuery}
            onQuery={setSessionQuery}
            loading={sessionsLoading}
            sessions={filteredSessions}
            selectedIndex={selectedSessionIndex}
            onSelect={setSelectedSessionIndex}
            selected={selectedSession}
            pane={feedbackPane}
            onPane={setFeedbackPane}
            improved={improved}
            dropped={dropped}
            courseRecs={courseRecs}
            lastPractice={lastPracticeLabel(sessions)}
            scoredCount={sessions.length}
          />
        ) : null}
      </div>

      {assignOpen && courseOptions.length > 0 ? (
        <HatchCourseEnrollModal
          courseId={assignCourseId ?? courseOptions[0]!.id}
          courseTitle={
            courseOptions.find((course) => course.id === (assignCourseId ?? courseOptions[0]!.id))?.title ??
            'Training program'
          }
          courseOptions={courseOptions}
          initialCourseId={assignCourseId}
          initialProfileIds={[member.id]}
          onClose={() => setAssignOpen(false)}
          onEnrolled={() => {
            showToast(`Assignment updated for ${member.full_name}.`, 'success')
            setAssignOpen(false)
            void loadAssignments()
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
      <Toast toast={toast} />
    </div>
  )
}

function AssignmentGroup({
  title,
  rows,
  titles,
  selectedKey,
  onSelect,
}: {
  title: string
  rows: HatchRepProgressRow[]
  titles: Map<string, string>
  selectedKey: string | null
  onSelect: (key: string) => void
}) {
  return (
    <div className="overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)]">
      <div className="border-b border-[color:var(--line2)] px-5 py-3">
        <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">{title}</h3>
      </div>
      <ul>
        {rows.map((row) => {
          const key = assignmentKey(row)
          const selected = key === selectedKey
          const percent = Math.max(0, Math.min(100, Math.round(row.progress_percent ?? 0)))
          const assignedOn = formatShortDate(row.enrolled_at)
          return (
            <li key={key} className="border-b border-[color:var(--line2)] last:border-b-0">
              <button
                type="button"
                onClick={() => onSelect(key)}
                className={cn(
                  'flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-[color:var(--s3)]/50',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)]/40',
                  selected && 'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))]',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sn-sm font-semibold text-[color:var(--t1)]">
                    {courseTitleFor(row, titles)}
                  </span>
                  <span className="mt-0.5 block text-sn-xs text-[color:var(--t3)]">
                    {row.completed_modules} of {row.total_modules} modules
                    {assignedOn ? ` · Assigned ${assignedOn}` : ''}
                  </span>
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
                    <span className="block h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${percent}%` }} />
                  </span>
                </span>
                <span className="shrink-0 text-sn-xs font-semibold text-[color:var(--t2)]">
                  {assignmentStatusLabel(row)}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function AssignmentDetail({
  row,
  titles,
  modules,
  showChecklist,
}: {
  row: HatchRepProgressRow | null
  titles: Map<string, string>
  modules: HatchRepModuleProgressRow[]
  showChecklist: boolean
}) {
  if (!row) {
    return (
      <aside className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 text-sn-sm text-[color:var(--t3)]">
        Select a training assignment to see its progress.
      </aside>
    )
  }
  const assignedOn = formatShortDate(row.enrolled_at)
  return (
    <aside className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 lg:sticky lg:top-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sn-base font-semibold text-[color:var(--t1)]">{courseTitleFor(row, titles)}</h3>
        <span className="shrink-0 rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--blue)]">
          {assignmentStatusLabel(row)}
        </span>
      </div>
      <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
        {assignedOn ? `Assigned ${assignedOn}` : 'Assignment date unavailable'}
        {' · No due date'}
      </p>
      <p className="mt-4 text-sn-sm font-semibold text-[color:var(--t1)]">Completion requirements</p>
      {showChecklist && modules.length > 0 ? (
        <ul className="mt-3 space-y-2.5">
          {modules.map((module) => {
            const done = moduleIsDone(module)
            return (
              <li key={module.module_id} className="space-y-1">
                <div className="flex items-start gap-2 text-sn-sm text-[color:var(--t1)]">
                  {done ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--g)]" aria-hidden />
                  ) : (
                    <Circle className="mt-0.5 size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                  )}
                  <span>{module.module_title}</span>
                </div>
                {module.end_of_module_voice_enabled ? (
                  <p className="pl-6 text-sn-xs text-[color:var(--t3)]">
                    Voice practice {module.voice_practice_passed ? 'passed' : 'not passed yet'}
                  </p>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sn-sm text-[color:var(--t2)]">
          {row.completed_modules} of {row.total_modules} modules complete. A module checklist is available for the
          primary enrollment only.
        </p>
      )}
      <p className="mt-4 text-sn-xs text-[color:var(--t3)]">
        {row.completed_modules} of {row.total_modules} modules complete
      </p>
    </aside>
  )
}

function PracticeHistory({
  firstName,
  rangeDays,
  onRangeDays,
  query,
  onQuery,
  loading,
  sessions,
  selectedIndex,
  onSelect,
  selected,
  pane,
  onPane,
  improved,
  dropped,
  courseRecs,
  lastPractice,
  scoredCount,
}: {
  firstName: string
  rangeDays: AnalyticsPresetDays
  onRangeDays: (days: AnalyticsPresetDays) => void
  query: string
  onQuery: (value: string) => void
  loading: boolean
  sessions: RepSkillDetailSession[]
  selectedIndex: number
  onSelect: (index: number) => void
  selected: RepSkillDetailSession | null
  pane: 'feedback' | 'transcript'
  onPane: (pane: 'feedback' | 'transcript') => void
  improved: [string, number][]
  dropped: [string, number][]
  courseRecs: { title: string; reason: string; course_id: string }[]
  lastPractice: string | null
  scoredCount: number
}) {
  return (
    <section className="space-y-4" aria-label="Practice history">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Practice history</h2>
          <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
            Review {firstName}&apos;s scored practice. This feed has a score and a date, not a recording.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="practice-range">
            Practice range
          </label>
          <select
            id="practice-range"
            value={rangeDays === 1 ? 30 : rangeDays}
            onChange={(event) => onRangeDays(Number(event.target.value) as AnalyticsPresetDays)}
            className="h-9 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm text-[color:var(--t1)]"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" />
            <input
              type="search"
              value={query}
              onChange={(event) => onQuery(event.target.value)}
              placeholder="Search scenarios"
              aria-label="Search scenarios"
              className="h-9 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-3 text-sn-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/30"
            />
          </div>
        </div>
      </div>
      <p className="text-sn-xs text-[color:var(--t3)]">
        {scoredCount} scored session{scoredCount === 1 ? '' : 's'}
        {lastPractice ? ` · Last practice ${lastPractice}` : ''}
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)]">
          {loading ? (
            <div className="h-40 sn-skeleton" />
          ) : sessions.length === 0 ? (
            <p className="px-5 py-8 text-sn-sm text-[color:var(--t3)]">No scored practice in this range.</p>
          ) : (
            <ul>
              {sessions.map((session, index) => {
                const selectedRow = index === selectedIndex
                return (
                  <li key={`${session.name}-${session.date}-${index}`} className="border-b border-[color:var(--line2)] last:border-b-0">
                    <button
                      type="button"
                      onClick={() => onSelect(index)}
                      className={cn(
                        'flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-[color:var(--s3)]/50',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)]/40',
                        selectedRow && 'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))]',
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sn-sm font-semibold text-[color:var(--t1)]">{session.name}</span>
                        <span className="mt-0.5 block text-sn-xs text-[color:var(--t3)]">{session.date}</span>
                      </span>
                      <span className={cn('rounded-full px-2.5 py-1 text-sn-xs font-bold tabular-nums', scoreTone(session.score))}>
                        {session.score}/100
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <aside className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 lg:sticky lg:top-4">
          {selected ? (
            <>
              <h3 className="text-sn-base font-semibold text-[color:var(--t1)]">{selected.name}</h3>
              <p className="mt-1 text-sn-xs text-[color:var(--t3)]">{selected.date}</p>
              <div className={cn('mt-4 rounded-[12px] px-4 py-5 text-center', scoreTone(selected.score))}>
                <p className="text-[length:var(--text-xl)] font-semibold tabular-nums">{selected.score}/100</p>
                <p className="mt-1 text-sn-xs font-medium">Session score</p>
              </div>
              <div className="mt-4 flex gap-1" role="tablist" aria-label="Session detail">
                <button type="button" className={tabClass(pane === 'feedback')} onClick={() => onPane('feedback')}>
                  Feedback
                </button>
                <button type="button" className={tabClass(pane === 'transcript')} onClick={() => onPane('transcript')}>
                  Transcript
                </button>
              </div>
              {pane === 'transcript' ? (
                <p className="mt-4 text-sn-sm text-[color:var(--t2)]">
                  This practice history does not include a transcript or a recording.
                </p>
              ) : (
                <div className="mt-4 space-y-3 text-sn-sm text-[color:var(--t2)]">
                  <p>Per-session coaching notes are not stored on this list.</p>
                  {improved.length > 0 ? (
                    <div>
                      <p className="font-semibold text-[color:var(--t1)]">Up this period</p>
                      <ul className="mt-1 space-y-1">
                        {improved.map(([name, value]) => (
                          <li key={name}>
                            {name} <span className="tabular-nums text-[color:var(--g)]">+{value}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {dropped.length > 0 ? (
                    <div>
                      <p className="font-semibold text-[color:var(--t1)]">Down this period</p>
                      <ul className="mt-1 space-y-1">
                        {dropped.map(([name, value]) => (
                          <li key={name}>
                            {name} <span className="tabular-nums text-[color:var(--a)]">{value}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {courseRecs[0] ? (
                    <p>
                      Suggested focus: {courseRecs[0].title}. {courseRecs[0].reason}
                    </p>
                  ) : null}
                </div>
              )}
            </>
          ) : (
            <p className="text-sn-sm text-[color:var(--t3)]">Select a session to see its score.</p>
          )}
        </aside>
      </div>
    </section>
  )
}
