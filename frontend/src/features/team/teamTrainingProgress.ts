/**
 * Dashboard "Team training progress" stages — derived from {@link getRepStatus}
 * (not session-count buckets). Maps Team roster statuses into four manager-facing cards.
 */

import type { HatchRepProgressRow } from '@/features/hatch-admin/api'
import type {
  CommandCenterResponse,
  RepDetail,
  SkillRadarDimension,
  SkillRadarRepSeries,
} from '@/features/hatch-admin/types/commandCenterTypes'
import { SKILL_RADAR_DIMENSIONS } from '@/features/hatch-admin/types/commandCenterTypes'
import {
  getRepStatus,
  type RepStatus,
  type RepStatusInput,
} from '@/features/team/getRepStatus'

export type TeamTrainingProgressStage =
  | 'getting_started'
  | 'developing'
  | 'ready_to_certify'
  | 'certified'

export const TEAM_TRAINING_PROGRESS_STAGES: TeamTrainingProgressStage[] = [
  'getting_started',
  'developing',
  'ready_to_certify',
  'certified',
]

export const TEAM_TRAINING_PROGRESS_LABELS: Record<TeamTrainingProgressStage, string> = {
  getting_started: 'Getting started',
  developing: 'Developing',
  ready_to_certify: 'Ready to certify',
  certified: 'Certified',
}

/**
 * Score bar for “Ready to certify” on the dashboard (separate from coaching).
 *
 * Product signals (do not collapse into {@link TEAM_COACHING_SCORE_THRESHOLD}=60):
 * - Hatch module / voice certification `passingScore` defaults to **65**
 *   (`block_registry`, company-DNA / role-impact / new-hire lesson generators).
 * - Other pass bars exist (arena 75, hatch_config.min_passing_score default 80,
 *   call_integration 70) — 65 is the most consistent module-certification default.
 *
 * Coaching “needs attention” stays at 60; certification readiness is intentionally higher.
 */
export const TEAM_CERTIFICATION_SCORE_THRESHOLD = 65

/**
 * Map a Team-page {@link RepStatus} into a dashboard progress stage.
 *
 * FLAG — naming collision: "Getting started" / "Certified" labels match getRepStatus(),
 * but stages are buckets of multiple statuses. Logic is derived from getRepStatus output,
 * then Ready vs Developing further splits `on_track` by {@link TEAM_CERTIFICATION_SCORE_THRESHOLD}.
 */
export function teamTrainingProgressStageFromRepStatus(
  status: RepStatus,
  input: Pick<RepStatusInput, 'sessionCount' | 'averageScore'>,
): TeamTrainingProgressStage {
  if (status === 'certified') return 'certified'

  if (status === 'on_track') {
    const score = input.averageScore
    if (score != null && score >= TEAM_CERTIFICATION_SCORE_THRESHOLD) {
      return 'ready_to_certify'
    }
    // Active practice but below cert bar, or practiced without a measured score yet
    return 'developing'
  }

  if (status === 'needs_coaching' || status === 'overdue') return 'developing'
  if (status === 'inactive') {
    const practiced =
      (input.sessionCount ?? 0) > 0 ||
      (input.averageScore != null && input.averageScore > 0)
    return practiced ? 'developing' : 'getting_started'
  }
  // getting_started | not_started
  return 'getting_started'
}

export function parseTeamTrainingProgressStage(
  raw: string | null | undefined,
): TeamTrainingProgressStage | null {
  if (!raw) return null
  return (TEAM_TRAINING_PROGRESS_STAGES as string[]).includes(raw)
    ? (raw as TeamTrainingProgressStage)
    : null
}

/** Deep-link into Team Members tab filtered to this progress stage. */
export function teamTrainingProgressHref(stage: TeamTrainingProgressStage): string {
  return `/team?tab=team&progress=${encodeURIComponent(stage)}`
}

export type TrainingProgressRep = {
  userId: string
  name: string
  initials: string
  status: RepStatus
  stage: TeamTrainingProgressStage
  sessionCount: number
  averageScore: number | null
  lastActiveAt: string | null
}

function dimAverage(dimensions: Record<SkillRadarDimension, number> | undefined): number | null {
  if (!dimensions) return null
  const vals = SKILL_RADAR_DIMENSIONS.map((d) => dimensions[d])
  if (!vals.some((v) => typeof v === 'number' && v > 0)) return null
  return Math.round(vals.reduce((s, v) => s + v, 0) / vals.length)
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase()
}

/**
 * Build per-rep status inputs from Hatch progress + command-center rows, then stage via getRepStatus.
 */
export function buildTrainingProgressReps(
  enrolledProgress: readonly HatchRepProgressRow[] | undefined,
  cc: CommandCenterResponse,
): TrainingProgressRep[] {
  const detailsById = new Map<string, RepDetail>()
  for (const d of cc.rep_details ?? []) {
    const id = (d.user_id ?? '').trim()
    if (id) detailsById.set(id, d)
  }
  const radarById = new Map<string, SkillRadarRepSeries>()
  for (const r of cc.skill_radar_reps ?? []) {
    const id = (r.user_id ?? '').trim()
    if (id) radarById.set(id, r)
  }

  const seen = new Set<string>()
  const out: TrainingProgressRep[] = []

  const pushFromInput = (
    userId: string,
    name: string,
    initials: string,
    input: RepStatusInput,
  ) => {
    if (!userId || seen.has(userId)) return
    seen.add(userId)
    const result = getRepStatus(input)
    const stage = teamTrainingProgressStageFromRepStatus(result.status, input)
    out.push({
      userId,
      name,
      initials,
      status: result.status,
      stage,
      sessionCount: input.sessionCount ?? 0,
      averageScore: input.averageScore,
      lastActiveAt: input.lastActiveAt ?? null,
    })
  }

  for (const row of enrolledProgress ?? []) {
    const id = row.user_id?.trim()
    if (!id) continue
    const detail = detailsById.get(id)
    const radar = radarById.get(id)
    const scoreFromProgress =
      typeof row.avg_score === 'number' && Number.isFinite(row.avg_score) ? row.avg_score : null
    const score =
      scoreFromProgress ??
      (typeof radar?.observed_skill_score === 'number' ? radar.observed_skill_score : null) ??
      dimAverage(detail?.dimensions ?? radar?.dimensions)
    pushFromInput(
      id,
      (row.full_name ?? detail?.name ?? 'Rep').trim() || 'Rep',
      detail?.initials || initialsFromName(row.full_name ?? 'Rep'),
      {
        sessionCount: detail?.sessionsCount ?? null,
        averageScore: score,
        lastActiveAt: row.last_active_at ?? null,
        enrolledAt: row.enrolled_at ?? null,
        enrollmentStatus: row.enrollment_status ?? null,
      },
    )
  }

  // Reps present on the skill matrix but missing from Hatch progress list
  for (const detail of cc.rep_details ?? []) {
    const id = (detail.user_id ?? '').trim()
    if (!id || seen.has(id)) continue
    const radar = radarById.get(id)
    const score =
      (typeof radar?.observed_skill_score === 'number' ? radar.observed_skill_score : null) ??
      dimAverage(detail.dimensions)
    pushFromInput(id, detail.name, detail.initials, {
      sessionCount: detail.sessionsCount,
      averageScore: score,
      lastActiveAt: detail.recent_sessions[0]?.date ?? null,
      enrolledAt: null,
      enrollmentStatus: null,
    })
  }

  return out
}

export function groupTrainingProgressByStage(
  reps: TrainingProgressRep[],
): Record<TeamTrainingProgressStage, TrainingProgressRep[]> {
  const groups: Record<TeamTrainingProgressStage, TrainingProgressRep[]> = {
    getting_started: [],
    developing: [],
    ready_to_certify: [],
    certified: [],
  }
  for (const r of reps) {
    groups[r.stage].push(r)
  }
  return groups
}

export function avgScoreForProgressReps(reps: TrainingProgressRep[]): number {
  const scored = reps.filter((r) => r.averageScore != null)
  if (!scored.length) return 0
  return Math.round(
    scored.reduce((s, r) => s + (r.averageScore as number), 0) / scored.length,
  )
}

export function avgSessionsForProgressReps(reps: TrainingProgressRep[]): number {
  if (!reps.length) return 0
  return Math.round(reps.reduce((s, r) => s + r.sessionCount, 0) / reps.length)
}
