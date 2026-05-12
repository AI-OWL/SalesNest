'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useMemo, useState, type MouseEvent } from 'react'
import {
  TrendingUp, TrendingDown, Minus, Flame,
  Search, Sparkles, Zap, Loader2, UserCircle,
  Trophy, BarChart3, Gauge, Crown, Users, GitCompareArrows,
  Mic, Target, Mail, Link2, ArrowRight, Building2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { GlobalChromeActions } from '@/components/layout/GlobalChromeActions'
import { PageHeader } from '@/components/ui/PageHeader'
import { cn } from '@/lib/utils'
import {
  HATCH_COMMAND_FLAT_PANEL_CLASS,
  HATCH_COMMAND_INSET_TILE_CLASS,
  HATCH_COMMAND_SOLID_TILE_CLASS,
} from '@/components/hatch/hatchUiTokens'
import { useAuthStore } from '@/store/authStore'
import { displayNameFromAuth, looksLikeEmail } from '@/lib/utils/display'
import { useGamificationStore } from '@/store/gamificationStore'
import { SkeletonLeaderboard } from '@/components/ui/skeletons'
import { DataTablePagination } from '@/components/ui/data-table-pagination'
import { api } from '@/lib/api/authFetch'
import { FreelancerProfileCard } from '@/components/ui/freelancer-profile-card'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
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

/** Stock imagery (allowlisted in next.config.js). */
const TEAM_PROFILE_BANNER =
  'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=900&h=360&fit=crop&q=80'
const TEAM_PROFILE_AVATAR_PLACEHOLDER =
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&h=200&fit=crop&q=80'

type GamificationLeaderboardApiRow = {
  user_id: string
  rank: number
  name: string
  total_sessions: number
  average_score: number
  best_score: number
  xp_total: number
  streak_current: number
  previous_rank?: number | null
}

function avgPctToFivePoint(avg: number): number {
  if (!(avg >= 0)) return 0
  return Math.min(5, Math.max(0, avg / 20))
}

function profilePracticeTools() {
  const wrap =
    'flex h-8 w-8 items-center justify-center rounded-lg border border-[color:color-mix(in_oklab,var(--line2)_35%,transparent)] bg-[color:var(--s3)]/60 text-[color:var(--blue)]'
  return (
    <>
      <span className={wrap} title="Practice volume">
        <BarChart3 className="h-3.5 w-3.5" aria-hidden />
      </span>
      <span className={wrap} title="Call quality signal">
        <Mic className="h-3.5 w-3.5" aria-hidden />
      </span>
      <span className={wrap} title="Goal focus">
        <Target className="h-3.5 w-3.5" aria-hidden />
      </span>
    </>
  )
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
  if (pct >= 75) return 'text-[color:var(--blue)]'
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

interface InsightAxis {
  key: string
  label: string
  short: string
  you: number
  cohort: number
}

type BoardCaps = { maxXp: number; maxSess: number; maxStreak: number; maxEff: number }

function buildInsightAxes(
  me: LeaderboardEntry,
  cohort: LeaderboardEntry[],
  caps: BoardCaps,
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
      short: 'Vol',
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
      short: 'Eff / sess',
      you: n(xpPerSession(me), caps.maxEff),
      cohort: cohortEff,
    },
  ]
}

/** Same axes as {@link buildInsightAxes}, but maps two reps (A = solid polygon, B = dashed). */
function buildDualRepAxes(
  a: LeaderboardEntry,
  b: LeaderboardEntry,
  caps: BoardCaps,
): InsightAxis[] {
  const n = (v: number, cap: number) => (cap > 0 ? Math.round(Math.min(100, (v / cap) * 100)) : 0)
  return [
    {
      key: 'volume',
      label: 'Practice volume',
      short: 'Vol',
      you: n(a.sessions, caps.maxSess),
      cohort: n(b.sessions, caps.maxSess),
    },
    {
      key: 'avg',
      label: 'Average session score',
      short: 'Avg',
      you: Math.min(100, safeAvgScore(a)),
      cohort: Math.min(100, safeAvgScore(b)),
    },
    {
      key: 'peak',
      label: 'Peak performance',
      short: 'Peak',
      you: Math.min(100, safeBestScore(a)),
      cohort: Math.min(100, safeBestScore(b)),
    },
    {
      key: 'xp',
      label: 'Total XP',
      short: 'XP',
      you: n(a.score, caps.maxXp),
      cohort: n(b.score, caps.maxXp),
    },
    {
      key: 'streak',
      label: 'Streak discipline',
      short: 'Streak',
      you: n(a.streak, caps.maxStreak),
      cohort: n(b.streak, caps.maxStreak),
    },
    {
      key: 'eff',
      label: 'XP per session',
      short: 'Eff / sess',
      you: n(xpPerSession(a), caps.maxEff),
      cohort: n(xpPerSession(b), caps.maxEff),
    },
  ]
}

function repDeploymentHints(e: LeaderboardEntry): string[] {
  const hints: string[] = []
  const avg = e.avgScore >= 0 ? e.avgScore : null
  if (avg != null && avg >= 65 && e.streak >= 5) {
    hints.push('Strong consistency — good fit for high-stakes demos and late-stage calls.')
  } else if (avg != null && avg >= 55) {
    hints.push('Solid quality — pair on complex deals; use for live shadowing.')
  }
  if (e.sessions >= 40 && (avg == null || avg < 55)) {
    hints.push('High repetition — ideal for drill blocks and objection refreshers before blitz days.')
  }
  if (e.streak >= 10 && (avg == null || avg < 50)) {
    hints.push('Daily habit locked — short morning warm-ups will lift scores fastest.')
  }
  if (hints.length === 0) {
    hints.push('Use for standard pipeline coverage; coach on score gaps between live calls.')
  }
  return hints.slice(0, 3)
}

function ProfileMetricBars({ entry, caps }: { entry: LeaderboardEntry; caps: BoardCaps }) {
  const rows = [
    { label: 'Sessions', pct: caps.maxSess > 0 ? Math.min(100, (entry.sessions / caps.maxSess) * 100) : 0, raw: entry.sessions.toLocaleString() },
    {
      label: 'Avg score',
      pct: entry.avgScore >= 0 ? entry.avgScore : 0,
      raw: entry.avgScore >= 0 ? `${entry.avgScore}%` : '—',
    },
    { label: 'Lifetime XP', pct: caps.maxXp > 0 ? Math.min(100, (entry.score / caps.maxXp) * 100) : 0, raw: entry.score.toLocaleString() },
    { label: 'Streak', pct: caps.maxStreak > 0 ? Math.min(100, (entry.streak / caps.maxStreak) * 100) : 0, raw: `${entry.streak}d` },
  ]
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>{r.label}</span>
            <span className="tabular-nums text-foreground/90">{r.raw}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted/80 dark:bg-[color:var(--s3)]/50">
            <div
              className="h-full rounded-full bg-[color:var(--pri)]/85"
              style={{ width: `${Math.round(r.pct)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

function LeaderboardDualRadar({
  axes,
  centerTop = 'YOU',
  centerBottom = 'vs cohort',
}: {
  axes: InsightAxis[]
  centerTop?: string
  centerBottom?: string
}) {
  const gradId = useId().replace(/:/g, '')
  const size = 300
  const cx = size / 2
  const cy = size / 2
  const R = 108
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
  const centerFill = 'hsl(var(--foreground) / 0.88)'
  const subFill = 'hsl(var(--muted-foreground) / 0.8)'

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="mx-auto max-w-full">
      <defs>
        <radialGradient id={gradId} cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor="rgba(79,142,247,0.38)" />
          <stop offset="100%" stopColor="rgba(79,142,247,0.06)" />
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
        stroke="rgb(79 142 247)"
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
      <text x={cx} y={cy - 4} textAnchor="middle" fontSize="9" fontWeight="700" fill={centerFill}>
        {centerTop}
      </text>
      <text x={cx} y={cy + 10} textAnchor="middle" fontSize="7" fontWeight="600" fill={subFill}>
        {centerBottom}
      </text>
    </svg>
  )
}

// ── Sub-components ────────────────────────────────────────────────────────────

function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className="inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-md bg-[color:var(--s3)]/50 px-2 text-xs font-bold tabular-nums text-foreground"
      aria-label={`Rank ${rank}`}
    >
      #{rank}
    </span>
  )
}

function ChangeIndicator({ change }: { change: number }) {
  if (change > 0) return (
    <div className="flex items-center gap-1 text-xs font-bold text-[color:var(--blue)]">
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
  const podiumFrame =
    'border border-[color:color-mix(in_oklab,var(--line2)_34%,transparent)] shadow-none ring-0 backdrop-blur-[2px]'
  const placeStyles =
    podiumPlace === 1
      ? cn(
          podiumFrame,
          'bg-gradient-to-b from-amber-500/[0.09] via-transparent to-transparent shadow-[inset_0_1px_0_0_rgba(245,158,11,0.18)] md:min-h-[320px] md:scale-[1.02] md:z-10',
        )
      : podiumPlace === 2
        ? cn(podiumFrame, 'bg-gradient-to-b from-[color:var(--s3)]/14 to-transparent md:min-h-[280px]')
        : cn(podiumFrame, 'bg-gradient-to-b from-[color:var(--s2)]/22 to-transparent md:min-h-[260px]')

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'relative flex w-full flex-col justify-between rounded-2xl p-5 text-left transition-all duration-300',
        'hover:-translate-y-0.5 hover:bg-[color:color-mix(in_oklab,var(--s2)_40%,transparent)]',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--pri)]/35',
        placeStyles,
        isMe && 'ring-1 ring-[color:color-mix(in_oklab,var(--blue)_22%,transparent)]',
      )}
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
          <span className="ml-auto rounded-full bg-[color:var(--pri-08)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[color:var(--pri)]">
            You
          </span>
        )}
      </div>

      <div className="mb-5 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white shadow-inner ${
              podiumPlace === 1
                ? 'bg-gradient-to-br from-amber-500 to-amber-700'
                : 'bg-gradient-to-br from-[color:var(--pri)] to-[color:var(--pri-dark)]'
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

      <div className="space-y-3 rounded-xl bg-[color:color-mix(in_oklab,var(--s3)_55%,transparent)]/35 p-3">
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
          <span className="font-bold tabular-nums text-[color:var(--pri)]">{p.score.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">XP / session</span>
          <span className="font-semibold tabular-nums text-foreground/90 dark:text-zinc-300">{xpPerSess.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between border-t border-[color:color-mix(in_oklab,var(--line2)_28%,transparent)] pt-2 text-xs">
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

/** Shown when an admin-role user has no org yet — team leaderboard has nothing to anchor to. */
function TeamWorkspaceSetupHero() {
  return (
    <div
      role="region"
      aria-labelledby="team-setup-title"
      className={cn(
        HATCH_COMMAND_FLAT_PANEL_CLASS,
        'mb-8 overflow-hidden border-[color:color-mix(in_oklab,var(--line2)_30%,transparent)] bg-gradient-to-br from-[color:var(--s2)] via-[color:var(--s1)]/60 to-transparent p-8 sm:p-10',
      )}
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-xl">
          <div
            className={cn(
              HATCH_COMMAND_INSET_TILE_CLASS,
              'mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl text-[color:var(--blue)]',
            )}
          >
            <Building2 className="h-6 w-6" aria-hidden />
          </div>
          <h2 id="team-setup-title" className="text-lg font-semibold tracking-tight text-[color:var(--t1)] sm:text-xl">
            Set up your team workspace first
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[color:var(--t2)]">
            The team leaderboard lists sales reps under <span className="font-medium text-[color:var(--t1)]">your</span>{' '}
            organization once it exists. Finish team onboarding so you get an org, then invite reps — they&apos;ll appear
            here automatically after they accept.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild className="font-semibold shadow-none">
              <Link href="/onboarding/team">
                Complete team setup
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="outline" className="border-[color:color-mix(in_oklab,var(--line2)_40%,transparent)] bg-[color:var(--s2)]/70 font-semibold shadow-none">
              <Link href="/workspace">Back to workspace</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Org exists but roster is empty — primary path to invitations. */
function TeamRosterInviteHero() {
  return (
    <div
      role="region"
      aria-labelledby="team-invite-hero-title"
      className={cn(
        HATCH_COMMAND_FLAT_PANEL_CLASS,
        'mb-8 overflow-hidden border-[color:color-mix(in_oklab,var(--line2)_26%,transparent)] p-8 sm:p-10',
      )}
    >
      <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between lg:gap-12">
        <div className="max-w-xl">
          <div
            className={cn(
              HATCH_COMMAND_INSET_TILE_CLASS,
              'mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl text-[color:var(--pri)]',
            )}
          >
            <Users className="h-6 w-6" aria-hidden />
          </div>
          <h2 id="team-invite-hero-title" className="text-lg font-semibold tracking-tight text-[color:var(--t1)] sm:text-xl">
            Build your leaderboard
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[color:var(--t2)]">
            You&apos;re scoped to teammates who join through your invitations or share link — not the whole database. When
            the first rep accepts, they&apos;ll show up ranked by XP here.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-[color:var(--t2)]">
            <li className="flex gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[color:color-mix(in_oklab,var(--line2)_35%,transparent)] bg-[color:var(--s3)]/50 text-[color:var(--blue)]">
                <Mail className="h-4 w-4" aria-hidden />
              </span>
              <span>
                <span className="font-medium text-[color:var(--t1)]">Email invitations</span> — direct seats to specific
                addresses.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[color:color-mix(in_oklab,var(--line2)_35%,transparent)] bg-[color:var(--s3)]/50 text-[color:var(--blue)]">
                <Link2 className="h-4 w-4" aria-hidden />
              </span>
              <span>
                <span className="font-medium text-[color:var(--t1)]">Shareable link</span> — one link for anyone on your team
                to join your org.
              </span>
            </li>
          </ul>
        </div>
        <div className="flex w-full shrink-0 flex-col justify-center gap-3 sm:flex-row lg:w-auto lg:flex-col xl:flex-row">
          <Button
            asChild
            size="lg"
            className="h-11 min-w-[200px] border border-[color:color-mix(in_oklab,var(--blue)_42%,transparent)] bg-[color:var(--blue)] font-semibold text-white shadow-none hover:bg-[color:color-mix(in_oklab,var(--blue)_88%,black)]"
          >
            <Link href="/team/invite">
              Invite teammates
              <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="h-11 min-w-[200px] border-[color:color-mix(in_oklab,var(--line2)_38%,transparent)] bg-[color:var(--s2)]/75 font-semibold shadow-none dark:bg-[color:var(--s3)]/40"
          >
            <Link href="/settings">Invite settings</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}

function PodiumSkeleton() {
  return (
    <div className="mb-8">
      <div className="mb-4 h-5 w-48 animate-pulse rounded bg-muted" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-end md:gap-5">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className={`space-y-4 rounded-2xl border border-[color:color-mix(in_oklab,var(--line2)_30%,transparent)] bg-[color:var(--s2)]/85 p-6 shadow-none ${
              i === 2 ? 'md:min-h-[300px]' : 'md:min-h-[260px]'
            }`}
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
            <div className="space-y-2 rounded-xl bg-[color:var(--s3)]/30 p-3 dark:bg-black/25">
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

type TeamPulse = {
  count: number
  avgTeam: number | null
  topName: string
  totalXp: number
}

function TeamLeaderboardKpiStrip({ pulse }: { pulse: TeamPulse }) {
  const cells = [
    {
      title: 'Reps on board',
      valueDisplay: String(pulse.count),
      priorDisplay: 'Invited teammates',
      headerIcon: Users,
      headerIconShellClassName: 'bg-sky-500/10 text-sky-400 ring-sky-500/25',
    },
    {
      title: 'Team avg score',
      valueDisplay: pulse.avgTeam != null ? `${pulse.avgTeam}%` : '—',
      priorDisplay: 'Scored sessions',
      headerIcon: Gauge,
      headerIconShellClassName: 'bg-violet-500/10 text-violet-300 ring-violet-500/25',
    },
    {
      title: 'Team XP (sum)',
      valueDisplay: pulse.totalXp.toLocaleString(),
      priorDisplay: 'Lifetime XP',
      headerIcon: Zap,
      headerIconShellClassName: 'bg-orange-500/10 text-orange-300 ring-orange-400/30',
    },
    {
      title: 'Top rep',
      valueDisplay: pulse.topName || '—',
      priorDisplay: 'By XP rank',
      headerIcon: Trophy,
      headerIconShellClassName: 'bg-yellow-500/10 text-yellow-200 ring-yellow-400/35',
    },
  ] as const

  return (
    <section aria-label="Team KPI cards" className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      {cells.map((cell, index) => (
        <WorkspaceKpiStatisticCard
          key={cell.title}
          title={cell.title}
          valueDisplay={cell.valueDisplay}
          deltaDisplay="—"
          tone="neutral"
          comparisonLead="scope"
          priorDisplay={cell.priorDisplay}
          motionDelayMs={index * 55}
          headerIcon={cell.headerIcon}
          headerIconShellClassName={cell.headerIconShellClassName}
        />
      ))}
    </section>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function LeaderboardPage() {
  const [timeFilter] = useState<'all' | 'week' | 'month'>('all')
  const { user, profile, initialized, role } = useAuthStore()
  const { initialized: gamificationInit, initialize, summary } = useGamificationStore()

  /** Owners, admins, managers see only their org's invited / team-linked sales reps; reps use the global board. */
  const isOwnerLeaderboard =
    role === 'owner' || role === 'admin' || role === 'manager'
  const leaderHasOrg = Boolean(profile?.organization_id)
  /** Auth finished but profile row not in store yet (brief) — avoid flashing empty-org UI. */
  const teamLeaderboardAwaitingProfile =
    isOwnerLeaderboard && !!user && initialized && profile === null

  const [leaderboardData, setLeaderboardData] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [uiRange, setUiRange] = useState<'week' | 'month' | 'year'>('week')
  const [leaderboardPage, setLeaderboardPage] = useState(1)
  const LEADERBOARD_PER_PAGE = 12

  useEffect(() => {
    if (user && !gamificationInit) initialize().catch(console.error)
  }, [user, gamificationInit, initialize])

  useEffect(() => {
    if (!user) return
    const fetchLeaderboard = async () => {
      setLoading(true)
      try {
        const path = isOwnerLeaderboard
          ? '/api/gamification/leaderboard/team'
          : '/api/gamification/leaderboard'
        const res = await api.get<GamificationLeaderboardApiRow[]>(path)
        if (res.error || !res.data) throw new Error(res.error ?? 'Failed to fetch leaderboard')
        const data = res.data
        setLeaderboardData(
          data.map((entry, index) => ({
            user_id: entry.user_id || '',
            rank: entry.rank || index + 1,
            name: entry.name || 'Unknown',
            avatar: '👤',
            score: entry.xp_total ?? 0,
            avgScore: entry.average_score > 0 ? Math.round(entry.average_score) : -1,
            bestScore: entry.best_score > 0 ? Math.round(entry.best_score) : -1,
            streak: entry.streak_current ?? 0,
            sessions: entry.total_sessions ?? 0,
            change:
              entry.previous_rank != null ? entry.previous_rank - (entry.rank || index + 1) : 0,
          })),
        )
      } catch {
        setLeaderboardData([])
      } finally {
        setLoading(false)
      }
    }
    fetchLeaderboard()
  }, [user, isOwnerLeaderboard])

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
    if (!isOwnerLeaderboard || !leaderHasOrg) return null
    if (leaderboardData.length === 0) {
      return { count: 0, avgTeam: null as number | null, topName: '—', totalXp: 0 }
    }
    const withAvg = leaderboardData.filter((e) => e.avgScore >= 0)
    const avgTeam = withAvg.length
      ? Math.round(withAvg.reduce((s, e) => s + e.avgScore, 0) / withAvg.length)
      : null
    const top = [...leaderboardData].sort((a, b) => a.rank - b.rank)[0]
    const totalXp = leaderboardData.reduce((s, e) => s + e.score, 0)
    return { count: leaderboardData.length, avgTeam, topName: top?.name ?? '—', totalXp }
  }, [isOwnerLeaderboard, leaderHasOrg, leaderboardData])

  const [peerOpen, setPeerOpen] = useState(false)
  const [peerTargetId, setPeerTargetId] = useState<string | null>(null)
  const [profileRow, setProfileRow] = useState<LeaderboardEntry | null>(null)
  const [peerInsight, setPeerInsight] = useState<PeerInsightResponse | null>(null)
  const [coachInsight, setCoachInsight] = useState<RepCoachInsightResponse | null>(null)
  const [peerLoading, setPeerLoading] = useState(false)
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)
  const [analysisExpanded, setAnalysisExpanded] = useState(false)
  const [profileListsExpanded, setProfileListsExpanded] = useState(false)

  const profileRadarAxes = useMemo(() => {
    if (!profileRow || leaderboardData.length < 2) return null
    let cohort = leaderboardData.filter((e) => e.user_id !== profileRow.user_id).slice(0, 12)
    if (cohort.length === 0) return null
    return buildInsightAxes(profileRow, cohort, boardCaps)
  }, [profileRow, leaderboardData, boardCaps])

  const comparePair = useMemo(() => {
    if (compareIds.length !== 2) return null
    const a = leaderboardData.find((e) => e.user_id === compareIds[0])
    const b = leaderboardData.find((e) => e.user_id === compareIds[1])
    if (!a || !b) return null
    return { a, b }
  }, [compareIds, leaderboardData])

  const compareRadarAxes = useMemo(() => {
    if (!comparePair) return null
    return buildDualRepAxes(comparePair.a, comparePair.b, boardCaps)
  }, [comparePair, boardCaps])

  const toggleCompareId = useCallback((id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= 2) return [prev[1]!, id]
      return [...prev, id]
    })
  }, [])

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
    setProfileRow(row)
    setPeerTargetId(row.user_id)
    setPeerInsight(null)
    setCoachInsight(null)
    setAnalysisExpanded(false)
    setProfileListsExpanded(false)
    setPeerOpen(true)
  }, [])

  const tableColCount = isOwnerLeaderboard ? 9 : 8

  /** Leaderboard API may return `name` as email — never show that in the snapshot heading. */
  const snapshotFirstName = useMemo(() => {
    const full = profile?.full_name?.trim()
    if (full && !looksLikeEmail(full)) {
      return full.split(/\s+/)[0] ?? displayNameFromAuth(user, profile)
    }
    return displayNameFromAuth(user, profile)
  }, [user, profile])

  const nameForSnapshotInitials = useMemo(() => {
    const full = profile?.full_name?.trim()
    if (full && !looksLikeEmail(full)) return full
    const meta = user?.user_metadata?.full_name?.trim()
    if (meta && !looksLikeEmail(meta)) return meta
    return displayNameFromAuth(user, profile)
  }, [user, profile])

  return (
    <ProtectedRoute>
      <AppShell enterpriseFrame>
        <div className="bg-[var(--bg-page)] font-sans">
            <div className="mx-auto w-full max-w-6xl">
              <PageHeader
                overline="Team"
                title={isOwnerLeaderboard ? 'Team leaderboard' : 'Your rank & field'}
                description={
                  isOwnerLeaderboard
                    ? 'Your organization’s invited reps only (email or share link). Ranked by lifetime XP — open a row for coaching analysis; pick two to compare.'
                    : 'XP sets the ladder; average score reflects call quality. Open any peer row for a short AI profile — no essays, just leverage points.'
                }
                backHref="/workspace"
                backLabel="Back to workspace"
                actions={<GlobalChromeActions />}
              />
              <div className="space-y-8 px-7 pb-20 sm:px-8">

          {/* ── Team KPI strip (owner/admin/manager) ── */}
          {currentUserId && isOwnerLeaderboard && leaderHasOrg && teamPulse && (
            <div className="-mt-2 shrink-0 pb-3">
              <TeamLeaderboardKpiStrip pulse={teamPulse} />
            </div>
          )}

          {/* ── Rep snapshot (global board) ── */}
          {currentUserId && !isOwnerLeaderboard && (summary || myEntry) && (
            <div className={cn(HATCH_COMMAND_FLAT_PANEL_CLASS, 'p-5 sm:p-6')}>
                <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                      <div
                      className={cn(
                        HATCH_COMMAND_INSET_TILE_CLASS,
                        'flex h-14 w-14 shrink-0 items-center justify-center bg-[color:var(--pri)] p-0 text-base font-bold text-white',
                      )}
                    >
                      {initials(nameForSnapshotInitials)}
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Your snapshot</p>
                      <p className="mt-0.5 text-lg font-semibold tracking-tight text-foreground">
                        {snapshotFirstName} · scored practice
                      </p>
                      <p className="mt-1 max-w-xl text-xs text-muted-foreground">
                        Rank = lifetime XP. Avg score = quality signal from scored sessions.
                      </p>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4">
                  {[
                    {
                      label: 'Rank',
                      value: `#${myEntry?.rank ?? summary?.rank ?? '—'}`,
                      sub: 'Board',
                      accent: 'text-[color:var(--pri)]',
                      icon: Trophy,
                    },
                    {
                      label: 'Lifetime XP',
                      value: (myEntry?.score ?? summary?.xp_total ?? 0).toLocaleString(),
                      sub: 'Scored sessions',
                      accent: 'text-foreground',
                      icon: Zap,
                    },
                    {
                      label: 'Avg score',
                      value:
                        myEntry && myEntry.avgScore >= 0 ? `${myEntry.avgScore}%` : summary?.average_score != null ? `${summary.average_score}%` : '—',
                      sub: 'Quality',
                      accent:
                        myEntry && myEntry.avgScore >= 0
                          ? scoreHueClass(myEntry.avgScore)
                          : 'text-muted-foreground',
                      icon: Gauge,
                    },
                    {
                      label: 'Streak',
                      value: `${myEntry?.streak ?? summary?.streak_current ?? 0}d`,
                      sub: 'Daily practice',
                      accent: 'text-orange-600 dark:text-orange-400',
                      icon: Flame,
                    },
                  ].map((cell) => (
                    <div key={cell.label} className={cn(HATCH_COMMAND_INSET_TILE_CLASS, 'p-4')}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {cell.label}
                        </span>
                        <cell.icon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      </div>
                      <p className={`mt-1 text-2xl font-bold tabular-nums tracking-tight ${cell.accent}`}>{cell.value}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{cell.sub}</p>
                    </div>
                  ))}
                </div>
                {myEntry && myEntry.sessions > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[color:color-mix(in_oklab,var(--line2)_30%,transparent)] pt-4 text-xs text-muted-foreground">
                    <span className="rounded-md bg-[color:var(--s3)]/50 px-2 py-1 font-medium">
                      XP / session ≈{' '}
                      <strong className="text-foreground">{Math.round(myEntry.score / myEntry.sessions).toLocaleString()}</strong>
                    </span>
                    {myEntry.bestScore >= 0 && (
                      <span className="rounded-md bg-[color:var(--s3)]/50 px-2 py-1 font-medium">
                        Peak <strong className="text-foreground">{myEntry.bestScore}%</strong>
                      </span>
                    )}
                  </div>
                )}
            </div>
          )}

          {/* ── Top 3 Podium (2 · 1 · 3 visual order) ── */}
          {loading || teamLeaderboardAwaitingProfile ? (
            <PodiumSkeleton />
          ) : isOwnerLeaderboard && profile && !leaderHasOrg ? (
            <TeamWorkspaceSetupHero />
          ) : isOwnerLeaderboard && profile && leaderHasOrg && leaderboardData.length === 0 ? (
            <TeamRosterInviteHero />
          ) : leaderboardData.length === 0 ? null : (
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

          {/* ── Leaderboard table ── */}
          <div className={cn(HATCH_COMMAND_FLAT_PANEL_CLASS, 'space-y-0 overflow-hidden border-[color:color-mix(in_oklab,var(--line2)_32%,transparent)] p-0')}>
            <div className="border-b border-[color:color-mix(in_oklab,var(--line2)_30%,transparent)] px-4 py-5 sm:px-6 sm:py-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div
                  className="inline-flex w-fit max-w-full flex-wrap gap-0.5 rounded-[var(--r-md)] bg-[color:var(--s3)]/35 p-0.5 dark:bg-black/20"
                  role="tablist"
                  aria-label="Leaderboard time range"
                >
                  {(['week', 'month', 'year'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={uiRange === k}
                      onClick={() => setUiRange(k)}
                      className={cn(
                        'rounded-[calc(var(--r-md)-2px)] px-3.5 py-2 text-xs font-semibold transition-all',
                        uiRange === k
                          ? 'bg-[color:var(--s2)] text-foreground shadow-none dark:bg-[color:var(--s3)]/80'
                          : 'bg-transparent text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {k.charAt(0).toUpperCase() + k.slice(1)}
                    </button>
                  ))}
                </div>

                <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-end lg:w-auto">
                  {isOwnerLeaderboard && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={compareIds.length === 0}
                        className="border-[color:var(--line2)] bg-[color:var(--s2)]/80 font-semibold shadow-none"
                        onClick={() => setCompareIds([])}
                      >
                        Clear
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={compareIds.length < 2}
                        className="border border-[color:color-mix(in_oklab,var(--blue)_42%,transparent)] bg-[color:var(--blue)] font-semibold text-white shadow-none hover:translate-y-0 hover:bg-[color:color-mix(in_oklab,var(--blue)_88%,black)] hover:shadow-none disabled:border-[color:color-mix(in_oklab,var(--line2)_30%,transparent)] disabled:bg-[color:var(--s3)] disabled:text-[color:var(--t3)]"
                        onClick={() => setCompareOpen(true)}
                      >
                        <GitCompareArrows className="mr-1.5 h-4 w-4" aria-hidden />
                        Compare ({compareIds.length}/2)
                      </Button>
                    </div>
                  )}
                  <div className="relative w-full sm:max-w-xs">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Search reps…"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="h-10 w-full rounded-[var(--r-md)] border border-[color:var(--line2)] bg-[color:var(--s1)]/90 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground shadow-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[color:var(--pri)]/30 dark:bg-[color:var(--s2)]/75"
                    />
                  </div>
                </div>
              </div>
              <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
                <UserCircle className="mr-1 inline h-3.5 w-3.5 align-text-bottom opacity-70" />
                {isOwnerLeaderboard
                  ? 'Row opens a coaching brief. Check two reps, then Compare for a side-by-side skill map.'
                  : 'Row opens a short peer profile — radar vs team mix, then AI bullets.'}
              </p>
            </div>

            <div className="overflow-x-auto">
              {loading ? (
                <div className="p-6">
                  <SkeletonLeaderboard rows={8} />
                </div>
              ) : (
                <>
                  <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left text-sm">
                    <thead className="sticky top-0 z-10 border-b border-[color:color-mix(in_oklab,var(--line2)_42%,transparent)] bg-[color:var(--s2)]/96 backdrop-blur-md">
                      <tr>
                        {isOwnerLeaderboard && (
                          <th className="w-10 px-3 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                            <span className="sr-only">Compare</span>
                          </th>
                        )}
                        <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                          {isOwnerLeaderboard ? 'Rank' : 'Rank'}
                        </th>
                        <th className="px-4 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                          Rep
                        </th>
                        <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                          Sessions
                        </th>
                        <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                          Avg
                        </th>
                        <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                          XP
                        </th>
                        <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                          Streak
                        </th>
                        <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                          Δ
                        </th>
                        <th className="px-4 py-3 pr-5 text-right text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                          Best
                        </th>
                      </tr>
                    </thead>
                    <tbody className="[&_tr]:border-b [&_tr]:border-[color:color-mix(in_oklab,var(--line2)_30%,transparent)] [&_tr:nth-child(even)]:bg-[color:var(--s1)]/26 [&_tr:last-child]:border-0">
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
                            className={cn(
                              'cursor-pointer transition-colors duration-150',
                              highlightSelf
                                ? 'bg-[color:var(--pri-08)] hover:bg-[color:var(--pri-12)]'
                                : 'hover:bg-[color:var(--s3)]/55',
                            )}
                          >
                            {isOwnerLeaderboard && (
                              <td className="w-10 px-3 py-3 align-middle" onClick={(e: MouseEvent) => e.stopPropagation()}>
                                <Checkbox
                                  checked={compareIds.includes(row.user_id)}
                                  onCheckedChange={() => toggleCompareId(row.user_id)}
                                  aria-label={`Select ${row.name} for compare`}
                                />
                              </td>
                            )}
                            <td className="px-4 py-3 align-middle">
                              <RankBadge rank={row.rank} />
                            </td>
                            <td className="px-4 py-3 align-middle">
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--pri)] text-xs font-bold text-white">
                                  {initials(row.name)}
                                </div>
                                <span
                                  className={cn(
                                    'truncate font-medium',
                                    highlightSelf ? 'text-[color:var(--pri)]' : 'text-foreground',
                                  )}
                                >
                                  {row.name}
                                  {highlightSelf && (
                                    <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--pri)] opacity-90">
                                      You
                                    </span>
                                  )}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3 align-middle text-right tabular-nums font-medium text-[color:var(--t1)]">
                              {row.sessions}
                            </td>
                            <td className="px-4 py-3 align-middle text-right tabular-nums">
                              {row.avgScore >= 0 ? (
                                <span className="font-medium text-foreground">{row.avgScore}%</span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 align-middle text-right">
                              <span className="font-semibold tabular-nums text-foreground">{row.score.toLocaleString()}</span>
                            </td>
                            <td className="px-4 py-3 align-middle text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Flame className="h-3.5 w-3.5 shrink-0 text-[color:var(--pri)]" aria-hidden />
                                <span className="tabular-nums font-medium text-[color:var(--t1)]">{row.streak}d</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 align-middle text-right">
                              <ChangeIndicator change={row.change} />
                            </td>
                            <td className="px-4 py-3 pr-5 align-middle text-right tabular-nums">
                              {row.bestScore >= 0 ? (
                                <span className="font-semibold text-[color:var(--t1)]">{row.bestScore}%</span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                      {filteredRows.length === 0 && !loading && (
                        <tr>
                          <td colSpan={tableColCount} className="py-14 text-center text-sm text-[color:var(--t2)]">
                            {searchQuery ? (
                              `No results for "${searchQuery}"`
                            ) : isOwnerLeaderboard ? (
                              <span className="inline-flex items-center rounded-lg border border-[color:color-mix(in_oklab,var(--line2)_34%,transparent)] bg-[color:var(--s2)]/70 px-3 py-2">
                                Empty roster — invite from the{' '}
                                <Link href="/team/invite" className="font-semibold text-[color:var(--pri)] underline underline-offset-2">
                                  team invitations
                                </Link>{' '}
                                page. Rows appear automatically when someone joins your org via invite or share link.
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
                    className="border-t-[color:color-mix(in_oklab,var(--line2)_22%,transparent)] bg-[color:var(--s1)]/45"
                  />
                </>
              )}
            </div>
          </div>

          </div>
          </div>

          <Dialog
            open={peerOpen}
            onOpenChange={(o) => {
              setPeerOpen(o)
              if (!o) {
                setProfileRow(null)
                setPeerTargetId(null)
                setPeerInsight(null)
                setCoachInsight(null)
              }
            }}
          >
            <DialogContent
              className="max-h-[min(92vh,940px)] max-w-4xl overflow-y-auto border border-[color:color-mix(in_oklab,var(--line2)_38%,transparent)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-[0_24px_80px_-32px_rgba(0,0,0,0.75)]"
            >
              <DialogHeader className="border-b border-[color:color-mix(in_oklab,var(--line2)_28%,transparent)] px-6 py-4 text-left">
                <DialogTitle className="flex items-center gap-2 text-lg font-semibold tracking-tight text-[color:var(--t1)]">
                  <Sparkles className="h-5 w-5 text-[color:var(--blue)]" aria-hidden />
                  {profileRow?.name ??
                    (isOwnerLeaderboard ? coachInsight?.target_name : peerInsight?.target_name) ??
                    'Team member'}
                </DialogTitle>
                <DialogDescription className="text-[13px] text-[color:var(--t2)]">
                  {peerLoading
                    ? 'Preparing analysis…'
                    : isOwnerLeaderboard && coachInsight?.target_team_rank != null
                      ? `Team #${coachInsight.target_team_rank} · Coaching view`
                      : !isOwnerLeaderboard && peerInsight?.target_rank != null
                        ? `Global #${peerInsight.target_rank} · Peer view`
                        : 'Practice signals · AI-assisted coaching'}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-8 px-6 py-6">
                {!profileRow ? (
                  <p className="py-12 text-center text-sm text-[color:var(--t3)]">Couldn&apos;t open this profile.</p>
                ) : (
                  <div className="flex flex-col gap-10 lg:flex-row lg:items-start">
                    <div className="mx-auto w-full shrink-0 lg:mx-0 lg:max-w-[340px]">
                      <FreelancerProfileCard
                        variant="enterprise"
                        hideBookmark
                        disableHoverScale
                        className="mx-auto max-w-sm lg:mx-0"
                        name={profileRow.name}
                        title={
                          isOwnerLeaderboard && coachInsight?.target_team_rank != null
                            ? `Team rank #${coachInsight.target_team_rank} · Sales rep`
                            : isOwnerLeaderboard
                              ? `Team rank #${profileRow.rank} · Sales rep`
                              : peerInsight?.target_rank != null
                                ? `Board #${peerInsight.target_rank} · Peer`
                                : `Rank #${profileRow.rank} · Peer`
                        }
                        avatarSrc={TEAM_PROFILE_AVATAR_PLACEHOLDER}
                        bannerSrc={TEAM_PROFILE_BANNER}
                        rating={avgPctToFivePoint(profileRow.avgScore)}
                        duration={`${profileRow.sessions} sessions`}
                        rate={profileRow.score.toLocaleString()}
                        tools={profilePracticeTools()}
                        ctaLabel="Close profile"
                        onCta={() => setPeerOpen(false)}
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-5 lg:border-l lg:border-[color:color-mix(in_oklab,var(--line2)_22%,transparent)] lg:pl-10">
                      {peerLoading ? (
                        <div className="flex flex-col items-center justify-center gap-3 py-16 text-[color:var(--t2)]">
                          <Loader2 className="h-10 w-10 animate-spin text-[color:var(--blue)]" aria-hidden />
                          <p className="text-sm">Building detailed coaching analysis…</p>
                        </div>
                      ) : (
                        <>
                          <div className="grid gap-5 lg:grid-cols-[minmax(220px,280px)_1fr]">
                            <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'space-y-3 border-[color:color-mix(in_oklab,var(--line2)_30%,transparent)] p-4')}>
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
                                Skill radar
                              </p>
                              {profileRadarAxes ? (
                                <>
                                  <LeaderboardDualRadar
                                    axes={profileRadarAxes}
                                    centerTop={profileRow.name.trim().split(/\s+/)[0] ?? 'Rep'}
                                    centerBottom={isOwnerLeaderboard ? 'vs team' : 'vs board'}
                                  />
                                  <p className="text-center text-[10px] text-[color:var(--t3)]">
                                    <span className="mr-2 inline-block h-2 w-2 rounded-sm bg-[color:var(--blue)] align-middle" />{' '}
                                    Rep ·{' '}
                                    <span className="ml-2 inline-block h-2 w-2 rounded-sm border border-dashed border-[color:color-mix(in_oklab,var(--line2)_45%,transparent)] bg-[color:var(--s3)]/50 align-middle" />{' '}
                                    {isOwnerLeaderboard ? 'Team mix' : 'Board mix'}
                                  </p>
                                </>
                              ) : (
                                <p className="text-xs text-[color:var(--t3)]">
                                  Not enough peers on the board to plot a team mix.
                                </p>
                              )}
                            </div>
                            <div className="space-y-4">
                        <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'border-[color:color-mix(in_oklab,var(--line2)_30%,transparent)] p-4')}>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Where to use them
                          </p>
                          <ul className="mt-2 space-y-1.5 text-[13px] leading-snug text-foreground/90">
                            {repDeploymentHints(profileRow).map((line, i) => (
                              <li key={i} className="flex gap-2">
                                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[color:var(--pri)]" aria-hidden />
                                <span>{line}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Metric mix
                          </p>
                          <div className="mt-3">
                            <ProfileMetricBars entry={profileRow} caps={boardCaps} />
                          </div>
                        </div>
                      </div>
                    </div>

                    {isOwnerLeaderboard && coachInsight ? (
                      <>
                        {coachInsight.headline ? (
                          <p className="text-base font-semibold leading-snug text-foreground">{coachInsight.headline}</p>
                        ) : null}

                        {coachInsight.analysis ? (
                          <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                            <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Analysis</h4>
                            <p
                              className={cn(
                                'mt-2 text-[13px] leading-relaxed text-foreground/90',
                                !analysisExpanded && 'line-clamp-4',
                              )}
                            >
                              {coachInsight.analysis}
                            </p>
                            {coachInsight.analysis.length > 220 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="mt-2 h-auto px-0 text-xs font-semibold text-[color:var(--pri)]"
                                onClick={() => setAnalysisExpanded((x) => !x)}
                              >
                                {analysisExpanded ? 'Show less' : 'Show full'}
                              </Button>
                            )}
                          </div>
                        ) : null}

                        <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'border-[color:var(--pri-bdr)] p-4')}>
                          <h4 className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--pri)]">
                            Doing well
                          </h4>
                          <ul className="mt-2 list-inside list-disc space-y-1 text-[13px] text-foreground/90">
                            {(profileListsExpanded ? coachInsight.doing_well : coachInsight.doing_well.slice(0, 2)).map((x, i) => (
                              <li key={i}>{x}</li>
                            ))}
                          </ul>
                        </div>

                        <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'border-amber-500/20 p-4 dark:border-amber-500/15')}>
                          <h4 className="text-[10px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-200/90">
                            Gaps
                          </h4>
                          <ul className="mt-2 list-inside list-disc space-y-1 text-[13px] text-foreground/90">
                            {(profileListsExpanded ? coachInsight.objections_focus : coachInsight.objections_focus.slice(0, 2)).map(
                              (x, i) => (
                                <li key={i}>{x}</li>
                              ),
                            )}
                          </ul>
                        </div>

                        <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                          <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Playbook</h4>
                          <ul className="mt-2 list-inside list-disc space-y-1 text-[13px] text-foreground/90">
                            {(profileListsExpanded ? coachInsight.playbook_coaching : coachInsight.playbook_coaching.slice(0, 2)).map(
                              (x, i) => (
                                <li key={i}>{x}</li>
                              ),
                            )}
                          </ul>
                        </div>

                        <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                          <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Your moves</h4>
                          <ol className="mt-2 list-decimal space-y-1 pl-4 text-[13px] text-foreground/90">
                            {(profileListsExpanded ? coachInsight.coaching_actions : coachInsight.coaching_actions.slice(0, 2)).map(
                              (x, i) => (
                                <li key={i}>{x}</li>
                              ),
                            )}
                          </ol>
                        </div>

                        {(coachInsight.doing_well.length > 2 ||
                          coachInsight.objections_focus.length > 2 ||
                          coachInsight.playbook_coaching.length > 2 ||
                          coachInsight.coaching_actions.length > 2) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full border-[color:var(--line2)] bg-[color:var(--s2)]/50 font-semibold"
                            onClick={() => setProfileListsExpanded((x) => !x)}
                          >
                            {profileListsExpanded ? 'Show shorter lists' : 'Show full lists'}
                          </Button>
                        )}
                      </>
                    ) : !isOwnerLeaderboard && peerInsight ? (
                      <>
                        {peerInsight.headline ? (
                          <p className="text-base font-semibold leading-snug text-foreground">{peerInsight.headline}</p>
                        ) : null}

                        <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                          <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Their edge</h4>
                          <ul className="mt-2 list-inside list-disc space-y-1 text-[13px] text-foreground/90">
                            {(profileListsExpanded ? peerInsight.their_edge : peerInsight.their_edge.slice(0, 2)).map((x, i) => (
                              <li key={i}>{x}</li>
                            ))}
                          </ul>
                        </div>

                        <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                          <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Momentum</h4>
                          <p
                            className={cn(
                              'mt-2 text-[13px] leading-relaxed text-foreground/90',
                              !analysisExpanded && 'line-clamp-3',
                            )}
                          >
                            {peerInsight.session_story}
                          </p>
                          {peerInsight.session_story.length > 160 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="mt-2 h-auto px-0 text-xs font-semibold text-[color:var(--pri)]"
                              onClick={() => setAnalysisExpanded((x) => !x)}
                            >
                              {analysisExpanded ? 'Less' : 'More'}
                            </Button>
                          )}
                        </div>

                        <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                          <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Your playbook</h4>
                          <ul className="mt-2 list-inside list-disc space-y-1 text-[13px] text-foreground/90">
                            {(profileListsExpanded ? peerInsight.your_playbook : peerInsight.your_playbook.slice(0, 2)).map((x, i) => (
                              <li key={i}>{x}</li>
                            ))}
                          </ul>
                        </div>

                        <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                          <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Bridge</h4>
                          <ol className="mt-2 list-decimal space-y-1 pl-4 text-[13px] text-foreground/90">
                            {(profileListsExpanded ? peerInsight.bridge_the_gap : peerInsight.bridge_the_gap.slice(0, 2)).map((x, i) => (
                              <li key={i}>{x}</li>
                            ))}
                          </ol>
                        </div>

                        {(peerInsight.their_edge.length > 2 ||
                          peerInsight.your_playbook.length > 2 ||
                          peerInsight.bridge_the_gap.length > 2) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full border-[color:var(--line2)] bg-[color:var(--s2)]/50 font-semibold"
                            onClick={() => setProfileListsExpanded((x) => !x)}
                          >
                            {profileListsExpanded ? 'Shorter lists' : 'Full lists'}
                          </Button>
                        )}
                      </>
                    ) : (
                      <p className="py-6 text-center text-sm text-muted-foreground">Couldn&apos;t load AI notes.</p>
                    )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
            <DialogContent className="max-h-[min(90vh,840px)] max-w-3xl overflow-y-auto border border-[color:var(--line2)] bg-card p-0">
              <DialogHeader className="border-b border-[color:var(--line)] px-6 py-4 text-left">
                <DialogTitle className="text-lg font-semibold tracking-tight">Compare reps</DialogTitle>
                <DialogDescription className="text-[13px] text-muted-foreground">
                  Two-rep skill map — solid = first selected, dashed = second.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-6 px-6 py-5">
                {!comparePair || !compareRadarAxes ? (
                  <p className="text-sm text-muted-foreground">Pick two reps from the table and try again.</p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-medium text-foreground">
                        <span className="text-[color:var(--pri)]">{comparePair.a.name}</span>
                        <span className="mx-2 text-muted-foreground">vs</span>
                        <span className="text-foreground/90">{comparePair.b.name}</span>
                      </p>
                    </div>
                    <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                      <LeaderboardDualRadar
                        axes={compareRadarAxes}
                        centerTop={comparePair.a.name.trim().split(/\s+/)[0] ?? 'A'}
                        centerBottom={comparePair.b.name.trim().split(/\s+/)[0] ?? 'B'}
                      />
                      <p className="mt-2 text-center text-[10px] text-muted-foreground">
                        Normalized to your board caps so shapes are comparable.
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                        <p className="text-xs font-semibold text-[color:var(--pri)]">{comparePair.a.name}</p>
                        <div className="mt-3">
                          <ProfileMetricBars entry={comparePair.a} caps={boardCaps} />
                        </div>
                      </div>
                      <div className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-4')}>
                        <p className="text-xs font-semibold text-foreground">{comparePair.b.name}</p>
                        <div className="mt-3">
                          <ProfileMetricBars entry={comparePair.b} caps={boardCaps} />
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </DialogContent>
          </Dialog>

        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
