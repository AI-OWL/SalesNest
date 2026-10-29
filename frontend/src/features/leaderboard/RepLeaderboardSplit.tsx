'use client'

import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { BookOpen, CheckCircle2, FileText, Flame, Gauge, ListChecks, TrendingUp, Trophy, Zap } from 'lucide-react'
import { keepPositive } from '@/components/analytics/InsightSidePanel'
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import { InsightBlock, SectionTitle } from '@/features/leaderboard/TeamLeaderboardSplit'
import {
  buildHatchInsightAxes,
  buildHatchRankInsightPayload,
  type RankInsight,
} from '@/features/leaderboard/rankInsight'
import { api } from '@/lib/api/authFetch'
import { cn } from '@/lib/utils'

export interface RepBoardEntry {
  user_id: string
  rank: number
  name: string
  modules_completed: number
  total_modules: number
  quiz_avg_score: number
  hatch_xp: number
  blocks_completed: number
  streak: number
  change: number
  scored_sessions?: number
  days_since_enrollment: number
}

interface PeerInsight {
  headline: string
  their_edge: string[]
  session_story: string
  your_playbook: string[]
}

type Insight = { kind: 'self'; data: RankInsight } | { kind: 'peer'; data: PeerInsight }

const insightCache = new Map<string, Insight>()

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((p) => p[0] ?? '').join('').toUpperCase() || 'U'
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name
const scenarios = (e: RepBoardEntry) => Math.max(e.scored_sessions ?? 0, e.modules_completed)

function RisingBadge({ change }: { change: number }) {
  if (change <= 0) return null
  return (
    <span className="inline-flex items-center gap-0.5 text-sn-xs font-semibold text-emerald-600 dark:text-emerald-400">
      <TrendingUp className="size-3" aria-hidden />+{change}
    </span>
  )
}

/** Rep view of the board: same list + detail layout as admins, but the detail only celebrates. Rank drops,
 *  gaps, and "needs work" never show here; peers see what to copy, not what someone lacks. */
export function RepLeaderboardSplit({
  rows,
  board,
  meId,
  selectedId,
  onSelect,
  emptyState,
}: {
  rows: RepBoardEntry[]
  board: RepBoardEntry[]
  meId: string | null
  selectedId: string | null
  onSelect: (id: string) => void
  emptyState: React.ReactNode
}) {
  const selected = board.find((e) => e.user_id === selectedId) ?? null
  if (!rows.length) return <>{emptyState}</>

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(300px,400px)_minmax(0,1fr)]">
      <ol className="space-y-3" aria-label="Leaderboard">
        {rows.map((row) => (
          <RepCard
            key={row.user_id}
            row={row}
            isMe={row.user_id === meId}
            active={row.user_id === selectedId}
            onSelect={() => onSelect(row.user_id)}
          />
        ))}
      </ol>
      <div className="lg:sticky lg:top-4">
        {selected ? (
          <RepHighlights key={selected.user_id} entry={selected} board={board} isMe={selected.user_id === meId} />
        ) : null}
      </div>
    </div>
  )
}

function RepCard({
  row,
  isMe,
  active,
  onSelect,
}: {
  row: RepBoardEntry
  isMe: boolean
  active: boolean
  onSelect: () => void
}) {
  const count = scenarios(row)
  return (
    <li>
      <button
        type="button"
        aria-pressed={active}
        onClick={onSelect}
        className={cn(
          'w-full rounded-[14px] border bg-[color:var(--s1)] p-4 text-left transition-[border-color,box-shadow,background-color] duration-150',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35',
          active
            ? 'border-[color:var(--blue)] shadow-[0_0_0_1px_var(--blue)]'
            : 'border-[color:var(--line2)] hover:border-[color:var(--line)] hover:bg-[color:var(--s2)]',
        )}
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 w-7 shrink-0 text-sn-sm font-bold tabular-nums text-[color:var(--t3)]">#{row.rank}</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-sn-base font-semibold tracking-[-0.01em] text-[color:var(--t1)]">{row.name}</p>
              {isMe ? (
                <span className="rounded-full bg-[color:var(--blue)]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[color:var(--blue)]">
                  You
                </span>
              ) : null}
              <RisingBadge change={row.change} />
            </div>
            <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">
              {count} {count === 1 ? 'scenario' : 'scenarios'}
              {row.streak > 0 ? ` · ${row.streak}-day streak` : ''}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--t1)]">
                {row.hatch_xp.toLocaleString()} XP
              </span>
              <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--t1)]">
                {Math.round(row.quiz_avg_score)}% readiness
              </span>
            </div>
          </div>
        </div>
      </button>
    </li>
  )
}

function RepHighlights({ entry, board, isMe }: { entry: RepBoardEntry; board: RepBoardEntry[]; isMe: boolean }) {
  const reduceMotion = useReducedMotion()
  const [insight, setInsight] = useState<Insight | null>(() => insightCache.get(entry.user_id) ?? null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (insightCache.has(entry.user_id)) return
    let cancelled = false
    setFailed(false)
    ;(async () => {
      let next: Insight | null = null
      if (isMe) {
        const cohort = board.filter((e) => e.user_id !== entry.user_id).slice(0, 12)
        const axes = cohort.length ? buildHatchInsightAxes(entry, cohort) : []
        const res = await api.post<RankInsight>('/api/hatch/leaderboard/insights/rank', buildHatchRankInsightPayload(entry, axes))
        if (res.data) next = { kind: 'self', data: res.data }
      } else {
        const res = await api.post<PeerInsight>('/api/hatch/leaderboard/insights/peer', { target_user_id: entry.user_id })
        if (res.data) next = { kind: 'peer', data: res.data }
      }
      if (cancelled) return
      if (next) {
        insightCache.set(entry.user_id, next)
        setInsight(next)
      } else {
        setFailed(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [entry, board, isMe, attempt])

  const name = firstName(entry.name)
  const tiles = [
    { label: 'Readiness', value: `${Math.round(entry.quiz_avg_score)}%`, icon: Gauge, shell: REP_KPI_ICON_SHELL.violet },
    { label: 'Scenarios', value: String(scenarios(entry)), icon: BookOpen, shell: REP_KPI_ICON_SHELL.sky },
    { label: 'Training XP', value: entry.hatch_xp.toLocaleString(), icon: Zap, shell: REP_KPI_ICON_SHELL.orange },
    { label: 'Streak', value: `${entry.streak}d`, icon: Flame, shell: REP_KPI_ICON_SHELL.amber },
  ]

  const sections = insight ? positiveSections(insight) : null
  const headline = insight ? keepPositive([insight.data.headline], 1)[0] : undefined
  const summary = sections ? [progressSummary(entry, isMe, name), sections.summary].filter(Boolean).join(' ') : ''

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="sn-v3-scrollbar overflow-hidden rounded-[16px] border border-[color:var(--line2)] bg-[color:var(--s1)] lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto"
      aria-label={`${entry.name} highlights`}
    >
      <header className="border-b border-[color:var(--line2)] px-6 py-5">
        <div className="flex items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-sn-sm font-bold text-white">
            {initials(entry.name)}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sn-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {isMe ? 'Your highlights' : entry.name}
            </h3>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sn-sm text-[color:var(--t2)]">
              <span className="inline-flex items-center gap-1 font-semibold text-[color:var(--t1)]">
                {entry.rank <= 3 ? <Trophy className="size-3.5 text-amber-500" aria-hidden /> : null}#{entry.rank} on the board
              </span>
              <RisingBadge change={entry.change} />
            </p>
          </div>
        </div>
        {headline ? <p className="mt-4 text-sn-sm font-medium leading-relaxed text-[color:var(--t1)]">{headline}</p> : null}
      </header>

      <div className="space-y-6 px-6 py-5">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3">
              <dt className="flex items-center gap-1.5 text-sn-xs font-medium text-[color:var(--t2)]">
                <span className={cn('flex size-5 items-center justify-center rounded-md', t.shell)}>
                  <t.icon className="size-3" aria-hidden />
                </span>
                {t.label}
              </dt>
              <dd className="mt-1.5 text-sn-lg font-bold tabular-nums text-[color:var(--t1)]">{t.value}</dd>
            </div>
          ))}
        </dl>

        {!insight && !failed ? (
          <div className="space-y-3" aria-busy>
            <span className="sr-only">Loading highlights</span>
            {[1, 2].map((i) => <div key={i} className="h-24 rounded-[12px] sn-skeleton" />)}
          </div>
        ) : null}
        {failed ? (
          <p className="text-sn-sm text-[color:var(--t2)]">
            Highlights did not load.{' '}
            <button type="button" className="font-medium text-[color:var(--blue)] hover:underline" onClick={() => setAttempt((n) => n + 1)}>
              Retry
            </button>
          </p>
        ) : null}

        {sections && sections.empty ? (
          <div className="rounded-[12px] border border-dashed border-[color:var(--line2)] px-5 py-6 text-center">
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Highlights are on the way</p>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
              {isMe
                ? 'Finish a scored scenario and your strengths will show up here.'
                : `${name}'s strengths will show up here after their first scored scenario.`}
            </p>
          </div>
        ) : null}

        {sections && !sections.empty ? (
          <>
            {sections.strengths.length ? (
              <InsightBlock
                icon={CheckCircle2}
                shell={REP_KPI_ICON_SHELL.emerald}
                title={isMe ? "What's working for you" : `What ${name} does well`}
                items={sections.strengths}
                dot="bg-emerald-500"
              />
            ) : null}
            {sections.story ? (
              <div>
                <SectionTitle icon={TrendingUp} shell={REP_KPI_ICON_SHELL.sky}>Momentum</SectionTitle>
                <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">{sections.story}</p>
              </div>
            ) : null}
            {summary ? (
              <div>
                <SectionTitle icon={FileText} shell={REP_KPI_ICON_SHELL.sky}>Summary</SectionTitle>
                <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">{summary}</p>
              </div>
            ) : null}
            {sections.moves.length ? (
              <div>
                <SectionTitle icon={ListChecks} shell={REP_KPI_ICON_SHELL.blue}>
                  {isMe ? 'Keep it going' : 'What you can copy'}
                </SectionTitle>
                <ol className="mt-3 space-y-2">
                  {sections.moves.map((move, i) => (
                    <li key={i} className="flex gap-3 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-bold tabular-nums text-[color:var(--t2)]">
                        {i + 1}
                      </span>
                      <span>{move}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </motion.section>
  )
}

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

/** Progress in plain words from the board row. Zeros are left out so it only ever reads as progress. */
function progressSummary(e: RepBoardEntry, isMe: boolean, name: string) {
  const parts: string[] = []
  if (e.modules_completed > 0) {
    parts.push(e.total_modules > 0 ? `finished ${e.modules_completed} of ${e.total_modules} modules` : `finished ${plural(e.modules_completed, 'module')}`)
  }
  const sessions = e.scored_sessions ?? 0
  if (sessions > 0) parts.push(`completed ${plural(sessions, 'practice session')}`)
  if (e.hatch_xp > 0) parts.push(`earned ${e.hatch_xp.toLocaleString()} training XP`)
  if (!parts.length && e.streak <= 0) return ''
  const subject = isMe ? 'You have' : `${name} has`
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]
  const streak = e.streak > 0 ? `${isMe ? "You're" : `${name} is`} on a ${e.streak}-day streak.` : ''
  return [list ? `${subject} ${list}.` : '', streak].filter(Boolean).join(' ')
}

/** Every line passes keepPositive, so a peer never reads someone's gaps and a rep never reads their own. */
function positiveSections(insight: Insight) {
  if (insight.kind === 'self') {
    const strengths = keepPositive(insight.data.graph_annotations)
    const summary = keepPositive(insight.data.deep_dive.map((d) => d.body), 2).join(' ')
    const moves = keepPositive(insight.data.next_actions)
    return { strengths, story: '', summary, moves, empty: !strengths.length && !summary && !moves.length }
  }
  const strengths = keepPositive(insight.data.their_edge)
  const story = keepPositive([insight.data.session_story], 1)[0] ?? ''
  const moves = keepPositive(insight.data.your_playbook)
  return { strengths, story, summary: '', moves, empty: !strengths.length && !story && !moves.length }
}
