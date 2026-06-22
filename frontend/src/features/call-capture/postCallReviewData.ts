import {
  isRepSpeaker,
  normalizeCoachingScore,
  resolveAdminReportView,
  resolveCallCoachingReportView,
  transcriptTalkStats,
  type CallCoachingDimension,
  type CallCoachingKeyMoment,
  type CallCoachingReportView,
} from '@/features/call-capture/callCoachingAnalysis'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import { sessionSortKey } from '@/features/call-capture/sessionUtils'

/** Canonical performance dimensions for the post-call review page. */
export const POST_CALL_DIMENSIONS = [
  { key: 'discovery', label: 'Discovery quality' },
  { key: 'talk_listen', label: 'Talk / listen ratio' },
  { key: 'objection_handling', label: 'Objection handling' },
  { key: 'pitch_clarity', label: 'Product pitch clarity' },
  { key: 'closing', label: 'Closing / next steps' },
  { key: 'filler_words', label: 'Filler words' },
] as const

export type PostCallDimensionKey = (typeof POST_CALL_DIMENSIONS)[number]['key']

const LEGACY_DIMENSION_KEYS: Record<string, PostCallDimensionKey> = {
  discovery: 'discovery',
  rapport: 'talk_listen',
  talk_listen: 'talk_listen',
  talk_ratio: 'talk_listen',
  objection_handling: 'objection_handling',
  clarity: 'pitch_clarity',
  pitch_clarity: 'pitch_clarity',
  value: 'pitch_clarity',
  closing: 'closing',
  next_steps: 'closing',
  filler_words: 'filler_words',
  filler: 'filler_words',
}

export type PerformanceDimension = {
  key: PostCallDimensionKey
  label: string
  score: number
  insight: string
}

export type KeyMomentCard = CallCoachingKeyMoment & {
  start_ms?: number
  timestampLabel?: string
}

export type TranscriptAnnotation = {
  start_ms: number
  type: 'win' | 'miss' | 'coach'
  label: string
  note: string
}

export type TranscriptAnnotationOptions = {
  /** Admin view: include purple manager coaching notes (AI-generated for now). */
  includeCoachNotes?: boolean
}

export type ImprovementPoint = {
  title: string
  explanation: string
  alternative: string
  dimensionKey: PostCallDimensionKey
  dimensionLabel: string
}

export type HatchModuleSuggestion = {
  moduleId: string | null
  title: string
  durationMin: number
  reason: string
}

export type DimensionTrendPoint = {
  sessionId: string
  score: number
  isCurrent: boolean
  label: string
}

export type DimensionTrend = {
  key: PostCallDimensionKey
  label: string
  points: DimensionTrendPoint[]
  trend: 'improving' | 'declining' | 'inconsistent' | 'stable'
}

const FILLER_PATTERN = /\b(um+|uh+|ah+|er+|like|you know|sort of|kind of|i mean)\b/gi

const DIMENSION_MODULE_HINTS: Record<
  PostCallDimensionKey,
  { titleMatch: string[]; durationMin: number; fallbackTitle: string }
> = {
  discovery: {
    titleMatch: ['discovery', 'discovery questions'],
    durationMin: 25,
    fallbackTitle: 'Your Discovery Questions',
  },
  talk_listen: {
    titleMatch: ['rapport', 'listening', 'wire tap'],
    durationMin: 20,
    fallbackTitle: 'Building Rapport',
  },
  objection_handling: {
    titleMatch: ['objection', 'pain killer'],
    durationMin: 30,
    fallbackTitle: 'Pain Killers',
  },
  pitch_clarity: {
    titleMatch: ['pitch', 'your pitch'],
    durationMin: 20,
    fallbackTitle: 'Your Pitch',
  },
  closing: {
    titleMatch: ['close', 'follow up'],
    durationMin: 25,
    fallbackTitle: 'Close',
  },
  filler_words: {
    titleMatch: ['pitch', 'delivery'],
    durationMin: 15,
    fallbackTitle: 'Your Pitch',
  },
}

function normKey(key: string): PostCallDimensionKey | null {
  const k = key.trim().toLowerCase().replace(/\s+/g, '_')
  return LEGACY_DIMENSION_KEYS[k] ?? (POST_CALL_DIMENSIONS.some((d) => d.key === k) ? (k as PostCallDimensionKey) : null)
}

function formatTimestamp(ms?: number): string | undefined {
  if (ms == null || Number.isNaN(ms)) return undefined
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

function countFillerWords(session: UnifiedSession, view: CallCoachingReportView): { count: number; perMin: number } {
  const ctx = { repName: view.repName, repSpeakerLabels: view.repSpeakerLabels }
  const repText = (session.corrected_transcript ?? [])
    .filter((line) => isRepSpeaker(line.speaker, ctx))
    .map((line) => line.text)
    .join(' ')
  const matches = repText.match(FILLER_PATTERN)
  const count = matches?.length ?? 0
  let durationMin = 1
  if (session.started_at && session.ended_at) {
    const ms = new Date(session.ended_at).getTime() - new Date(session.started_at).getTime()
    if (ms > 0) durationMin = Math.max(1, ms / 60_000)
  }
  return { count, perMin: count / durationMin }
}

function fillerScore(count: number, perMin: number): number {
  if (count === 0) return 92
  if (perMin <= 1) return 82
  if (perMin <= 2) return 68
  if (perMin <= 4) return 52
  return 38
}

function talkListenScore(talkPercent: number | null): { score: number; insight: string } {
  if (talkPercent == null) {
    return { score: 55, insight: 'Not enough data to measure your talk ratio on this call.' }
  }
  if (talkPercent <= 45) {
    return {
      score: 88,
      insight: `You spoke ${talkPercent}% of the time — strong listening posture; make sure you still guide the conversation.`,
    }
  }
  if (talkPercent <= 55) {
    return {
      score: 82,
      insight: `You spoke ${talkPercent}% of the time — a healthy discovery balance.`,
    }
  }
  if (talkPercent <= 65) {
    return {
      score: 62,
      insight: `You spoke ${talkPercent}% of the time — slightly talk-heavy; leave more space after questions.`,
    }
  }
  return {
    score: 42,
    insight: `You spoke ${talkPercent}% of the time — the client didn't get enough airtime to reveal pain.`,
  }
}

function findQuoteTimestamp(
  quote: string | undefined,
  transcript: UnifiedSession['corrected_transcript'],
): number | undefined {
  if (!quote?.trim() || !transcript?.length) return undefined
  const needle = quote.trim().slice(0, 40).toLowerCase()
  for (const line of transcript) {
    if (line.text?.toLowerCase().includes(needle)) return line.start_ms
  }
  return undefined
}

export function dimensionScoreColor(score: number): string {
  if (score >= 80) return 'var(--g)'
  if (score >= 60) return 'var(--a)'
  return 'var(--r)'
}

export function dimensionScoreTone(score: number): 'good' | 'warn' | 'bad' {
  if (score >= 80) return 'good'
  if (score >= 60) return 'warn'
  return 'bad'
}

export function resolvePerformanceDimensions(
  session: UnifiedSession,
  view: CallCoachingReportView,
): PerformanceDimension[] {
  const fromAi = new Map<PostCallDimensionKey, CallCoachingDimension>()
  for (const dim of view.rep.dimension_scores ?? []) {
    const key = normKey(dim.key)
    if (key) fromAi.set(key, dim)
  }

  const talk = transcriptTalkStats(session, {
    repName: view.repName,
    repSpeakerLabels: view.repSpeakerLabels,
  })
  const talkDerived = talkListenScore(talk.talkPercent)
  const filler = countFillerWords(session, view)
  const fillerDerivedScore = fillerScore(filler.count, filler.perMin)

  return POST_CALL_DIMENSIONS.map(({ key, label }) => {
    const ai = fromAi.get(key)
    if (key === 'talk_listen') {
      const score = ai?.score ?? talkDerived.score
      return {
        key,
        label,
        score,
        insight: ai?.insight || talkDerived.insight,
      }
    }
    if (key === 'filler_words') {
      const score = ai?.score ?? fillerDerivedScore
      const insight =
        ai?.insight ||
        (filler.count === 0
          ? 'No obvious filler words detected in your lines.'
          : `Detected ~${Math.round(filler.perMin * 10) / 10} filler words per minute (${filler.count} total) — tighten pauses and replace "um" with silence.`)
      return { key, label, score, insight }
    }
    if (ai) {
      return {
        key,
        label: label,
        score: ai.score,
        insight: ai.insight || `Score reflects your ${label.toLowerCase()} on this call.`,
      }
    }
    return {
      key,
      label,
      score: 55,
      insight: `No specific signal for ${label.toLowerCase()} on this call.`,
    }
  })
}

export function resolveKeyMomentCards(session: UnifiedSession, view: CallCoachingReportView): KeyMomentCard[] {
  const transcript = session.corrected_transcript ?? []
  return (view.rep.key_moments ?? []).map((moment) => {
    const start_ms =
      findQuoteTimestamp(moment.quote, transcript) ??
      findQuoteTimestamp(moment.label, transcript)
    return {
      ...moment,
      start_ms,
      timestampLabel: formatTimestamp(start_ms),
    }
  })
}

function managerCoachingNoteForMoment(
  session: UnifiedSession,
  moment: CallCoachingKeyMoment,
  gapIndex: { value: number },
): string {
  const admin = resolveAdminReportView(session)?.admin
  const gaps = admin?.rep_gaps_for_1on1 ?? []
  const takeaways = admin?.manager_takeaways ?? []
  const fromGap = gaps[gapIndex.value % Math.max(gaps.length, 1)]
  if (fromGap) {
    gapIndex.value += 1
    return `Discuss in 1:1: ${fromGap}`
  }
  const fromTakeaway = takeaways[gapIndex.value % Math.max(takeaways.length, 1)]
  if (fromTakeaway) {
    gapIndex.value += 1
    return fromTakeaway
  }
  if (moment.type === 'tip') {
    return moment.coaching_note || `Flag for 1:1: ${moment.label}`
  }
  return `Coach on this moment: ${moment.coaching_note || moment.label}`
}

export function buildTranscriptAnnotations(
  session: UnifiedSession,
  view: CallCoachingReportView,
  options: TranscriptAnnotationOptions = {},
): Map<number, TranscriptAnnotation[]> {
  const includeCoachNotes = options.includeCoachNotes ?? false
  const map = new Map<number, TranscriptAnnotation[]>()
  const gapIndex = { value: 0 }

  const push = (start_ms: number | undefined, ann: TranscriptAnnotation) => {
    if (start_ms == null) return
    const list = map.get(start_ms) ?? []
    const duplicate = list.some((row) => row.type === ann.type && row.note === ann.note)
    if (duplicate) return
    list.push(ann)
    map.set(start_ms, list)
  }

  for (const t of session.tactical_corrections ?? []) {
    push(t.start_ms, {
      start_ms: t.start_ms ?? 0,
      type: 'miss',
      label: 'Missed opportunity',
      note: t.issue || t.better_approach,
    })
    if (includeCoachNotes && t.better_approach) {
      push(t.start_ms, {
        start_ms: t.start_ms ?? 0,
        type: 'coach',
        label: 'Coaching note',
        note: `For your 1:1 — try: "${t.better_approach}"`,
      })
    }
  }

  for (const moment of view.rep.key_moments ?? []) {
    const start_ms = findQuoteTimestamp(moment.quote, session.corrected_transcript)
    if (moment.type === 'win') {
      push(start_ms, {
        start_ms: start_ms ?? 0,
        type: 'win',
        label: moment.label,
        note: moment.coaching_note || moment.quote,
      })
      continue
    }
    if (moment.type === 'miss') {
      push(start_ms, {
        start_ms: start_ms ?? 0,
        type: 'miss',
        label: moment.label,
        note: moment.coaching_note || moment.quote,
      })
      if (includeCoachNotes) {
        push(start_ms, {
          start_ms: start_ms ?? 0,
          type: 'coach',
          label: 'Coaching note',
          note: managerCoachingNoteForMoment(session, moment, gapIndex),
        })
      }
      continue
    }
    if (moment.type === 'tip' && includeCoachNotes) {
      push(start_ms, {
        start_ms: start_ms ?? 0,
        type: 'coach',
        label: moment.label,
        note: managerCoachingNoteForMoment(session, moment, gapIndex),
      })
    }
  }

  if (includeCoachNotes) {
    for (const obj of view.rep.objection_handling?.objections ?? []) {
      if (!obj.better_response?.trim()) continue
      const start_ms = findQuoteTimestamp(obj.rep_response, session.corrected_transcript)
      push(start_ms, {
        start_ms: start_ms ?? 0,
        type: 'coach',
        label: 'Objection coaching',
        note: `Script to practice: "${obj.better_response.trim()}"`,
      })
    }
  }

  return map
}

/** Rep transcript: wins and misses only. */
export function filterTranscriptAnnotationsForRep(
  annotations: TranscriptAnnotation[],
): TranscriptAnnotation[] {
  return annotations.filter((ann) => ann.type === 'win' || ann.type === 'miss')
}

function inferDimensionForText(text: string): PostCallDimensionKey {
  const t = text.toLowerCase()
  if (/objection|pushback|concern|price|budget/.test(t)) return 'objection_handling'
  if (/close|next step|cta|follow.?up|schedule/.test(t)) return 'closing'
  if (/discover|question|pain|need|why/.test(t)) return 'discovery'
  if (/pitch|value|feature|benefit|explain/.test(t)) return 'pitch_clarity'
  if (/talk|listen|ratio|monolog|interrupt/.test(t)) return 'talk_listen'
  if (/filler|um|uh|pause/.test(t)) return 'filler_words'
  return 'discovery'
}

export function buildImprovementPoints(
  session: UnifiedSession,
  view: CallCoachingReportView,
  dimensions: PerformanceDimension[],
): ImprovementPoint[] {
  const points: ImprovementPoint[] = []
  const dimLabel = (key: PostCallDimensionKey) =>
    POST_CALL_DIMENSIONS.find((d) => d.key === key)?.label ?? key

  for (const t of session.tactical_corrections ?? []) {
    if (points.length >= 3) break
    const key = inferDimensionForText(`${t.issue} ${t.passage}`)
    points.push({
      title: t.passage.length > 72 ? `${t.passage.slice(0, 69).trimEnd()}…` : t.passage,
      explanation: t.issue,
      alternative: t.better_approach,
      dimensionKey: key,
      dimensionLabel: dimLabel(key),
    })
  }

  for (const imp of view.rep.improvements ?? []) {
    if (points.length >= 3) break
    if (points.some((p) => p.explanation === imp || p.title === imp)) continue
    const key = inferDimensionForText(imp)
    const sentences = imp.split(/(?<=[.!?])\s+/).filter(Boolean)
    points.push({
      title: sentences[0]?.length > 80 ? `${sentences[0].slice(0, 77)}…` : sentences[0] || 'Focus area',
      explanation: sentences.slice(0, 2).join(' ') || imp,
      alternative:
        view.rep.talk_track_for_next_call?.trim() ||
        'Pause after the client speaks, then respond with a clarifying question before pitching.',
      dimensionKey: key,
      dimensionLabel: dimLabel(key),
    })
  }

  if (points.length < 3) {
    const weakest = [...dimensions].sort((a, b) => a.score - b.score)
    for (const dim of weakest) {
      if (points.length >= 3) break
      if (points.some((p) => p.dimensionKey === dim.key)) continue
      points.push({
        title: `Strengthen your ${dim.label.toLowerCase()}`,
        explanation: dim.insight,
        alternative:
          view.rep.talk_track_for_next_call?.trim() ||
          `On your next call, set a goal to improve ${dim.label.toLowerCase()} in the first five minutes.`,
        dimensionKey: dim.key,
        dimensionLabel: dim.label,
      })
    }
  }

  return points.slice(0, 3)
}

export function suggestHatchModule(
  dimensions: PerformanceDimension[],
  modules: Array<{ id: string; title: string }>,
): HatchModuleSuggestion {
  return rankHatchModules(dimensions, modules, 1)[0] ?? {
    moduleId: null,
    title: 'Your Discovery Questions',
    durationMin: 25,
    reason: 'Recommended to reinforce fundamentals from this call.',
  }
}

export function rankHatchModules(
  dimensions: PerformanceDimension[],
  modules: Array<{ id: string; title: string }>,
  limit = 4,
): HatchModuleSuggestion[] {
  const sorted = [...dimensions].sort((a, b) => a.score - b.score)
  const seen = new Set<string>()
  const results: HatchModuleSuggestion[] = []

  for (const dim of sorted) {
    if (results.length >= limit) break
    const hint = DIMENSION_MODULE_HINTS[dim.key]
    const normalizedModules = modules.map((m) => ({ ...m, titleLower: m.title.toLowerCase() }))
    let match = normalizedModules.find(
      (m) => !seen.has(m.id) && hint.titleMatch.some((fragment) => m.titleLower.includes(fragment)),
    )
    if (!match) {
      match = normalizedModules.find(
        (m) => !seen.has(m.id) && m.titleLower.includes(hint.fallbackTitle.toLowerCase()),
      )
    }
    if (match) seen.add(match.id)
    results.push({
      moduleId: match?.id ?? null,
      title: match?.title ?? hint.fallbackTitle,
      durationMin: hint.durationMin,
      reason: `Targets ${dim.label.toLowerCase()} (${dim.score}/100 on this call).`,
    })
  }

  return results
}

export function computeOrgDimensionAverages(
  sessions: UnifiedSession[],
): Partial<Record<PostCallDimensionKey, number>> {
  const buckets: Partial<Record<PostCallDimensionKey, number[]>> = {}
  for (const session of sessions) {
    const view = resolveCallCoachingReportView(session)
    if (!view) continue
    for (const dim of resolvePerformanceDimensions(session, view)) {
      if (!buckets[dim.key]) buckets[dim.key] = []
      buckets[dim.key]!.push(dim.score)
    }
  }
  const out: Partial<Record<PostCallDimensionKey, number>> = {}
  for (const [key, values] of Object.entries(buckets) as [PostCallDimensionKey, number[]][]) {
    if (values.length) out[key] = Math.round(values.reduce((a, b) => a + b, 0) / values.length)
  }
  return out
}

export function repInitials(name?: string | null): string {
  const parts = String(name ?? 'Rep')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return 'R'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
}

export const TEAM_CONTEXT_DIMENSIONS: PostCallDimensionKey[] = [
  'discovery',
  'objection_handling',
  'closing',
]

function dimensionScoreFromSession(
  session: UnifiedSession,
  key: PostCallDimensionKey,
): number | null {
  const view = resolveCallCoachingReportView(session)
  if (!view) return null
  const dims = resolvePerformanceDimensions(session, view)
  const hit = dims.find((d) => d.key === key)
  return hit?.score ?? null
}

function computeTrend(scores: number[]): DimensionTrend['trend'] {
  if (scores.length < 2) return 'stable'
  const delta = scores[scores.length - 1] - scores[0]
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length
  const variance =
    scores.reduce((acc, s) => acc + (s - mean) ** 2, 0) / scores.length
  const std = Math.sqrt(variance)
  if (std >= 12 && scores.length >= 3) return 'inconsistent'
  if (delta >= 6) return 'improving'
  if (delta <= -6) return 'declining'
  return 'stable'
}

export function buildDimensionTrends(
  sessions: UnifiedSession[],
  currentSessionId: string,
): DimensionTrend[] {
  const sorted = [...sessions]
    .filter((s) => s.ai_analysis && resolveCallCoachingReportView(s))
    .sort((a, b) => sessionSortKey(a) - sessionSortKey(b))

  const recent = sorted.slice(-5)
  if (!recent.some((s) => s.id === currentSessionId)) {
    const current = sessions.find((s) => s.id === currentSessionId)
    if (current && resolveCallCoachingReportView(current)) {
      recent.push(current)
      recent.sort((a, b) => sessionSortKey(a) - sessionSortKey(b))
    }
  }

  return POST_CALL_DIMENSIONS.map(({ key, label }) => {
    const points: DimensionTrendPoint[] = recent
      .map((s) => {
        const score = dimensionScoreFromSession(s, key)
        if (score == null) return null
        const when = s.started_at || s.ended_at
        const date = when ? new Date(when) : null
        const labelShort =
          date && !Number.isNaN(date.getTime())
            ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
            : 'Call'
        return {
          sessionId: s.id,
          score,
          isCurrent: s.id === currentSessionId,
          label: labelShort,
        }
      })
      .filter((p): p is DimensionTrendPoint => p != null)

    return {
      key,
      label,
      points,
      trend: computeTrend(points.map((p) => p.score)),
    }
  })
}

export function postCallReviewTitle(session: UnifiedSession): string {
  const client = session.client_name?.trim()
  if (client) return client
  return 'Sales call review'
}

export function postCallReviewSubtitle(session: UnifiedSession): string | null {
  const topics = session.ai_analysis?.meeting_summary?.key_topics
  if (topics?.length) return topics.slice(0, 2).join(' · ')
  if (session.channel === 'pstn') return 'Phone call'
  if (session.channel === 'video') return 'Video meeting'
  return null
}

export function formatCallDateTime(iso?: string | null): string {
  if (!iso) return 'Date unavailable'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function trendLabel(trend: DimensionTrend['trend']): string {
  const map: Record<DimensionTrend['trend'], string> = {
    improving: 'Improving',
    declining: 'Declining',
    inconsistent: 'Inconsistent',
    stable: 'Holding steady',
  }
  return map[trend]
}

export function trendClass(trend: DimensionTrend['trend']): string {
  if (trend === 'improving') return 'text-[color:var(--g)]'
  if (trend === 'declining') return 'text-[color:var(--r)]'
  if (trend === 'inconsistent') return 'text-[color:var(--a)]'
  return 'text-[color:var(--t2)]'
}
