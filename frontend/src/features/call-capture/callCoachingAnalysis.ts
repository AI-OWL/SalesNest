import type { UnifiedSession } from '@/features/call-capture/sessionsApi'

export type CallCoachingKeyMoment = {
  type: 'win' | 'miss' | 'tip'
  label: string
  quote: string
  coaching_note: string
}

export type CallCoachingDimension = {
  key: string
  label: string
  score: number
  insight: string
}

export type CallCoachingObjection = {
  objection: string
  overcome?: boolean
  rep_response?: string
  better_response?: string | null
}

export type CallCoachingParticipant = {
  name: string
  role: 'rep' | 'client' | 'other'
}

export type CallMeetingSummary = {
  summary?: string
  participants?: CallCoachingParticipant[]
  key_topics?: string[]
  call_outcome?: string
}

export type CallRepCoaching = {
  headline?: string
  summary?: string
  overall_score?: number
  call_outcome?: string
  strengths?: string[]
  improvements?: string[]
  dimension_scores?: CallCoachingDimension[]
  key_moments?: CallCoachingKeyMoment[]
  objection_handling?: {
    grade?: string
    notes?: string
    objections?: CallCoachingObjection[]
  }
  next_steps?: string[]
  talk_track_for_next_call?: string
}

export type CallAdminCoaching = {
  headline?: string
  summary?: string
  coaching_priority?: 'high' | 'medium' | 'low'
  deal_read?: string
  manager_takeaways?: string[]
  rep_strengths_to_reinforce?: string[]
  rep_gaps_for_1on1?: string[]
  recommended_manager_actions?: string[]
}

/** Full ai_analysis payload — rep fields duplicated at top level for legacy sessions. */
export type CallCoachingAnalysis = CallRepCoaching & {
  meeting_summary?: CallMeetingSummary
  rep_coaching?: CallRepCoaching
  admin_coaching?: CallAdminCoaching
  rep_name?: string
  rep_speaker_labels?: string[]
  capture_failure?: string | null
}

export type CallCoachingReportView = {
  meeting: CallMeetingSummary
  rep: CallRepCoaching
  repName: string
  repSpeakerLabels: string[]
}

export type CallAdminReportView = CallCoachingReportView & {
  admin: CallAdminCoaching
}

const REP_SPEAKER_ALIASES = new Set(['rep', 'user', 'sales rep', 'salesrep', 'sales_rep'])

function normSpeaker(value?: string | null): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
}

function nameTokens(name: string): Set<string> {
  return new Set(
    name
      .split(/[\s@._-]+/)
      .map((p) => p.trim().toLowerCase())
      .filter((p) => p.length >= 2),
  )
}

export function isRepSpeaker(
  speaker: string | undefined | null,
  ctx: { repName?: string | null; repSpeakerLabels?: string[] | null },
): boolean {
  const s = normSpeaker(speaker)
  if (!s) return false
  if (REP_SPEAKER_ALIASES.has(s)) return true

  const labels = new Set((ctx.repSpeakerLabels ?? []).map(normSpeaker).filter(Boolean))
  for (const alias of REP_SPEAKER_ALIASES) labels.add(alias)

  const repName = normSpeaker(ctx.repName)
  if (repName) {
    labels.add(repName)
    for (const token of nameTokens(repName)) labels.add(token)
    if (s === repName || s.includes(repName) || repName.includes(s)) return true
    const repTokens = nameTokens(repName)
    const speakerTokens = nameTokens(s)
    for (const token of speakerTokens) {
      if (repTokens.has(token)) return true
    }
  }

  if (labels.has(s)) return true
  for (const label of labels) {
    if (label && (s.includes(label) || label.includes(s))) return true
  }
  return false
}

export function normalizeCoachingScore(score?: number | null): number | null {
  if (typeof score !== 'number' || Number.isNaN(score)) return null
  if (score <= 10) return Math.round(score * 10)
  return Math.round(score)
}

export function coachingScoreGrade(score: number): string {
  if (score >= 90) return 'A'
  if (score >= 80) return 'B'
  if (score >= 70) return 'C'
  if (score >= 60) return 'D'
  return 'F'
}

export function coachingScoreColor(score: number): string {
  if (score >= 80) return 'var(--g)'
  if (score >= 60) return 'var(--blue)'
  return '#f59e0b'
}

export function callOutcomeLabel(outcome?: string | null): string | null {
  if (!outcome) return null
  const map: Record<string, string> = {
    advanced: 'Deal advanced',
    stalled: 'Stalled',
    won: 'Won',
    lost: 'Lost',
    unclear: 'Outcome unclear',
  }
  return map[outcome] ?? outcome.replace(/_/g, ' ')
}

export function parseCallCoachingAnalysis(
  raw: UnifiedSession['ai_analysis'],
): CallCoachingAnalysis | null {
  if (!raw || typeof raw !== 'object') return null
  return raw as CallCoachingAnalysis
}

export function resolveCallCoachingReportView(
  session: UnifiedSession,
): CallCoachingReportView | null {
  const raw = parseCallCoachingAnalysis(session.ai_analysis)
  if (!raw) return null

  const repName = raw.rep_name || session.sales_rep_name || 'You'
  const repSpeakerLabels = raw.rep_speaker_labels ?? []
  const repBlock: CallRepCoaching = raw.rep_coaching ?? {
    headline: raw.headline,
    summary: raw.summary,
    overall_score: raw.overall_score,
    call_outcome: raw.call_outcome,
    strengths: raw.strengths,
    improvements: raw.improvements,
    dimension_scores: raw.dimension_scores,
    key_moments: raw.key_moments,
    objection_handling: raw.objection_handling,
    next_steps: raw.next_steps,
    talk_track_for_next_call: raw.talk_track_for_next_call,
  }

  const meeting: CallMeetingSummary = raw.meeting_summary ?? {
    summary: raw.summary,
    call_outcome: raw.call_outcome,
    participants: [],
    key_topics: [],
  }

  return {
    meeting,
    rep: repBlock,
    repName,
    repSpeakerLabels,
  }
}

export function resolveAdminReportView(session: UnifiedSession): CallAdminReportView | null {
  const base = resolveCallCoachingReportView(session)
  if (!base) return null

  const raw = parseCallCoachingAnalysis(session.ai_analysis)
  const rep = base.rep
  const adminBlock: CallAdminCoaching = raw?.admin_coaching ?? {
    headline: `${base.repName} — manager review`,
    summary: `Review ${base.repName}'s call performance and plan your next 1:1.`,
    coaching_priority: 'medium',
    deal_read: base.meeting.summary,
    manager_takeaways: [],
    rep_strengths_to_reinforce: rep.strengths ?? [],
    rep_gaps_for_1on1: rep.improvements ?? [],
    recommended_manager_actions: rep.next_steps ?? [],
  }

  return { ...base, admin: adminBlock }
}

export function coachingPriorityLabel(priority?: string | null): string | null {
  if (!priority) return null
  const map: Record<string, string> = {
    high: 'High priority 1:1',
    medium: 'Standard follow-up',
    low: 'Low urgency',
  }
  return map[priority] ?? priority
}

export function coachingPriorityClass(priority?: string | null): string {
  if (priority === 'high') return 'border-amber-500/30 bg-amber-500/10 text-amber-200'
  if (priority === 'low') return 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]'
  return 'border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] text-[color:var(--blue)]'
}

export function transcriptTalkStats(
  session: UnifiedSession,
  ctx?: { repName?: string | null; repSpeakerLabels?: string[] | null },
): {
  repTurns: number
  buyerTurns: number
  talkPercent: number | null
} {
  const view = resolveCallCoachingReportView(session)
  const speakerCtx = {
    repName: ctx?.repName ?? view?.repName ?? session.sales_rep_name,
    repSpeakerLabels: ctx?.repSpeakerLabels ?? view?.repSpeakerLabels ?? [],
  }
  const lines = session.corrected_transcript?.length ? session.corrected_transcript : []
  let rep = 0
  let buyer = 0
  for (const line of lines) {
    if (isRepSpeaker(line.speaker, speakerCtx)) rep += 1
    else buyer += 1
  }
  const total = rep + buyer
  return {
    repTurns: rep,
    buyerTurns: buyer,
    talkPercent: total > 0 ? Math.round((rep / total) * 100) : null,
  }
}

export function filterRepTranscript(
  session: UnifiedSession,
  view: CallCoachingReportView,
): NonNullable<UnifiedSession['corrected_transcript']> {
  const lines = session.corrected_transcript ?? []
  const ctx = { repName: view.repName, repSpeakerLabels: view.repSpeakerLabels }
  return lines.filter((line) => isRepSpeaker(line.speaker, ctx))
}

export function filterRepCorrections(
  session: UnifiedSession,
  view: CallCoachingReportView,
): NonNullable<UnifiedSession['transcript_corrections']> {
  const corrections = session.transcript_corrections ?? []
  const repLines = filterRepTranscript(session, view)
  const repStarts = new Set(
    repLines.map((l) => l.start_ms).filter((ms): ms is number => typeof ms === 'number'),
  )
  return corrections.filter((c) => {
    const row = c as { speaker?: string; start_ms?: number }
    if (normSpeaker(row.speaker) === 'rep') return true
    if (typeof row.start_ms === 'number' && repStarts.has(row.start_ms)) return true
    return false
  })
}
