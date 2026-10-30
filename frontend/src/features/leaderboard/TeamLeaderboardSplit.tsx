'use client'

import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  CheckCircle2, AlertTriangle, MessageSquareWarning, ListChecks, Flame, TrendingDown, TrendingUp, Users, Clock, Target,
} from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import { api } from '@/lib/api/authFetch'
import { cn } from '@/lib/utils'

export interface BoardEntry {
  user_id: string
  rank: number
  name: string
  score: number
  avgScore: number
  bestScore: number
  streak: number
  sessions: number
  change: number
}

export interface RepCoachInsight {
  target_name: string
  target_team_rank: number | null
  headline: string
  doing_well: string[]
  needs_work?: string[]
  objections_focus: string[]
  playbook_coaching: string[]
  analysis: string
  coaching_actions: string[]
  best_performance_window?: string
  customer_fit_strengths?: string[]
}

const coachCache = new Map<string, RepCoachInsight>()

const hasCoaching = (insight: RepCoachInsight) =>
  insight.doing_well.length > 0 ||
  (insight.needs_work?.length ?? 0) > 0 ||
  insight.objections_focus.length > 0 ||
  insight.coaching_actions.length > 0 ||
  Boolean(insight.analysis) ||
  Boolean(insight.best_performance_window) ||
  (insight.customer_fit_strengths?.length ?? 0) > 0

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((p) => p[0] ?? '').join('').toUpperCase() || 'U'

const mean = (rows: BoardEntry[], fn: (e: BoardEntry) => number) =>
  rows.length ? rows.reduce((s, e) => s + fn(e), 0) / rows.length : 0

/** Counts have no natural ceiling, so the scale is the larger of rep and team plus headroom:
 *  bars stay proportional to each other and the leader never reads as "full". */
function countMetric(label: string, you: number, teamMean: number, unit: string) {
  const team = Math.round(teamMean)
  return { label, you, team, unit, max: Math.max(1, Math.max(you, team) * 1.25) }
}

function Change({ change }: { change: number }) {
  if (change > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-sn-xs font-semibold text-emerald-600 dark:text-emerald-400">
        <TrendingUp className="size-3" aria-hidden />+{change}
      </span>
    )
  }
  if (change < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-sn-xs font-semibold text-amber-600 dark:text-amber-400">
        <TrendingDown className="size-3" aria-hidden />{change}
      </span>
    )
  }
  return null
}

/** Indeed-style board for admins: ranked members on the left, the selected rep's coaching on the right. */
export function TeamLeaderboardSplit({
  rows,
  team,
  loading,
  selectedId,
  onSelect,
  compareIds,
  onToggleCompare,
  emptyState,
}: {
  rows: BoardEntry[]
  team: BoardEntry[]
  loading: boolean
  selectedId: string | null
  onSelect: (id: string) => void
  compareIds: string[]
  onToggleCompare: (id: string) => void
  emptyState: React.ReactNode
}) {
  const selected = team.find((e) => e.user_id === selectedId) ?? null

  if (loading) {
    return (
      <div className="grid gap-5 lg:grid-cols-[minmax(300px,400px)_minmax(0,1fr)]">
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => <div key={i} className="h-[92px] rounded-[14px] sn-skeleton" />)}
        </div>
        <div className="hidden h-[520px] rounded-[16px] sn-skeleton lg:block" />
      </div>
    )
  }
  if (!rows.length) return <>{emptyState}</>

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(300px,400px)_minmax(0,1fr)]">
      <ol className="space-y-3" aria-label="Team members by rank">
        {rows.map((row) => (
          <MemberCard
            key={row.user_id}
            row={row}
            active={row.user_id === selectedId}
            comparing={compareIds.includes(row.user_id)}
            onSelect={() => onSelect(row.user_id)}
            onToggleCompare={() => onToggleCompare(row.user_id)}
          />
        ))}
      </ol>
      <div className="lg:sticky lg:top-4">
        {selected ? (
          <RepDetail key={selected.user_id} entry={selected} team={team} />
        ) : (
          <div className="rounded-[16px] border border-dashed border-[color:var(--line2)] p-10 text-center text-sn-sm text-[color:var(--t3)]">
            Select a team member to see what they do well and where they need coaching.
          </div>
        )}
      </div>
    </div>
  )
}

function MemberCard({
  row,
  active,
  comparing,
  onSelect,
  onToggleCompare,
}: {
  row: BoardEntry
  active: boolean
  comparing: boolean
  onSelect: () => void
  onToggleCompare: () => void
}) {
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        aria-pressed={active}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onSelect()
          }
        }}
        className={cn(
          'group cursor-pointer rounded-[14px] border bg-[color:var(--s1)] p-4 transition-[border-color,box-shadow,background-color] duration-150',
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
              <Change change={row.change} />
            </div>
            <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">
              {row.sessions} {row.sessions === 1 ? 'session' : 'sessions'}
              {row.streak > 0 ? ` · ${row.streak}-day streak` : ''}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--t1)]">
                {row.score.toLocaleString()} XP
              </span>
              <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--t1)]">
                {row.avgScore >= 0 ? `${row.avgScore}% avg` : 'No score yet'}
              </span>
            </div>
          </div>
          <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} className="pt-0.5">
            <Checkbox checked={comparing} onCheckedChange={onToggleCompare} aria-label={`Compare ${row.name}`} />
          </span>
        </div>
      </div>
    </li>
  )
}

/** Coaching read for one rep, shared by the detail card and the compare dialog so each rep is generated once. */
export function useRepCoach(userId: string) {
  const [insight, setInsight] = useState<RepCoachInsight | null>(() => coachCache.get(userId) ?? null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const cached = coachCache.get(userId)
    setInsight(cached ?? null)
    if (cached) return
    let cancelled = false
    setFailed(false)
    ;(async () => {
      const res = await api.post<RepCoachInsight>('/api/gamification/leaderboard/insights/rep-coach', {
        target_user_id: userId,
      })
      if (cancelled) return
      if (res.data) {
        coachCache.set(userId, res.data)
        setInsight(res.data)
      } else {
        setFailed(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [userId, attempt])

  return { insight, failed, retry: () => setAttempt((n) => n + 1) }
}

function RepDetail({ entry, team }: { entry: BoardEntry; team: BoardEntry[] }) {
  const reduceMotion = useReducedMotion()
  const { insight, failed, retry } = useRepCoach(entry.user_id)

  const scored = team.filter((e) => e.avgScore >= 0)
  const compare = [
    { label: 'Avg score', you: entry.avgScore >= 0 ? entry.avgScore : 0, team: Math.round(mean(scored, (e) => e.avgScore)), unit: '%', max: 100 },
    { label: 'Best score', you: Math.max(0, entry.bestScore), team: Math.round(mean(team.filter((e) => e.bestScore >= 0), (e) => e.bestScore)), unit: '%', max: 100 },
    countMetric('Sessions', entry.sessions, mean(team, (e) => e.sessions), ''),
    countMetric('Streak', entry.streak, mean(team, (e) => e.streak), 'd'),
  ]

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="sn-v3-scrollbar overflow-hidden rounded-[16px] border border-[color:var(--line2)] bg-[color:var(--s1)] lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto"
      aria-label={`${entry.name} coaching profile`}
    >
      <header className="border-b border-[color:var(--line2)] px-6 py-5">
        <div className="flex items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-sn-sm font-bold text-white">
            {initials(entry.name)}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sn-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)]">{entry.name}</h3>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sn-sm text-[color:var(--t2)]">
              <span className="font-semibold text-[color:var(--t1)]">#{entry.rank} on the team</span>
              <span aria-hidden>·</span>
              <span className="tabular-nums">{entry.score.toLocaleString()} XP</span>
              <Change change={entry.change} />
            </p>
          </div>
        </div>
        {insight?.headline ? (
          <p className="mt-4 text-sn-sm font-medium leading-relaxed text-[color:var(--t1)]">{insight.headline}</p>
        ) : null}
      </header>

      <div className="space-y-6 px-6 py-5">
        <div>
          <SectionTitle icon={Users} shell={REP_KPI_ICON_SHELL.violet}>Compared with the team</SectionTitle>
          <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {compare.map((m) => (
              <div key={m.label}>
                <div className="flex items-baseline justify-between text-sn-xs">
                  <dt className="font-medium text-[color:var(--t2)]">{m.label}</dt>
                  <dd className="tabular-nums">
                    <span className="font-semibold text-[color:var(--t1)]">{m.you}{m.unit}</span>
                    <span className="text-[color:var(--t3)]"> · team {m.team}{m.unit}</span>
                  </dd>
                </div>
                <div className="relative mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color:var(--s4)]">
                  <div
                    className="h-full rounded-full bg-[color:var(--blue)]"
                    style={{ width: `${Math.min(100, (m.you / m.max) * 100)}%` }}
                  />
                  <span
                    className="absolute top-0 h-full w-0.5 bg-[color:var(--t2)]"
                    style={{ left: `${Math.min(100, (m.team / m.max) * 100)}%` }}
                    aria-hidden
                  />
                </div>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-sn-xs text-[color:var(--t3)]">The grey tick is the team average this period.</p>
        </div>

        {!insight && !failed ? (
          <div className="space-y-3" aria-busy>
            <span className="sr-only">Loading coaching insights</span>
            {[1, 2, 3].map((i) => <div key={i} className="h-24 rounded-[12px] sn-skeleton" />)}
          </div>
        ) : null}
        {failed ? (
          <p className="text-sn-sm text-[color:var(--t2)]">
            Coaching insights did not load.{' '}
            <button type="button" className="font-medium text-[color:var(--blue)] hover:underline" onClick={retry}>
              Retry
            </button>
          </p>
        ) : null}

        {insight && !hasCoaching(insight) ? (
          <div className="rounded-[12px] border border-dashed border-[color:var(--line2)] px-5 py-6 text-center">
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">No scored practice yet</p>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
              Strengths and gaps appear after {entry.name.split(' ')[0]} finishes a scored practice session.
            </p>
          </div>
        ) : null}

        {insight && hasCoaching(insight) ? (
          <>
            <div className="grid gap-4 xl:grid-cols-2">
              <InsightBlock
                icon={CheckCircle2}
                shell={REP_KPI_ICON_SHELL.emerald}
                title="Doing well"
                items={insight.doing_well}
                dot="bg-emerald-500"
                empty="Not enough scored practice yet to call out strengths."
              />
              <InsightBlock
                icon={AlertTriangle}
                shell={REP_KPI_ICON_SHELL.amber}
                title="Needs work"
                items={insight.needs_work ?? []}
                dot="bg-amber-500"
                empty="No repeated gaps in recent scored sessions."
              />
            </div>
            {insight.customer_fit_strengths?.length || insight.best_performance_window ? (
              <div className="grid gap-4 xl:grid-cols-2">
                {insight.customer_fit_strengths?.length ? (
                  <InsightBlock
                    icon={Target}
                    shell={REP_KPI_ICON_SHELL.violet}
                    title="Best fit customers"
                    items={insight.customer_fit_strengths}
                    dot="bg-violet-500"
                  />
                ) : null}
                {insight.best_performance_window ? (
                  <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                    <SectionTitle icon={Clock} shell={REP_KPI_ICON_SHELL.sky}>Best time to coach</SectionTitle>
                    <p className="mt-3 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">
                      {insight.best_performance_window}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}
            {insight.objections_focus.length ? (
              <InsightBlock
                icon={MessageSquareWarning}
                shell={REP_KPI_ICON_SHELL.orange}
                title="Objection handling"
                items={insight.objections_focus}
                dot="bg-orange-500"
              />
            ) : null}
            {insight.analysis ? (
              <div>
                <SectionTitle icon={Flame} shell={REP_KPI_ICON_SHELL.sky}>Summary</SectionTitle>
                <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">{insight.analysis}</p>
              </div>
            ) : null}
            {insight.coaching_actions.length ? (
              <div>
                <SectionTitle icon={ListChecks} shell={REP_KPI_ICON_SHELL.blue}>How to coach them</SectionTitle>
                <ol className="mt-3 space-y-2">
                  {insight.coaching_actions.map((action, i) => (
                    <li key={i} className="flex gap-3 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-bold tabular-nums text-[color:var(--t2)]">
                        {i + 1}
                      </span>
                      <span>{action}</span>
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

export function SectionTitle({
  icon: Icon,
  shell,
  children,
}: {
  icon: typeof Users
  shell: string
  children: React.ReactNode
}) {
  return (
    <h4 className="flex items-center gap-2 text-sn-sm font-semibold text-[color:var(--t1)]">
      <span className={cn('flex size-6 items-center justify-center rounded-md', shell)}>
        <Icon className="size-3.5" aria-hidden />
      </span>
      {children}
    </h4>
  )
}

export function InsightBlock({
  icon,
  shell,
  title,
  items,
  dot,
  empty,
}: {
  icon: typeof Users
  shell: string
  title: string
  items: string[]
  dot: string
  empty?: string
}) {
  return (
    <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
      <SectionTitle icon={icon} shell={shell}>{title}</SectionTitle>
      {items.length ? (
        <ul className="mt-3 space-y-2">
          {items.map((item, i) => (
            <li key={i} className="flex gap-2.5 text-sn-sm leading-relaxed text-[color:var(--t1)]/90">
              <span className={cn('mt-2 size-1.5 shrink-0 rounded-full', dot)} aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sn-sm text-[color:var(--t3)]">{empty}</p>
      )}
    </div>
  )
}
