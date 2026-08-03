/**
 * Client-side search / filter / sort for the Team sales-rep table.
 * Pagination is client-side (useTeamTablePagination) , no server-side roster paging.
 */

import type { TeamMember } from '@/features/settings/api'
import type { RepStatus } from '@/features/team/getRepStatus'
import { getRepStatus } from '@/features/team/getRepStatus'
import type { TeamTrainingProgressStage } from '@/features/team/teamTrainingProgress'
import { teamTrainingProgressStageFromRepStatus } from '@/features/team/teamTrainingProgress'
import type { RepRowMetrics } from '@/features/team/useTeamRepMetrics'

export type RepTableStatusFilter = 'all' | RepStatus

export type RepTableSort =
  | 'default'
  | 'lowest_score'
  | 'least_recent'
  | 'most_practice'
// FLAG: 'most_improvement' needs a roster-level trend field.
// Per-rep trend exists only via GET .../skill-analytics (opened in the drawer) , 
// do not N+1 that endpoint to sort the table.

export const REP_TABLE_SORT_OPTIONS: { value: RepTableSort; label: string }[] = [
  { value: 'default', label: 'Default order' },
  { value: 'lowest_score', label: 'Lowest score' },
  { value: 'least_recent', label: 'Least recent activity' },
  { value: 'most_practice', label: 'Most practice' },
]

export function matchesRepSearch(member: TeamMember, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return (
    member.full_name.toLowerCase().includes(q) ||
    member.email.toLowerCase().includes(q)
  )
}

export function resolveMemberRepStatus(
  member: TeamMember,
  metrics: Record<string, RepRowMetrics>,
): RepStatus {
  const m = metrics[member.id]
  return getRepStatus({
    sessionCount: m?.sessionCount ?? null,
    averageScore: m?.averageScore ?? m?.skillScore ?? null,
    lastActiveAt: m?.lastActiveAt ?? null,
    enrolledAt: m?.enrolledAt ?? null,
    joinedAt: member.joined_at,
    enrollmentStatus: m?.enrollmentStatus ?? null,
  }).status
}

export function resolveMemberTrainingProgressStage(
  member: TeamMember,
  metrics: Record<string, RepRowMetrics>,
): TeamTrainingProgressStage {
  const m = metrics[member.id]
  const input = {
    sessionCount: m?.sessionCount ?? null,
    averageScore: m?.averageScore ?? m?.skillScore ?? null,
  }
  return teamTrainingProgressStageFromRepStatus(resolveMemberRepStatus(member, metrics), input)
}

export function filterAndSortReps(input: {
  reps: TeamMember[]
  metrics: Record<string, RepRowMetrics>
  search: string
  statusFilter: RepTableStatusFilter
  /** Dashboard deep-link: filters to a 4-stage progress bucket (overrides statusFilter when set). */
  progressFilter?: TeamTrainingProgressStage | 'all'
  programFilter: string // 'all' | 'none' | courseId
  sort: RepTableSort
}): TeamMember[] {
  let next = input.reps.filter((m) => matchesRepSearch(m, input.search))

  const progress = input.progressFilter ?? 'all'
  if (progress !== 'all') {
    next = next.filter(
      (m) => resolveMemberTrainingProgressStage(m, input.metrics) === progress,
    )
  } else if (input.statusFilter !== 'all') {
    next = next.filter(
      (m) => resolveMemberRepStatus(m, input.metrics) === input.statusFilter,
    )
  }

  if (input.programFilter === 'none') {
    next = next.filter((m) => !input.metrics[m.id]?.courseId)
  } else if (input.programFilter !== 'all') {
    next = next.filter((m) => input.metrics[m.id]?.courseId === input.programFilter)
  }

  if (input.sort === 'default') return next

  const scored = [...next]
  scored.sort((a, b) => {
    const ma = input.metrics[a.id]
    const mb = input.metrics[b.id]
    if (input.sort === 'lowest_score') {
      const sa = ma?.averageScore ?? ma?.skillScore
      const sb = mb?.averageScore ?? mb?.skillScore
      // Null scores sort last
      if (sa == null && sb == null) return a.full_name.localeCompare(b.full_name)
      if (sa == null) return 1
      if (sb == null) return -1
      if (sa !== sb) return sa - sb
      return a.full_name.localeCompare(b.full_name)
    }
    if (input.sort === 'least_recent') {
      // Epoch 0 for never practiced so they surface first as least recent
      const ta = ma?.lastActiveAt ? new Date(ma.lastActiveAt).getTime() : 0
      const tb = mb?.lastActiveAt ? new Date(mb.lastActiveAt).getTime() : 0
      if (ta !== tb) return ta - tb
      return a.full_name.localeCompare(b.full_name)
    }
    // most_practice
    const ca = ma?.sessionCount ?? 0
    const cb = mb?.sessionCount ?? 0
    if (ca !== cb) return cb - ca
    return a.full_name.localeCompare(b.full_name)
  })
  return scored
}

export function collectProgramFilterOptions(
  metrics: Record<string, RepRowMetrics>,
  courseTitles: { id: string; title: string }[],
): { id: string; title: string }[] {
  const titleById = new Map(courseTitles.map((c) => [c.id, c.title]))
  const ids = new Set<string>()
  for (const m of Object.values(metrics)) {
    if (m.courseId) ids.add(m.courseId)
  }
  return [...ids]
    .map((id) => ({ id, title: titleById.get(id) ?? 'Assigned program' }))
    .sort((a, b) => a.title.localeCompare(b.title))
}
