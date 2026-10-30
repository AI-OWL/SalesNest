'use client'

import type { ReactNode } from 'react'
import { InsightPanelBody, keepPositive } from '@/components/analytics/InsightSidePanel'
import { cn } from '@/lib/utils'

export interface LeaderboardInsightStats {
  rank?: number | null
  modules_completed: number
  total_modules: number
  module_completion_pct: number
  quiz_avg_score: number
  hatch_xp: number
  blocks_completed: number
  streak: number
  scored_sessions: number
}

export interface RankInsight {
  headline: string
  subtitle: string
  graph_annotations: string[]
  deep_dive: { title: string; body: string }[]
  next_actions: string[]
  stats?: LeaderboardInsightStats | null
}

export interface HatchLeaderboardRowStats {
  rank: number
  modules_completed: number
  total_modules: number
  quiz_avg_score: number
  hatch_xp: number
  blocks_completed: number
  streak: number
  scored_sessions?: number
}

export function hatchRowToInsightStats(row: HatchLeaderboardRowStats): LeaderboardInsightStats {
  const total = Math.max(0, row.total_modules)
  const done = Math.max(0, row.modules_completed)
  const module_completion_pct = total > 0 ? Math.round(Math.min(100, (done / total) * 100)) : 0
  return {
    rank: row.rank,
    modules_completed: done,
    total_modules: total,
    module_completion_pct,
    quiz_avg_score: row.quiz_avg_score,
    hatch_xp: row.hatch_xp,
    blocks_completed: row.blocks_completed,
    streak: row.streak,
    scored_sessions: row.scored_sessions ?? 0,
  }
}

export interface RankInsightAxis {
  key: string
  label: string
  you: number
  cohort: number
}

export function buildGamificationRankInsightPayload(
  row: {
    rank: number
    score: number
    sessions: number
    avgScore: number
    bestScore: number
    streak: number
    user_id: string
  },
  cohortRows: typeof row[],
  axes: RankInsightAxis[],
) {
  return {
    viewer_rank: row.rank,
    viewer_xp: row.score,
    viewer_sessions: row.sessions,
    viewer_avg_score: row.avgScore >= 0 ? row.avgScore : 0,
    viewer_best_score: row.bestScore >= 0 ? row.bestScore : 0,
    viewer_streak: row.streak,
    cohort_label: row.rank === 1 ? 'leading' : 'above_you',
    leading_the_board: row.rank === 1,
    axes,
  }
}

export function buildHatchRankInsightPayload(
  row: {
    rank: number
    hatch_xp: number
    modules_completed: number
    quiz_avg_score: number
    streak: number
    blocks_completed: number
    days_since_enrollment: number
  },
  axes: RankInsightAxis[],
) {
  return {
    viewer_rank: row.rank,
    viewer_xp: row.hatch_xp,
    viewer_sessions: row.modules_completed,
    viewer_avg_score: Math.round(row.quiz_avg_score),
    viewer_best_score: Math.round(row.quiz_avg_score),
    viewer_streak: row.streak,
    cohort_label: row.rank === 1 ? 'leading' : 'above_you',
    leading_the_board: row.rank === 1,
    axes,
  }
}

export function buildHatchInsightAxes(
  me: {
    modules_completed: number
    total_modules: number
    quiz_avg_score: number
    hatch_xp: number
    blocks_completed: number
    streak: number
    days_since_enrollment: number
  },
  cohort: {
    modules_completed: number
    total_modules: number
    quiz_avg_score: number
    hatch_xp: number
    blocks_completed: number
    streak: number
    days_since_enrollment: number
  }[],
): RankInsightAxis[] {
  const n = (v: number, cap: number) => (cap > 0 ? Math.round(Math.min(100, (v / cap) * 100)) : 0)
  const mean = (rows: typeof cohort, fn: (e: (typeof cohort)[number]) => number) =>
    rows.length ? rows.reduce((s, e) => s + fn(e), 0) / rows.length : 0
  const blocksPerDay = (e: (typeof cohort)[number]) => e.blocks_completed / Math.max(1, e.days_since_enrollment)

  const modulePct = (e: (typeof cohort)[number]) =>
    e.total_modules > 0 ? Math.round(Math.min(100, (e.modules_completed / e.total_modules) * 100)) : 0
  const maxXp = Math.max(1, me.hatch_xp, ...cohort.map((e) => e.hatch_xp))
  const maxBlocks = Math.max(1, me.blocks_completed, ...cohort.map((e) => e.blocks_completed))
  const maxStreak = Math.max(1, me.streak, ...cohort.map((e) => e.streak))
  const maxSpeed = Math.max(1, blocksPerDay(me), ...cohort.map(blocksPerDay))

  return [
    {
      key: 'mod',
      label: 'Module completion',
      you: modulePct(me),
      cohort: cohort.length ? Math.round(mean(cohort, modulePct)) : 0,
    },
    {
      key: 'quiz',
      label: 'Quiz average',
      you: Math.min(100, Math.round(me.quiz_avg_score)),
      cohort: Math.min(100, Math.round(mean(cohort, (e) => e.quiz_avg_score))),
    },
    {
      key: 'xp',
      label: 'Training XP',
      you: n(me.hatch_xp, maxXp),
      cohort: n(mean(cohort, (e) => e.hatch_xp), maxXp),
    },
    {
      key: 'blk',
      label: 'Blocks completed',
      you: n(me.blocks_completed, maxBlocks),
      cohort: n(mean(cohort, (e) => e.blocks_completed), maxBlocks),
    },
    {
      key: 'str',
      label: 'Streak',
      you: n(me.streak, maxStreak),
      cohort: n(mean(cohort, (e) => e.streak), maxStreak),
    },
    {
      key: 'spd',
      label: 'Blocks per day',
      you: n(blocksPerDay(me), maxSpeed),
      cohort: n(mean(cohort, blocksPerDay), maxSpeed),
    },
  ]
}

const COACH_CARD_CLASS =
  'rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/60 p-4'

function CoachSectionDivider({ label = 'Coaching insights' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-px flex-1 bg-[color:var(--line2)]" aria-hidden />
      <span className="shrink-0 text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
        {label}
      </span>
      <div className="h-px flex-1 bg-[color:var(--line2)]" aria-hidden />
    </div>
  )
}

function CoachCard({
  title,
  children,
  className,
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn(COACH_CARD_CLASS, className)}>
      <h4 className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">{title}</h4>
      <div className="mt-2.5">{children}</div>
    </div>
  )
}

function CoachBulletList({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <ul className="space-y-2 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2.5">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

function CoachNumberedList({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <ol className="list-decimal space-y-2 pl-4 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ol>
  )
}

export function HatchLeaderboardStatsPanel({ stats }: { stats: LeaderboardInsightStats }) {
  const metrics = [
    { label: 'Readiness', value: `${Math.round(stats.quiz_avg_score)}%` },
    { label: 'Blocks', value: String(stats.blocks_completed) },
    { label: 'Streak', value: `${stats.streak}d` },
    ...(stats.scored_sessions > 0
      ? [{ label: 'Practice', value: String(stats.scored_sessions) }]
      : []),
  ]

  const moduleLabel =
    stats.total_modules > 0
      ? `${stats.modules_completed} of ${stats.total_modules} modules`
      : stats.modules_completed > 0
        ? `${stats.modules_completed} modules`
        : 'No modules completed yet'

  return (
    <section
      className="overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/50 shadow-[0_2px_12px_rgba(0,0,0,0.12)]"
      aria-label="Leaderboard stats"
    >
      <div className="flex items-start justify-between gap-4 border-b border-[color:var(--line2)] bg-[color:var(--s3)]/35 px-4 py-3.5">
        <div>
          <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Rank</p>
          <p className="mt-0.5 text-sn-xl font-bold leading-none tabular-nums tracking-tight text-[color:var(--t1)]">
            {stats.rank != null ? `#${stats.rank}` : '—'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Hatch XP</p>
          <p className="mt-0.5 text-sn-xl font-bold tabular-nums leading-none text-[color:var(--blue)]">
            {stats.hatch_xp.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="space-y-4 p-4">
        <div>
          <div className="mb-2 flex items-center justify-between gap-2 text-sn-xs">
            <span className="font-medium text-[color:var(--t1)]">{moduleLabel}</span>
            {stats.total_modules > 0 ? (
              <span className="shrink-0 tabular-nums font-semibold text-[color:var(--t2)]">
                {stats.module_completion_pct}%
              </span>
            ) : null}
          </div>
          {stats.total_modules > 0 ? (
            <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s1)] ring-1 ring-inset ring-[color:var(--line2)]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[color:var(--blue-h)] to-[color:var(--blue)] transition-[width] duration-300"
                style={{ width: `${Math.max(stats.module_completion_pct > 0 ? 4 : 0, stats.module_completion_pct)}%` }}
              />
            </div>
          ) : (
            <p className="text-sn-xs text-[color:var(--t2)]">Course progress will appear once modules are assigned.</p>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {metrics.map((item) => (
            <div
              key={item.label}
              className="rounded-[8px] border border-[color:var(--line2)]/80 bg-[color:var(--s1)]/50 px-3 py-2.5 text-center sm:text-left"
            >
              <dt className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">{item.label}</dt>
              <dd className="mt-1 text-sn-md font-bold tabular-nums text-[color:var(--t1)]">{item.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

export interface PeerInsightContent {
  headline: string
  their_edge: string[]
  session_story: string
  your_playbook: string[]
  bridge_the_gap: string[]
}

export function PeerInsightCoachSections({ insight }: { insight: PeerInsightContent }) {
  const hasContent =
    insight.headline ||
    insight.their_edge.length > 0 ||
    insight.session_story ||
    insight.your_playbook.length > 0 ||
    insight.bridge_the_gap.length > 0

  if (!hasContent) return null

  return (
    <div className="space-y-3">
      {insight.headline ? (
        <p className="text-sn-base font-semibold leading-snug tracking-[-0.01em] text-[color:var(--t1)]">
          {insight.headline}
        </p>
      ) : null}
      {insight.their_edge.length > 0 ? (
        <CoachCard title="Their edge">
          <CoachBulletList items={insight.their_edge} />
        </CoachCard>
      ) : null}
      {insight.session_story ? (
        <CoachCard title="Momentum">
          <p className="text-sn-sm leading-relaxed text-[color:var(--t1)]/90">{insight.session_story}</p>
        </CoachCard>
      ) : null}
      {insight.your_playbook.length > 0 ? (
        <CoachCard title="Your playbook">
          <CoachBulletList items={insight.your_playbook} />
        </CoachCard>
      ) : null}
      {insight.bridge_the_gap.length > 0 ? (
        <CoachCard title="Bridge the gap">
          <CoachNumberedList items={insight.bridge_the_gap} />
        </CoachCard>
      ) : null}
    </div>
  )
}

export function RankInsightSections({
  insight,
  tileClassName,
}: {
  insight: RankInsight
  tileClassName?: string
}) {
  const cardClass = tileClassName ?? COACH_CARD_CLASS
  const hasCoaching =
    insight.headline ||
    insight.graph_annotations.length > 0 ||
    insight.deep_dive.length > 0 ||
    insight.next_actions.length > 0

  if (!hasCoaching) return null

  return (
    <div className="space-y-3">
      {insight.headline ? (
        <p className="text-sn-base font-semibold leading-snug tracking-[-0.01em] text-[color:var(--t1)]">
          {insight.headline}
        </p>
      ) : null}
      {insight.graph_annotations.length > 0 ? (
        <div className={cn(cardClass)}>
          <h4 className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Board signals</h4>
          <ul className="mt-2.5 space-y-2">
            {insight.graph_annotations.map((note, i) => (
              <li key={i} className="flex gap-2.5 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {insight.deep_dive.map((section, i) => (
        <div key={`${section.title}-${i}`} className={cn(cardClass)}>
          <h4 className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">{section.title}</h4>
          <p className="mt-2.5 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">{section.body}</p>
        </div>
      ))}
      {insight.next_actions.length > 0 ? (
        <div className={cn(cardClass)}>
          <h4 className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Next moves</h4>
          <CoachNumberedList items={insight.next_actions} />
        </div>
      ) : null}
    </div>
  )
}

export function HatchLeaderboardDrawerContent({
  loading,
  stats,
  isSelf,
  rankInsight,
  peerInsight,
  error,
}: {
  loading: boolean
  stats: LeaderboardInsightStats | null
  isSelf: boolean
  rankInsight: RankInsight | null
  peerInsight: PeerInsightContent | null
  error: string | null
}) {
  if (loading && !stats) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20 text-[color:var(--t2)]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]" />
        <p className="text-sn-sm">Loading profile…</p>
      </div>
    )
  }

  if (!stats) {
    return (
      <p className="py-12 text-center text-sn-sm text-[color:var(--t2)]">
        {error ?? 'Could not open learner profile.'}
      </p>
    )
  }

  const readiness = Math.round(stats.quiz_avg_score)
  const facts = [
    stats.rank != null ? { label: 'Rank', detail: `#${stats.rank}` } : null,
    { label: 'Training XP', detail: stats.hatch_xp.toLocaleString() },
    { label: 'Readiness', detail: `${readiness}%` },
    { label: 'Scenarios scored', detail: String(stats.scored_sessions || stats.modules_completed) },
    stats.streak > 0 ? { label: 'Practice streak', detail: `${stats.streak} days` } : null,
    stats.total_modules > 0
      ? { label: 'Modules finished', detail: `${stats.modules_completed} of ${stats.total_modules}` }
      : null,
  ].filter((fact): fact is { label: string; detail: string } => fact != null)

  const learn = isSelf
    ? keepPositive([
        ...(rankInsight?.next_actions ?? []),
        ...(rankInsight?.graph_annotations ?? []),
        stats.streak > 0
          ? `Keep the ${stats.streak}-day practice streak. Daily scored practice is what moves rank.`
          : 'Score the next scenario. Each finished scenario adds XP and updates readiness.',
        stats.total_modules > 0
          ? `Finish the next lesson. ${stats.modules_completed} of ${stats.total_modules} modules are already done.`
          : 'Open the next scenario and complete it so this rank includes a new result.',
      ])
    : keepPositive([
        peerInsight?.session_story,
        ...(peerInsight?.their_edge ?? []),
        ...(peerInsight?.your_playbook ?? []),
        stats.streak > 0
          ? `They practice on a ${stats.streak}-day streak. Match that rhythm with one scored scenario a day.`
          : null,
        readiness > 0
          ? `Their readiness is ${readiness}% from scored scenarios. Practice those same scenarios and keep what earns a strong score.`
          : null,
        stats.hatch_xp > 0
          ? `${stats.hatch_xp.toLocaleString()} training XP comes from finishing practice, not from one session.`
          : null,
      ])

  const summary = isSelf
    ? `You are ${stats.rank != null ? `ranked #${stats.rank}` : 'on the board'} because scored practice turns into training XP. Readiness is the average of scenarios already finished.`
    : `Rank ${stats.rank != null ? `#${stats.rank}` : 'on the board'} comes from training XP, finished scenarios, and readiness. These are strengths worth copying.`

  const headline = isSelf ? rankInsight?.headline : peerInsight?.headline

  return (
    <InsightPanelBody
      value={stats.rank != null ? `#${stats.rank}` : undefined}
      summary={headline && keepPositive([headline]).length > 0 ? headline : summary}
      facts={facts}
      learnTitle={isSelf ? 'What to do' : 'What to learn'}
      learn={learn.length > 0 ? learn : [isSelf ? 'Score the next scenario to move this rank.' : 'Copy the practice rhythm that put them here.']}
    />
  )
}
