'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import {
  TrendingUp, TrendingDown, Minus, Flame,
  Search, Sparkles, Target, ArrowUpRight, Zap, Loader2, UserCircle,
  Trophy, BarChart3, Gauge, Crown, Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
import { SkeletonLeaderboard } from '@/components/ui/skeletons'
import { DataTablePagination } from '@/components/ui/data-table-pagination'
import { api } from '@/lib/api/authFetch'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'

// ── Types ─────────────────────────────────────────────────────────────────────

interface LeaderboardEntry {
  user_id: string
  rank: number
  name: string
  avatar: string
  score: number       // XP total
  avgScore: number    // average score 0-100 or -1 if not available
  bestScore: number   // best session score 0-100 or -1
  streak: number
  sessions: number
  change: number
}

interface RankInsightResponse {
  headline: string
  subtitle: string
  graph_annotations: string[]
  deep_dive: { title: string; body: string }[]
  next_actions: string[]
}

interface PeerInsightResponse {
  target_name: string
  target_rank: number | null
  headline: string
  their_edge: string[]
  session_story: string
  your_playbook: string[]
  bridge_the_gap: string[]
}

/** Owner/admin coaching view (API: POST /api/gamification/leaderboard/insights/rep-coach) */
interface RepCoachInsightResponse {
  target_name: string
  target_team_rank: number | null
  headline: string
  doing_well: string[]
  objections_focus: string[]
  playbook_coaching: string[]
  analysis: string
  coaching_actions: string[]
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase()
}

function scoreHueClass(pct: number) {
  if (pct >= 75) return 'text-emerald-600 dark:text-emerald-400'
  if (pct >= 55) return 'text-sky-600 dark:text-sky-400'
  if (pct >= 40) return 'text-amber-600 dark:text-amber-400'
  return 'text-orange-600 dark:text-orange-400'
}

function xpPerSession(e: LeaderboardEntry): number {
  return e.sessions > 0 ? e.score / e.sessions : 0
}

function safeAvgScore(e: LeaderboardEntry): number {
  return e.avgScore >= 0 ? e.avgScore : 0
}

function safeBestScore(e: LeaderboardEntry): number {
  return e.bestScore >= 0 ? e.bestScore : 0
}

/** Users to benchmark against: everyone ranked above you; if you're #1, use the next tier below. */
function comparisonCohort(me: LeaderboardEntry, all: LeaderboardEntry[]): LeaderboardEntry[] {
  const sorted = [...all].sort((a, b) => a.rank - b.rank)
  const above = sorted.filter((e) => e.rank < me.rank)
  if (above.length > 0) return above.slice(0, 12)
  const below = sorted.filter((e) => e.rank > me.rank)
  return below.slice(0, 8)
}

interface InsightAxis {
  key: string
  label: string
  short: string
  you: number
  cohort: number
}

function buildInsightAxes(
  me: LeaderboardEntry,
  cohort: LeaderboardEntry[],
  caps: { maxXp: number; maxSess: number; maxStreak: number; maxEff: number },
): InsightAxis[] {
  const n = (v: number, cap: number) => (cap > 0 ? Math.round(Math.min(100, (v / cap) * 100)) : 0)

  const mean = (rows: LeaderboardEntry[], fn: (e: LeaderboardEntry) => number) =>
    rows.length ? rows.reduce((s, e) => s + fn(e), 0) / rows.length : 0

  const cohortVol = n(mean(cohort, (e) => e.sessions), caps.maxSess)
  const cohortXp = n(mean(cohort, (e) => e.score), caps.maxXp)
  const cohortStreak = n(mean(cohort, (e) => e.streak), caps.maxStreak)
  const cohortEff = n(mean(cohort, xpPerSession), caps.maxEff)
  const cohortAvg = Math.round(mean(cohort, safeAvgScore))
  const cohortBest = Math.round(mean(cohort, safeBestScore))

  return [
    {
      key: 'volume',
      label: 'Practice volume',
      short: 'Volume',
      you: n(me.sessions, caps.maxSess),
      cohort: cohortVol,
    },
    {
      key: 'avg',
      label: 'Average session score',
      short: 'Avg',
      you: Math.min(100, safeAvgScore(me)),
      cohort: Math.min(100, cohortAvg),
    },
    {
      key: 'peak',
      label: 'Peak performance',
      short: 'Peak',
      you: Math.min(100, safeBestScore(me)),
      cohort: Math.min(100, cohortBest),
    },
    {
      key: 'xp',
      label: 'Total XP',
      short: 'XP',
      you: n(me.score, caps.maxXp),
      cohort: cohortXp,
    },
    {
      key: 'streak',
      label: 'Streak discipline',
      short: 'Streak',
      you: n(me.streak, caps.maxStreak),
      cohort: cohortStreak,
    },
    {
      key: 'eff',
      label: 'XP per session',
      short: 'Efficiency',
      you: n(xpPerSession(me), caps.maxEff),
      cohort: cohortEff,
    },
  ]
}

function LeaderboardDualRadar({ axes }: { axes: InsightAxis[] }) {
  const gradId = useId().replace(/:/g, '')
  const size = 340
  const cx = size / 2
  const cy = size / 2
  const R = 118
  const n = axes.length
  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2
  const pt = (i: number, r: number) => ({
    x: cx + r * Math.cos(angle(i)),
    y: cy + r * Math.sin(angle(i)),
  })

  const poly = (vals: number[]) =>
    vals
      .map((v, i) => {
        const p = pt(i, R * Math.max(0.04, Math.min(1, v / 100)))
        return `${p.x},${p.y}`
      })
      .join(' ')

  const rings = [25, 50, 75, 100]
  const gridStroke = 'hsl(var(--border))'
  const axisStroke = 'hsl(var(--border))'
  const cohortFill = 'hsl(var(--muted) / 0.55)'
  const cohortStroke = 'hsl(var(--muted-foreground) / 0.55)'
  const labelFill = 'hsl(var(--muted-foreground))'
  const centerFill = 'hsl(var(--muted-foreground) / 0.85)'
  const subFill = 'hsl(var(--muted-foreground) / 0.75)'

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="mx-auto max-w-full">
      <defs>
        <radialGradient id={gradId} cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor="rgba(var(--sn-brand-red-rgb),0.5)" />
          <stop offset="100%" stopColor="rgba(var(--sn-brand-red-rgb),0.08)" />
        </radialGradient>
      </defs>
      {rings.map((r) => {
        const pts = axes
          .map((_, i) => {
            const p = pt(i, (R * r) / 100)
            return `${p.x},${p.y}`
          })
          .join(' ')
        return (
          <polygon key={r} points={pts} fill="none" stroke={gridStroke} strokeOpacity="0.7" strokeWidth="1" />
        )
      })}
      {axes.map((_, i) => {
        const p = pt(i, R)
        return (
          <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={axisStroke} strokeOpacity="0.8" strokeWidth="1" />
        )
      })}
      <polygon
        points={poly(axes.map((a) => a.cohort))}
        fill={cohortFill}
        stroke={cohortStroke}
        strokeWidth="1.5"
        strokeDasharray="4 3"
        strokeLinejoin="round"
      />
      <polygon
        points={poly(axes.map((a) => a.you))}
        fill={`url(#${gradId})`}
        stroke="rgb(var(--sn-brand-red-rgb))"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {axes.map((a, i) => {
        const p = pt(i, R + 36)
        const left = p.x < cx - 6
        const right = p.x > cx + 6
        const anchor = left ? 'end' : right ? 'start' : 'middle'
        return (
          <text key={a.key} x={p.x} y={p.y + 3} textAnchor={anchor} fontSize="8" fontWeight="700" fill={labelFill}>
            {a.short}
          </text>
        )
      })}
      <text x={cx} y={cy - 4} textAnchor="middle" fontSize="10" fontWeight="700" fill={centerFill}>
        YOU
      </text>
      <text x={cx} y={cy + 10} textAnchor="middle" fontSize="8" fontWeight="600" fill={subFill}>
        vs cohort
      </text>
    </svg>
  )
}

function LeaderboardInsightPanel({
  me,
  cohort,
  axes,
  leadingTheBoard,
  rankAi,
  rankAiLoading,
}: {
  me: LeaderboardEntry
  cohort: LeaderboardEntry[]
  axes: InsightAxis[]
  leadingTheBoard: boolean
  rankAi: RankInsightResponse | null
  rankAiLoading: boolean
}) {
  const gaps = useMemo(() => {
    const lines: { title: string; body: string; icon: 'target' | 'zap' | 'up' }[] = []
    const avgDelta = safeAvgScore(me) - (cohort.length ? cohort.reduce((s, e) => s + safeAvgScore(e), 0) / cohort.length : 0)
    const sessDelta = me.sessions - (cohort.length ? cohort.reduce((s, e) => s + e.sessions, 0) / cohort.length : 0)
    const xpDelta = me.score - (cohort.length ? cohort.reduce((s, e) => s + e.score, 0) / cohort.length : 0)

    if (leadingTheBoard) {
      lines.push({
        title: 'You are setting the pace',
        body:
          'Keep stacking high-quality sessions. Your benchmark now is consistency — protect your streak and chase a new personal best score.',
        icon: 'up',
      })
      return lines
    }

    if (avgDelta < -3) {
      lines.push({
        title: 'Close the quality gap',
        body: `People ahead of you average higher session scores. Finish more scored practice runs and debrief each one — small lifts in tonality and objections compound your XP.`,
        icon: 'target',
      })
    }
    if (sessDelta < -1) {
      lines.push({
        title: 'Volume compounds rank',
        body: `The cohort above you logs more practice time on average. Add one extra focused session per week — XP and muscle memory both scale with reps.`,
        icon: 'zap',
      })
    }
    if (xpDelta < 0 && avgDelta >= -3) {
      lines.push({
        title: 'Earn XP faster per session',
        body:
          'Higher scored sessions award more XP. Aim for stronger closes on objections and balanced talk/listen — that moves both rank and skill.',
        icon: 'up',
      })
    }
    if (lines.length === 0) {
      lines.push({
        title: 'You are competitive with the top tier',
        body:
          'Your stats sit near the benchmark cohort. Edge out the next rank by protecting streak days and pushing your best session score a few points higher.',
        icon: 'target',
      })
    }
    return lines
  }, [me, cohort, leadingTheBoard])

  const insightCards = rankAi?.deep_dive?.length
    ? rankAi.deep_dive
    : gaps.map((g) => ({ title: g.title, body: g.body }))

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(260px,360px)_1fr]">
      <div className="relative flex flex-col items-center justify-start rounded-2xl border border-border dark:border-white/10 bg-muted/35 dark:bg-black/25 p-5">
        <p className="mb-1 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Skill shape</p>
        <p className="mb-3 max-w-xs text-center text-[11px] text-muted-foreground">
          Solid = you · dashed = average of {leadingTheBoard ? 'the next ranks' : 'people ranked above you'}
        </p>
        {(rankAiLoading || (rankAi?.graph_annotations?.length ?? 0) > 0) && (
          <div className="absolute left-2 top-14 z-10 max-w-[min(100%,220px)] rounded-xl border border-violet-500/35 bg-card/95 dark:bg-[color:var(--sn-surface-dark-1)]/95 p-3 shadow-lg backdrop-blur-sm sm:left-3 sm:top-16">
            <p className="mb-2 flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
              {rankAiLoading ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" /> AI is reading your chart…
                </>
              ) : (
                <>
                  <Sparkles className="h-3 w-3" /> Why you sit here
                </>
              )}
            </p>
            {!rankAiLoading &&
              rankAi?.graph_annotations?.slice(0, 5).map((line, i) => (
                <p key={i} className="mb-2 text-[11px] leading-snug text-foreground/90 dark:text-zinc-300 last:mb-0">
                  <span className="mr-1 font-bold text-violet-700/90 dark:text-violet-200/90">{i + 1}.</span>
                  {line}
                </p>
              ))}
          </div>
        )}
        <LeaderboardDualRadar axes={axes} />
        <div className="mt-4 flex w-full flex-wrap justify-center gap-4 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-[color:rgb(var(--sn-brand-red-rgb))]" /> You
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm border border-dashed border-slate-400 bg-slate-500/20" /> Cohort avg.
          </span>
        </div>
      </div>
      <div className="space-y-4">
        {(rankAi?.headline || rankAi?.subtitle) && (
          <div className="rounded-xl border border-border dark:border-white/10 bg-muted/35 dark:bg-black/30 px-4 py-3">
            {rankAi?.headline ? (
              <h3 className="text-base font-bold leading-snug text-foreground dark:text-zinc-50">{rankAi.headline}</h3>
            ) : null}
            {rankAi?.subtitle ? (
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground dark:text-zinc-400">{rankAi.subtitle}</p>
            ) : null}
          </div>
        )}
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground dark:text-zinc-100">
            <Sparkles className="h-4 w-4 text-violet-400" />
            Competitive insights
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground dark:text-zinc-400">
            Rank is driven by <strong className="text-foreground dark:text-zinc-200">XP</strong>, which rewards training volume and how well you
            score each session. Here’s how you compare to {leadingTheBoard ? 'the field chasing you' : 'people ahead of you'}.
          </p>
        </div>
        <ul className="space-y-3">
          {insightCards.map((g, i) => (
            <li
              key={i}
              className="flex gap-3 rounded-xl border border-border dark:border-white/10 bg-muted/35 dark:bg-black/20 px-4 py-3"
              style={{ borderLeftWidth: 3, borderLeftColor: 'var(--sn-red, rgb(var(--sn-brand-red-rgb)))' }}
            >
              <div className="mt-0.5 text-primary">
                {rankAi?.deep_dive?.length ? (
                  <Sparkles className="h-4 w-4 text-violet-400" />
                ) : gaps[i]?.icon === 'target' ? (
                  <Target className="h-4 w-4" />
                ) : gaps[i]?.icon === 'zap' ? (
                  <Zap className="h-4 w-4" />
                ) : (
                  <ArrowUpRight className="h-4 w-4" />
                )}
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground dark:text-zinc-100">{g.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground dark:text-zinc-400">{g.body}</p>
              </div>
            </li>
          ))}
        </ul>
        {rankAi?.next_actions && rankAi.next_actions.length > 0 ? (
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-4 py-3 text-sm text-foreground/90 dark:text-zinc-300">
            <strong className="text-emerald-700 dark:text-emerald-200">Your next moves (AI)</strong>
            <ul className="mt-2 list-inside list-disc space-y-1.5 text-foreground/90 dark:text-zinc-300">
              {rankAi.next_actions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-3 text-sm text-foreground/90 dark:text-zinc-300">
            <strong className="text-emerald-700 dark:text-emerald-200">Move the needle:</strong> stack sessions with scores above your average,
            keep daily streaks alive, and re-run weak scenarios after each debrief — that’s how leaders widen the gap.
          </div>
        )}
      </div>
    </div>
  )
}

// ── Sub-components ────────────────────────────────────────────────────────────

function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className="inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-md border border-border bg-muted/60 px-2 text-xs font-bold tabular-nums text-foreground"
      aria-label={`Rank ${rank}`}
    >
      #{rank}
    </span>
  )
}

function ChangeIndicator({ change }: { change: number }) {
  if (change > 0) return (
    <div className="flex items-center gap-1 text-xs font-bold text-success">
      <TrendingUp className="h-3 w-3" /><span>+{change}</span>
    </div>
  )
  if (change < 0) return (
    <div className="flex items-center gap-1 text-xs font-bold text-destructive">
      <TrendingDown className="h-3 w-3" /><span>{change}</span>
    </div>
  )
  return (
    <div className="flex items-center gap-1 text-xs font-bold text-muted-foreground">
      <Minus className="h-3 w-3" /><span>0</span>
    </div>
  )
}

// ── Podium card (dark, themed) ────────────────────────────────────────────────

function PodiumCard({
  p,
  isMe,
  showYouBadge,
  podiumPlace,
  onOpen,
}: {
  p: LeaderboardEntry
  isMe: boolean
  /** When false (e.g. owner viewing team board), never show the "You" chip — owners are not ranked here. */
  showYouBadge: boolean
  podiumPlace: 1 | 2 | 3
  onOpen: () => void
}) {
  const xpPerSess = p.sessions > 0 ? Math.round(p.score / p.sessions) : 0
  const placeStyles =
    podiumPlace === 1
      ? 'border-amber-500/35 bg-gradient-to-b from-amber-500/[0.12] to-transparent shadow-[0_0_40px_-8px_rgba(245,158,11,0.35)] md:min-h-[320px] md:scale-[1.02] md:z-10'
      : podiumPlace === 2
        ? 'border-slate-500/25 bg-gradient-to-b from-slate-500/[0.08] to-transparent md:min-h-[280px]'
        : 'border-amber-800/30 bg-gradient-to-b from-amber-950/20 to-transparent md:min-h-[260px]'

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`
        relative flex w-full flex-col justify-between rounded-2xl border p-5 text-left shadow-lg
        transition-all duration-300 hover:-translate-y-1 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50
        ${placeStyles}
        ${isMe ? 'ring-1 ring-primary/30' : ''}
      `}
    >
      <div className="mb-4 flex items-center gap-2">
        <span
          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
            podiumPlace === 1
              ? 'bg-amber-500/20 text-amber-300'
              : podiumPlace === 2
                ? 'bg-slate-500/20 text-slate-300'
                : 'bg-amber-900/40 text-amber-600 dark:text-amber-500'
          }`}
          aria-hidden
        >
          {podiumPlace === 1 ? <Crown className="h-4 w-4" /> : <Trophy className="h-4 w-4" />}
        </span>
        <RankBadge rank={p.rank} />
        {isMe && showYouBadge && (
          <span className="ml-auto rounded-full bg-primary/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
            You
          </span>
        )}
      </div>

      <div className="mb-5 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white shadow-inner ${
              podiumPlace === 1 ? 'bg-gradient-to-br from-amber-500 to-amber-700' : 'bg-gradient-to-br from-primary to-primary/80'
            }`}
          >
            {initials(p.name)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-bold tracking-tight text-foreground">{p.name}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
              <BarChart3 className="h-3 w-3 opacity-70" />
              {p.sessions.toLocaleString()} practice sessions
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-border/70 dark:border-white/5 bg-muted/35 dark:bg-black/20 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-1 font-medium text-muted-foreground">
            <Gauge className="h-3.5 w-3.5 opacity-70" /> Avg score
          </span>
          <span
            className={`font-bold tabular-nums ${p.avgScore >= 0 ? scoreHueClass(p.avgScore) : 'text-muted-foreground'}`}
          >
            {p.avgScore >= 0 ? `${p.avgScore}%` : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-muted-foreground">Best session</span>
          <span className="font-bold tabular-nums text-foreground">
            {p.bestScore >= 0 ? `${p.bestScore}%` : '—'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-muted-foreground">Total XP</span>
          <span className="font-bold tabular-nums text-primary">{p.score.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">XP / session</span>
          <span className="font-semibold tabular-nums text-foreground/90 dark:text-zinc-300">{xpPerSess.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between border-t border-border/70 dark:border-white/5 pt-2 text-xs">
          <span className="font-medium text-muted-foreground">Rank Δ</span>
          <ChangeIndicator change={p.change} />
        </div>
      </div>
      <p className="mt-3 text-center text-[10px] font-medium text-muted-foreground/80">
        {showYouBadge ? 'Tap for AI profile' : 'Tap for coaching profile'}
      </p>
    </button>
  )
}

// ── Podium skeleton ───────────────────────────────────────────────────────────

function PodiumSkeleton() {
  return (
    <div className="mb-8">
      <div className="mb-4 h-5 w-48 animate-pulse rounded bg-muted" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-end md:gap-5">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className={`space-y-4 rounded-2xl border border-border bg-card/80 p-6 shadow-sm ${i === 2 ? 'md:min-h-[300px]' : 'md:min-h-[260px]'}`}
          >
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-muted animate-pulse" />
              <div className="h-5 w-12 rounded bg-muted animate-pulse" />
            </div>
            <div className="flex items-center gap-3">
              <div className="h-14 w-14 rounded-2xl bg-muted animate-pulse" />
              <div className="flex-1 space-y-2">
                <div className="h-5 w-28 rounded bg-muted animate-pulse" />
                <div className="h-3 w-20 rounded bg-muted animate-pulse" />
              </div>
            </div>
            <div className="space-y-2 rounded-xl border border-border/50 bg-muted/30 p-3">
              {[1, 2, 3, 4].map((j) => (
                <div key={j} className="flex justify-between">
                  <div className="h-3 w-20 rounded bg-muted animate-pulse" />
                  <div className="h-3 w-10 rounded bg-muted animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function LeaderboardPage() {
  const [timeFilter] = useState<'all' | 'week' | 'month'>('all')
  const { user, getToken } = useAuthStore()
  const { initialized, initialize, summary } = useGamificationStore()

  /** Owners/admins see only their org's sales reps (team-scoped); reps keep the global board. */
  const isOwnerLeaderboard = user?.role === 'owner' || user?.role === 'admin'

  const [leaderboardData, setLeaderboardData] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [uiRange, setUiRange] = useState<'week' | 'month' | 'year'>('week')
  const [leaderboardPage, setLeaderboardPage] = useState(1)
  const LEADERBOARD_PER_PAGE = 12

  useEffect(() => {
    if (user && !initialized) initialize().catch(console.error)
  }, [user, initialized, initialize])

  useEffect(() => {
    if (!user) return
    const fetchLeaderboard = async () => {
      setLoading(true)
      try {
        const token = await getToken()
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
        const path = isOwnerLeaderboard
          ? '/api/gamification/leaderboard/team'
          : '/api/gamification/leaderboard'
        const res = await fetch(`${apiUrl}${path}`, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        })
        if (!res.ok) throw new Error('Failed to fetch leaderboard')
        const data = await res.json()
        setLeaderboardData(data.map((entry: any, index: number) => ({
          user_id: entry.user_id || '',
          rank:    entry.rank || index + 1,
          name:    entry.name || entry.user_name || 'Unknown',
          avatar:  '👤',
          score:   entry.xp_total || entry.total_points || 0,
          // Show real avg score only if > 0 (exclude unscored sessions)
          avgScore: entry.average_score > 0 ? Math.round(entry.average_score) : -1,
          bestScore: entry.best_score > 0 ? Math.round(entry.best_score) : -1,
          streak:  entry.streak_current || entry.streak || 0,
          sessions: entry.total_sessions || 0,
          change:  entry.previous_rank != null ? (entry.previous_rank - (entry.rank || index + 1)) : 0,
        })))
      } catch {
        setLeaderboardData([])
      } finally {
        setLoading(false)
      }
    }
    fetchLeaderboard()
  }, [user, getToken, timeFilter, isOwnerLeaderboard])

  const currentUserId = user?.id ?? ''
  const myEntry = useMemo(
    () => leaderboardData.find((e) => e.user_id === currentUserId),
    [leaderboardData, currentUserId]
  )
  const top3 = useMemo(
    () => [...leaderboardData].sort((a, b) => a.rank - b.rank).slice(0, 3),
    [leaderboardData]
  )

  /** Visual podium order: #2 · #1 · #3 (gold center, elevated). */
  const podiumSteps = useMemo(() => {
    const sorted = [...top3].sort((a, b) => a.rank - b.rank)
    if (sorted.length === 3) {
      return [
        { entry: sorted[1]!, place: 2 as const },
        { entry: sorted[0]!, place: 1 as const },
        { entry: sorted[2]!, place: 3 as const },
      ]
    }
    if (sorted.length === 2) {
      return [
        { entry: sorted[1]!, place: 2 as const },
        { entry: sorted[0]!, place: 1 as const },
      ]
    }
    if (sorted.length === 1) {
      return [{ entry: sorted[0]!, place: 1 as const }]
    }
    return []
  }, [top3])
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return q ? leaderboardData.filter((r) => r.name.toLowerCase().includes(q)) : leaderboardData
  }, [leaderboardData, searchQuery])

  const leaderboardTotalPages = Math.max(1, Math.ceil(filteredRows.length / LEADERBOARD_PER_PAGE))
  const paginatedLeaderboardRows = useMemo(() => {
    const start = (leaderboardPage - 1) * LEADERBOARD_PER_PAGE
    return filteredRows.slice(start, start + LEADERBOARD_PER_PAGE)
  }, [filteredRows, leaderboardPage])

  useEffect(() => {
    setLeaderboardPage(1)
  }, [searchQuery])

  useEffect(() => {
    if (leaderboardPage > leaderboardTotalPages) setLeaderboardPage(leaderboardTotalPages)
  }, [leaderboardPage, leaderboardTotalPages])

  const boardCaps = useMemo(() => {
    if (!leaderboardData.length) return { maxXp: 1, maxSess: 1, maxStreak: 1, maxEff: 1 }
    const maxXp = Math.max(1, ...leaderboardData.map((e) => e.score))
    const maxSess = Math.max(1, ...leaderboardData.map((e) => e.sessions))
    const maxStreak = Math.max(1, ...leaderboardData.map((e) => e.streak))
    const maxEff = Math.max(1, ...leaderboardData.map(xpPerSession))
    return { maxXp, maxSess, maxStreak, maxEff }
  }, [leaderboardData])

  const teamPulse = useMemo(() => {
    if (!isOwnerLeaderboard || leaderboardData.length === 0) return null
    const withAvg = leaderboardData.filter((e) => e.avgScore >= 0)
    const avgTeam = withAvg.length
      ? Math.round(withAvg.reduce((s, e) => s + e.avgScore, 0) / withAvg.length)
      : null
    const top = [...leaderboardData].sort((a, b) => a.rank - b.rank)[0]
    const totalXp = leaderboardData.reduce((s, e) => s + e.score, 0)
    return { count: leaderboardData.length, avgTeam, topName: top?.name ?? '—', totalXp }
  }, [isOwnerLeaderboard, leaderboardData])

  const insightPayload = useMemo(() => {
    if (isOwnerLeaderboard) return null
    if (!myEntry || leaderboardData.length === 0) return null
    let cohort = comparisonCohort(myEntry, leaderboardData)
    if (cohort.length === 0 && leaderboardData.length > 1) {
      cohort = leaderboardData.filter((e) => e.user_id !== myEntry.user_id).slice(0, 8)
    }
    if (cohort.length === 0) return null
    const axes = buildInsightAxes(myEntry, cohort, boardCaps)
    return {
      cohort,
      axes,
      leadingTheBoard: myEntry.rank === 1,
    }
  }, [isOwnerLeaderboard, myEntry, leaderboardData, boardCaps])

  const [rankAi, setRankAi] = useState<RankInsightResponse | null>(null)
  const [rankAiLoading, setRankAiLoading] = useState(false)
  const [peerOpen, setPeerOpen] = useState(false)
  const [peerTargetId, setPeerTargetId] = useState<string | null>(null)
  const [peerInsight, setPeerInsight] = useState<PeerInsightResponse | null>(null)
  const [coachInsight, setCoachInsight] = useState<RepCoachInsightResponse | null>(null)
  const [peerLoading, setPeerLoading] = useState(false)

  useEffect(() => {
    if (isOwnerLeaderboard) return
    if (!user?.id || !myEntry || !insightPayload) return
    let cancelled = false
    ;(async () => {
      setRankAi(null)
      setRankAiLoading(true)
      const res = await api.post<RankInsightResponse>('/api/gamification/leaderboard/insights/rank', {
        viewer_rank: myEntry.rank,
        viewer_xp: myEntry.score,
        viewer_sessions: myEntry.sessions,
        viewer_avg_score: myEntry.avgScore >= 0 ? myEntry.avgScore : 0,
        viewer_best_score: myEntry.bestScore >= 0 ? myEntry.bestScore : 0,
        viewer_streak: myEntry.streak,
        cohort_label: insightPayload.leadingTheBoard ? 'below_tier' : 'above_you',
        leading_the_board: insightPayload.leadingTheBoard,
        axes: insightPayload.axes.map((a) => ({
          key: a.key,
          label: a.label,
          you: a.you,
          cohort: a.cohort,
        })),
      })
      if (!cancelled) {
        if (res.data) setRankAi(res.data)
        setRankAiLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isOwnerLeaderboard, user?.id, myEntry, insightPayload])

  useEffect(() => {
    if (!peerOpen || !peerTargetId) return
    let cancelled = false
    ;(async () => {
      setPeerLoading(true)
      if (isOwnerLeaderboard) {
        setPeerInsight(null)
        const res = await api.post<RepCoachInsightResponse>('/api/gamification/leaderboard/insights/rep-coach', {
          target_user_id: peerTargetId,
        })
        if (!cancelled) {
          if (res.data) setCoachInsight(res.data)
          setPeerLoading(false)
        }
      } else {
        setCoachInsight(null)
        const res = await api.post<PeerInsightResponse>('/api/gamification/leaderboard/insights/peer', {
          target_user_id: peerTargetId,
        })
        if (!cancelled) {
          if (res.data) setPeerInsight(res.data)
          setPeerLoading(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [peerOpen, peerTargetId, isOwnerLeaderboard])

  const openPeerProfile = useCallback((row: LeaderboardEntry) => {
    setPeerTargetId(row.user_id)
    setPeerInsight(null)
    setCoachInsight(null)
    setPeerOpen(true)
  }, [])

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="h-full w-full overflow-y-auto bg-background font-sans">
          <div className="mx-auto w-full max-w-6xl px-6 lg:px-8 py-8 pb-20">

          {/* ── Header ── */}
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
            <TrainingFlowBackButton href="/home" ariaLabel="Back to dashboard" className="mt-0.5" />
            <div className="min-w-0">
              <h1 className="sn-page-title text-foreground">Leaderboard</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {isOwnerLeaderboard
                  ? 'Team practice rankings for your sales reps — open a profile for objections, playbook alignment, and coaching ideas.'
                  : 'See where you stand — and what separates top performers from the rest'}
              </p>
            </div>
          </div>

          {/* ── Hero: owner team overview (no personal rank — owners are not on this board) ── */}
          {currentUserId && isOwnerLeaderboard && (
            <div className="relative mb-8 overflow-hidden rounded-2xl border border-border shadow-xl dark:border-white/10">
              <div className="sn-aurora-hero pointer-events-none absolute inset-0 opacity-[0.18] dark:opacity-[0.35]" />
              <div className="sn-panel-dark-only relative bg-gradient-to-br from-slate-100 via-card to-slate-200/50 px-5 py-6 sm:px-8 sm:py-7">
                <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-violet-800 text-base font-bold text-white shadow-lg ring-2 ring-violet-500/25">
                      <Users className="h-7 w-7" aria-hidden />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                        Your team
                      </p>
                      <p className="mt-0.5 text-lg font-bold tracking-tight text-foreground dark:text-zinc-100">
                        Sales rep practice leaderboard
                      </p>
                      <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground dark:text-zinc-500">
                        Rankings include only sales reps in your organization (team order by XP). You are not listed here —
                        use this view to coach and prioritize training.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-800 dark:text-violet-200">
                    <Users className="h-3.5 w-3.5" />
                    Team scope
                  </span>
                </div>
                {teamPulse && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4">
                    {[
                      {
                        label: 'Reps on board',
                        value: String(teamPulse.count),
                        sub: 'Sales reps in your org',
                        accent: 'text-primary',
                        icon: Users,
                      },
                      {
                        label: 'Team avg score',
                        value: teamPulse.avgTeam != null ? `${teamPulse.avgTeam}%` : '—',
                        sub: 'Across scored sessions',
                        accent: teamPulse.avgTeam != null ? scoreHueClass(teamPulse.avgTeam) : 'text-muted-foreground',
                        icon: Gauge,
                      },
                      {
                        label: 'Team XP (sum)',
                        value: teamPulse.totalXp.toLocaleString(),
                        sub: 'Lifetime practice XP',
                        accent: 'text-foreground dark:text-zinc-100',
                        icon: Zap,
                      },
                      {
                        label: 'Top rep',
                        value: teamPulse.topName,
                        sub: 'By team XP rank',
                        accent: 'text-amber-700 dark:text-amber-300',
                        icon: Trophy,
                      },
                    ].map((cell) => (
                      <div
                        key={cell.label}
                        className="rounded-xl border border-border bg-white/70 px-4 py-3 backdrop-blur-sm transition-colors hover:bg-white/90 dark:border-white/10 dark:bg-black/25 dark:hover:border-white/15"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {cell.label}
                          </span>
                          <cell.icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                        </div>
                        <p className={`mt-1 truncate text-2xl font-black tabular-nums tracking-tight ${cell.accent}`}>
                          {cell.value}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{cell.sub}</p>
                      </div>
                    ))}
                  </div>
                )}
                {!loading && leaderboardData.length === 0 && (
                  <div className="mt-5 rounded-xl border border-dashed border-border bg-muted/40 px-4 py-4 dark:border-white/15">
                    <p className="text-sm font-semibold text-foreground dark:text-zinc-100">No reps to show yet</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Invite sales reps to your workspace so they appear on this team board.
                    </p>
                    <Button asChild className="mt-3">
                      <Link href="/team/invite">Invite team members</Link>
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Hero: your competitive snapshot (sales reps / global board) ── */}
          {currentUserId && !isOwnerLeaderboard && (summary || myEntry) && (
            <div className="relative mb-8 overflow-hidden rounded-2xl border border-border shadow-xl dark:border-white/10">
              <div className="sn-aurora-hero pointer-events-none absolute inset-0 opacity-[0.18] dark:opacity-[0.35]" />
              <div className="sn-panel-dark-only relative bg-gradient-to-br from-slate-100 via-card to-slate-200/50 px-5 py-6 sm:px-8 sm:py-7">
                <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary/80 text-base font-bold text-white shadow-lg ring-2 ring-primary/20 dark:from-[rgb(var(--sn-brand-red-rgb))] dark:to-[color:var(--sn-red-hover)] dark:ring-white/10"
                    >
                      {initials((myEntry?.name ?? user?.user_metadata?.full_name) || 'You')}
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                        Your live snapshot
                      </p>
                      <p className="mt-0.5 text-lg font-bold tracking-tight text-foreground dark:text-zinc-100">
                        {myEntry?.name?.split(' ')[0] ?? 'You'} · ranked on scored practice
                      </p>
                      <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground dark:text-zinc-500">
                        XP ranks everyone; avg score shows call quality. Stack both to climb — use the comparison panel
                        below for where to focus.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-800 dark:text-violet-200">
                    <Sparkles className="h-3.5 w-3.5" />
                    2026 benchmark
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4">
                  {[
                    {
                      label: 'Rank',
                      value: `#${myEntry?.rank ?? summary?.rank ?? '—'}`,
                      sub: 'Global board',
                      accent: 'text-primary',
                      icon: Trophy,
                    },
                    {
                      label: 'Lifetime XP',
                      value: (myEntry?.score ?? summary?.xp_total ?? 0).toLocaleString(),
                      sub: 'From scored sessions',
                      accent: 'text-foreground dark:text-zinc-100',
                      icon: Zap,
                    },
                    {
                      label: 'Avg score',
                      value:
                        myEntry && myEntry.avgScore >= 0 ? `${myEntry.avgScore}%` : summary?.average_score != null ? `${summary.average_score}%` : '—',
                      sub: 'Session quality',
                      accent:
                        myEntry && myEntry.avgScore >= 0
                          ? scoreHueClass(myEntry.avgScore)
                          : 'text-muted-foreground dark:text-zinc-300',
                      icon: Gauge,
                    },
                    {
                      label: 'Streak',
                      value: `${myEntry?.streak ?? summary?.streak_current ?? 0}d`,
                      sub: 'Keep practice daily',
                      accent: 'text-orange-600 dark:text-orange-400',
                      icon: Flame,
                    },
                  ].map((cell) => (
                    <div
                      key={cell.label}
                      className="rounded-xl border border-border bg-white/70 px-4 py-3 backdrop-blur-sm transition-colors hover:bg-white/90 dark:border-white/10 dark:bg-black/25 dark:hover:border-white/15"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {cell.label}
                        </span>
                        <cell.icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      </div>
                      <p className={`mt-1 text-2xl font-black tabular-nums tracking-tight ${cell.accent}`}>{cell.value}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{cell.sub}</p>
                    </div>
                  ))}
                </div>
                {myEntry && myEntry.sessions > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4 text-xs text-muted-foreground dark:border-white/10">
                    <span className="rounded-md bg-muted/80 px-2 py-1 font-medium dark:bg-white/5 dark:text-zinc-400">
                      XP / session ≈{' '}
                      <strong className="text-foreground dark:text-zinc-200">
                        {Math.round(myEntry.score / myEntry.sessions).toLocaleString()}
                      </strong>
                    </span>
                    {myEntry.bestScore >= 0 && (
                      <span className="rounded-md bg-muted/80 px-2 py-1 font-medium dark:bg-white/5 dark:text-zinc-400">
                        Peak session <strong className="text-foreground dark:text-zinc-200">{myEntry.bestScore}%</strong>
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Top 3 Podium (2 · 1 · 3 visual order) ── */}
          {loading ? (
            <PodiumSkeleton />
          ) : isOwnerLeaderboard && leaderboardData.length === 0 ? null : (
            <div className="mb-8">
              <div className="mb-4 flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-[0.15em] text-muted-foreground">Top performers</h2>
                  <p className="mt-1 text-sm text-muted-foreground/90 dark:text-zinc-400">
                    {isOwnerLeaderboard
                      ? 'Center = #1 on your team. Open a rep for objections, playbook notes, and coaching ideas.'
                      : 'Center = rank #1. Open any card for an AI breakdown of their edge and your playbook.'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-end md:gap-5">
                {podiumSteps.map(({ entry: p, place }) => (
                  <PodiumCard
                    key={p.user_id}
                    p={p}
                    isMe={p.user_id === currentUserId}
                    showYouBadge={!isOwnerLeaderboard}
                    podiumPlace={place}
                    onOpen={() => openPeerProfile(p)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* ── AI-style competitive insights (replaces badges) ── */}
          {!loading && insightPayload && myEntry && (
            <div className="sn-panel-dark-only mb-8 overflow-hidden rounded-2xl border border-border bg-card shadow-xl dark:border-white/10">
              <div className="border-b border-border bg-card px-5 py-4 dark:border-white/10 dark:bg-transparent sm:px-6 sm:py-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold tracking-tight text-foreground dark:text-zinc-100">
                      How you compare
                    </h2>
                    <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground dark:text-zinc-400">
                      Rank reflects <strong className="text-foreground dark:text-zinc-200">lifetime XP</strong> from
                      training. This view maps your habits against people ahead of you (or the next tier if you&apos;re
                      #1) so you can see <em className="text-foreground/90 dark:text-zinc-300">why</em> the board orders
                      the way it does — not just who is on top.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-violet-800 dark:text-violet-200">
                    <Sparkles className="h-3.5 w-3.5" />
                    Insight engine
                  </span>
                </div>
              </div>
              <div className="p-5 sm:p-6">
                <LeaderboardInsightPanel
                  me={myEntry}
                  cohort={insightPayload.cohort}
                  axes={insightPayload.axes}
                  leadingTheBoard={insightPayload.leadingTheBoard}
                  rankAi={rankAi}
                  rankAiLoading={rankAiLoading}
                />
              </div>
            </div>
          )}

          {!loading && myEntry && !insightPayload && leaderboardData.length > 0 && (
            <div className="mb-8 rounded-2xl border border-dashed border-border bg-muted/40 px-5 py-6 text-center text-sm text-muted-foreground dark:border-white/15 dark:bg-muted/20">
              Add more practice sessions and peers to unlock the full comparison chart — we need a benchmark cohort to
              plot you against.
            </div>
          )}

          {/* ── Full Leaderboard Table ── */}
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            {/* Toolbar */}
            <div className="flex flex-col items-center justify-between gap-4 border-b border-border p-5 md:flex-row">
              <div className="flex items-center rounded-full bg-muted p-1 gap-1">
                {(['week', 'month', 'year'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setUiRange(k)}
                    className={`
                      rounded-full px-5 py-1.5 text-sm font-semibold transition-all duration-150
                      ${uiRange === k
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground hover:bg-card'
                      }
                    `}
                  >
                    {k.charAt(0).toUpperCase() + k.slice(1)}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-64">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-10 w-full rounded-full border border-border bg-muted/60 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"
                />
              </div>
            </div>

            <p className="border-b border-border px-5 py-2 text-center text-[11px] text-muted-foreground md:text-left">
              <UserCircle className="mr-1 inline h-3.5 w-3.5 align-text-bottom opacity-70" />
              {isOwnerLeaderboard ? (
                <>
                  Tap any row for a <strong className="text-foreground">coaching profile</strong> — objections, playbook,
                  what&apos;s working, and how you can help them train.
                </>
              ) : (
                <>
                  Tap any row for an <strong className="text-foreground">AI coach profile</strong> — strengths, session
                  story, and your playbook to close the gap.
                </>
              )}
            </p>

            {/* Table */}
            <div className="overflow-x-auto">
              {loading ? (
                <div className="p-6">
                  <SkeletonLeaderboard rows={8} />
                </div>
              ) : (
                <>
                  <table className="w-full min-w-[720px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-border bg-muted/50">
                        <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          {isOwnerLeaderboard ? 'Team rank' : 'Rank'}
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Name
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Sessions
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Avg. score
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          XP earned
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Streak
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Change
                        </th>
                        <th className="px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Best score
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedLeaderboardRows.map((row, idx) => {
                        const isMe = row.user_id === currentUserId
                        const highlightSelf = isMe && !isOwnerLeaderboard
                        return (
                          <tr
                            key={row.user_id || `${row.rank}-${idx}`}
                            role="button"
                            tabIndex={0}
                            onClick={() => openPeerProfile(row)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                openPeerProfile(row)
                              }
                            }}
                            className={`
                              cursor-pointer border-b border-border/40 transition-colors
                              ${highlightSelf ? 'bg-primary/[0.06] hover:bg-primary/[0.12]' : 'even:bg-muted/20 hover:bg-muted/70'}
                            `}
                          >
                            <td className="px-5 py-3.5 align-middle">
                              <RankBadge rank={row.rank} />
                            </td>
                            <td className="px-5 py-3.5 align-middle">
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                                  {initials(row.name)}
                                </div>
                                <span
                                  className={`truncate text-sm font-semibold ${highlightSelf ? 'text-primary' : 'text-foreground'}`}
                                >
                                  {row.name}
                                  {highlightSelf && (
                                    <span className="ml-1.5 text-[10px] font-black uppercase tracking-wide text-primary/80">
                                      (You)
                                    </span>
                                  )}
                                </span>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 align-middle tabular-nums text-sm text-muted-foreground">
                              {row.sessions}
                            </td>
                            <td className="px-5 py-3.5 align-middle tabular-nums">
                              {row.avgScore >= 0 ? (
                                <span className="text-sm font-medium text-foreground">{row.avgScore}%</span>
                              ) : (
                                <span className="text-sm text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="px-5 py-3.5 align-middle">
                              <span className="text-sm font-bold tabular-nums text-foreground">
                                {row.score.toLocaleString()}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 align-middle">
                              <div className="flex items-center gap-1.5">
                                <Flame className="h-4 w-4 fill-primary text-primary" />
                                <span className="text-sm font-medium tabular-nums text-muted-foreground">
                                  {row.streak}d
                                </span>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 align-middle">
                              <ChangeIndicator change={row.change} />
                            </td>
                            <td className="px-5 py-3.5 align-middle tabular-nums">
                              {row.bestScore >= 0 ? (
                                <span className="text-sm font-medium text-foreground">{row.bestScore}%</span>
                              ) : (
                                <span className="text-sm text-muted-foreground">—</span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                      {filteredRows.length === 0 && !loading && (
                        <tr>
                          <td colSpan={8} className="py-14 text-center text-sm text-muted-foreground">
                            {searchQuery ? (
                              `No results for "${searchQuery}"`
                            ) : isOwnerLeaderboard ? (
                              <span>
                                No sales reps on your team yet.{' '}
                                <Link href="/team/invite" className="font-semibold text-primary underline underline-offset-2">
                                  Invite team members
                                </Link>{' '}
                                to see rankings here.
                              </span>
                            ) : (
                              'No leaderboard data yet.'
                            )}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  <DataTablePagination
                    currentPage={leaderboardPage}
                    totalPages={leaderboardTotalPages}
                    totalItems={filteredRows.length}
                    itemsPerPage={LEADERBOARD_PER_PAGE}
                    onPageChange={setLeaderboardPage}
                  />
                </>
              )}
            </div>
          </div>

          </div>

          <Dialog
            open={peerOpen}
            onOpenChange={(o) => {
              setPeerOpen(o)
              if (!o) {
                setPeerTargetId(null)
                setPeerInsight(null)
                setCoachInsight(null)
              }
            }}
          >
            <DialogContent
              className="max-h-[min(90vh,880px)] max-w-2xl overflow-y-auto border border-border dark:border-white/10 bg-card dark:bg-[color:var(--sn-surface-dark-1)] p-0 text-foreground dark:text-zinc-100 shadow-2xl"
            >
              <DialogHeader className="border-b border-border dark:border-white/10 px-6 py-5 text-left">
                <DialogTitle className="flex items-center gap-2 text-xl font-bold text-foreground dark:text-zinc-50">
                  <Sparkles className="h-5 w-5 text-violet-400" />
                  {isOwnerLeaderboard
                    ? coachInsight?.target_name || 'Rep coaching profile'
                    : peerInsight?.target_name || 'Rep profile'}
                </DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground dark:text-zinc-400">
                  {peerLoading ? (
                    'Loading profile context…'
                  ) : isOwnerLeaderboard ? (
                    coachInsight?.target_team_rank != null ? (
                      <>
                        Team rank{' '}
                        <span className="font-semibold text-primary">#{coachInsight.target_team_rank}</span> · Coaching
                        view: objections, playbook, strengths, and ways to help — not a peer comparison.
                      </>
                    ) : (
                      'Coaching view for managers — training signals only.'
                    )
                  ) : peerInsight?.target_rank != null ? (
                    <>
                      Global rank <span className="font-semibold text-primary">#{peerInsight.target_rank}</span> · AI
                      compares their training fingerprint to you — no judgment, just leverage points.
                    </>
                  ) : (
                    'Loading profile context…'
                  )}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 px-6 py-5">
                {peerLoading ? (
                  <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground dark:text-zinc-400">
                    <Loader2 className="h-10 w-10 animate-spin text-violet-400" />
                    <p className="text-sm">
                      {isOwnerLeaderboard
                        ? 'Building a coaching brief from their training data…'
                        : 'Building a deep profile from their sessions…'}
                    </p>
                  </div>
                ) : isOwnerLeaderboard && coachInsight ? (
                  <>
                    {coachInsight.headline ? (
                      <p className="text-lg font-semibold leading-snug text-foreground dark:text-zinc-100">
                        {coachInsight.headline}
                      </p>
                    ) : null}

                    {coachInsight.analysis ? (
                      <div className="rounded-xl border border-border dark:border-white/10 bg-muted/35 dark:bg-black/25 p-4">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Analysis</h4>
                        <p className="mt-2 text-sm leading-relaxed text-foreground/90 dark:text-zinc-300">
                          {coachInsight.analysis}
                        </p>
                      </div>
                    ) : null}

                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-200">
                        Doing well
                      </h4>
                      <ul className="mt-2 list-inside list-disc space-y-1.5 text-sm text-foreground/90 dark:text-zinc-300">
                        {coachInsight.doing_well.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-200">
                        Objections &amp; gaps
                      </h4>
                      <ul className="mt-2 list-inside list-disc space-y-1.5 text-sm text-foreground/90 dark:text-zinc-300">
                        {coachInsight.objections_focus.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.06] p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-200">
                        Playbook &amp; process
                      </h4>
                      <ul className="mt-2 list-inside list-disc space-y-1.5 text-sm text-foreground dark:text-zinc-200">
                        {coachInsight.playbook_coaching.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-violet-500/25 bg-violet-500/[0.07] p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-200">
                        How you can help
                      </h4>
                      <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-foreground/90 dark:text-zinc-300">
                        {coachInsight.coaching_actions.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ol>
                    </div>
                  </>
                ) : !isOwnerLeaderboard && peerInsight ? (
                  <>
                    {peerInsight.headline ? (
                      <p className="text-lg font-semibold leading-snug text-foreground dark:text-zinc-100">{peerInsight.headline}</p>
                    ) : null}

                    <div className="rounded-xl border border-violet-500/25 bg-violet-500/[0.07] p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-200">Their edge</h4>
                      <ul className="mt-2 list-inside list-disc space-y-1.5 text-sm text-foreground/90 dark:text-zinc-300">
                        {peerInsight.their_edge.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-border dark:border-white/10 bg-muted/35 dark:bg-black/25 p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Session momentum</h4>
                      <p className="mt-2 text-sm leading-relaxed text-foreground/90 dark:text-zinc-300">{peerInsight.session_story}</p>
                    </div>

                    <div className="rounded-xl border border-sky-500/25 bg-sky-500/[0.06] p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-200">Your playbook to match</h4>
                      <ul className="mt-2 list-inside list-disc space-y-1.5 text-sm text-foreground dark:text-zinc-200">
                        {peerInsight.your_playbook.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-200">Bridge the gap</h4>
                      <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-foreground/90 dark:text-zinc-300">
                        {peerInsight.bridge_the_gap.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ol>
                    </div>
                  </>
                ) : (
                  <p className="py-8 text-center text-sm text-muted-foreground">Couldn&apos;t load insights.</p>
                )}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
