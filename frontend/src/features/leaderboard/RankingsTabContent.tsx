'use client'

import { useCallback, useEffect, useId, useMemo, useState, type MouseEvent } from 'react'
import {
  Flame, Search, Zap, Crown,
  Trophy, Gauge, Users, GitCompareArrows, TrendingUp, TrendingDown, Minus,
} from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
import { DataTablePagination } from '@/components/ui/data-table-pagination'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import {
  HATCH_LEARN_LIST_PANEL_CLASS,
  HATCH_LEARN_TABLE_CELL_PAD_CLASS,
  HATCH_LEARN_TABLE_HEAD_TEXT_CLASS,
  HATCH_LEARN_TABLE_THEAD_STICKY_CLASS,
  TABLE_BODY_TEXT_CLASS,
  hatchLearnTableBodyRowClass,
} from '@/components/hatch/hatchUiTokens'
import { api } from '@/lib/api/authFetch'
import { PODIUM_CARD_BASE, PODIUM_THEME } from '@/features/leaderboard/podiumTheme'
import { TeamPageEmptyPanel } from '@/features/team/TeamPageEmptyPanel'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer'
import { InsightPanelBody, InsightSidePanel, keepPositive } from '@/components/analytics/InsightSidePanel'
import {
  buildGamificationRankInsightPayload,
  RankInsight,
} from '@/features/leaderboard/rankInsight'

// ── Types ─────────────────────────────────────────────────────────────────────

interface Entry {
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

interface PeerInsight {
  target_name: string
  target_rank: number | null
  headline: string
  their_edge: string[]
  session_story: string
  your_playbook: string[]
  bridge_the_gap: string[]
}

interface CoachInsight {
  target_name: string
  target_team_rank: number | null
  headline: string
  doing_well: string[]
  objections_focus: string[]
  playbook_coaching: string[]
  analysis: string
  coaching_actions: string[]
}

interface InsightAxis {
  key: string
  label: string
  short: string
  you: number
  cohort: number
}

type BoardCaps = { maxXp: number; maxSess: number; maxStreak: number; maxEff: number }
type RangeKey = 'week' | 'month' | 'year'

// ── Helpers ───────────────────────────────────────────────────────────────────

const mkInitials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((p) => p[0] ?? '').join('').toUpperCase() || 'U'

/** Matches Hatch Learn leaderboard — blue scale only, no red/green. */
function scoreHueClass(pct: number) {
  if (pct >= 75) return 'text-[color:var(--blue)]'
  if (pct >= 55) return 'text-[color:var(--blue-h)]'
  if (pct >= 40) return 'text-[color:var(--t2)]'
  return 'text-[color:var(--t3)]'
}

function ChangeIndicator({ change }: { change: number }) {
  if (change > 0) {
    return (
      <div className="flex items-center gap-1 text-xs font-bold text-[color:var(--blue)]">
        <TrendingUp className="h-3 w-3" />
        <span>+{change}</span>
      </div>
    )
  }
  if (change < 0) {
    return (
      <div className="flex items-center gap-1 text-xs font-bold text-[color:var(--t2)]">
        <TrendingDown className="h-3 w-3" />
        <span>{change}</span>
      </div>
    )
  }
  return (
    <div className="flex items-center gap-1 text-xs font-bold text-[color:var(--t3)]">
      <Minus className="h-3 w-3" />
      <span>0</span>
    </div>
  )
}

const RANGE_PILL_GROUP =
  'inline-flex items-center gap-0.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-0.5'

const RANGE_PILL_LABELS: Record<RangeKey, string> = {
  week: 'Week',
  month: 'Month',
  year: 'Year',
}

function rangePillClass(active: boolean) {
  return cn(
    'rounded-[8px] px-3.5 py-1.5 text-sn-xs font-semibold transition-all duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--s2)]',
    active
      ? 'bg-[color:var(--blue)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.14)]'
      : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
  )
}

function xpPerSess(e: Entry) { return e.sessions > 0 ? e.score / e.sessions : 0 }
function safeAvg(e: Entry) { return e.avgScore >= 0 ? e.avgScore : 0 }
function safeBest(e: Entry) { return e.bestScore >= 0 ? e.bestScore : 0 }

function buildInsightAxes(me: Entry, cohort: Entry[], caps: BoardCaps): InsightAxis[] {
  const n = (v: number, cap: number) => (cap > 0 ? Math.round(Math.min(100, (v / cap) * 100)) : 0)
  const mean = (rows: Entry[], fn: (e: Entry) => number) =>
    rows.length ? rows.reduce((s, e) => s + fn(e), 0) / rows.length : 0
  return [
    { key: 'vol', label: 'Practice volume', short: 'Vol', you: n(me.sessions, caps.maxSess), cohort: n(mean(cohort, (e) => e.sessions), caps.maxSess) },
    { key: 'avg', label: 'Avg score', short: 'Avg', you: Math.min(100, safeAvg(me)), cohort: Math.min(100, Math.round(mean(cohort, safeAvg))) },
    { key: 'peak', label: 'Peak performance', short: 'Peak', you: Math.min(100, safeBest(me)), cohort: Math.min(100, Math.round(mean(cohort, safeBest))) },
    { key: 'xp', label: 'Total XP', short: 'XP', you: n(me.score, caps.maxXp), cohort: n(mean(cohort, (e) => e.score), caps.maxXp) },
    { key: 'streak', label: 'Streak', short: 'Streak', you: n(me.streak, caps.maxStreak), cohort: n(mean(cohort, (e) => e.streak), caps.maxStreak) },
    { key: 'eff', label: 'XP / session', short: 'Eff', you: n(xpPerSess(me), caps.maxEff), cohort: n(mean(cohort, xpPerSess), caps.maxEff) },
  ]
}

function buildDualAxes(a: Entry, b: Entry, caps: BoardCaps): InsightAxis[] {
  const n = (v: number, cap: number) => (cap > 0 ? Math.round(Math.min(100, (v / cap) * 100)) : 0)
  return [
    { key: 'vol', label: 'Practice volume', short: 'Vol', you: n(a.sessions, caps.maxSess), cohort: n(b.sessions, caps.maxSess) },
    { key: 'avg', label: 'Avg score', short: 'Avg', you: Math.min(100, safeAvg(a)), cohort: Math.min(100, safeAvg(b)) },
    { key: 'peak', label: 'Peak', short: 'Peak', you: Math.min(100, safeBest(a)), cohort: Math.min(100, safeBest(b)) },
    { key: 'xp', label: 'Total XP', short: 'XP', you: n(a.score, caps.maxXp), cohort: n(b.score, caps.maxXp) },
    { key: 'streak', label: 'Streak', short: 'Streak', you: n(a.streak, caps.maxStreak), cohort: n(b.streak, caps.maxStreak) },
    { key: 'eff', label: 'XP / sess', short: 'Eff', you: n(xpPerSess(a), caps.maxEff), cohort: n(xpPerSess(b), caps.maxEff) },
  ]
}

// ── Radar chart ───────────────────────────────────────────────────────────────

function DualRadar({
  axes,
  labelA = 'YOU',
  labelB = 'vs team',
}: {
  axes: InsightAxis[]
  labelA?: string
  labelB?: string
}) {
  const gradId = useId().replace(/:/g, '')
  const size = 260
  const cx = size / 2
  const cy = size / 2
  const R = 96
  const n = axes.length
  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2
  const pt = (i: number, r: number) => ({ x: cx + r * Math.cos(angle(i)), y: cy + r * Math.sin(angle(i)) })
  const poly = (vals: number[]) =>
    vals.map((v, i) => { const p = pt(i, R * Math.max(0.04, Math.min(1, v / 100))); return `${p.x},${p.y}` }).join(' ')

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="mx-auto max-w-full">
      <defs>
        <radialGradient id={gradId} cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor="rgba(79,142,247,0.35)" />
          <stop offset="100%" stopColor="rgba(79,142,247,0.06)" />
        </radialGradient>
      </defs>
      {[25, 50, 75, 100].map((r) => {
        const pts = axes.map((_, i) => { const p = pt(i, (R * r) / 100); return `${p.x},${p.y}` }).join(' ')
        return <polygon key={r} points={pts} fill="none" stroke="var(--line2)" strokeWidth="1" />
      })}
      {axes.map((_, i) => {
        const p = pt(i, R)
        return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="var(--line2)" strokeWidth="1" />
      })}
      <polygon points={poly(axes.map((a) => a.cohort))} fill="var(--s3)" stroke="var(--t3)" strokeWidth="1.5" strokeDasharray="4 3" strokeLinejoin="round" />
      <polygon points={poly(axes.map((a) => a.you))} fill={`url(#${gradId})`} stroke="var(--blue)" strokeWidth="2" strokeLinejoin="round" />
      {axes.map((a, i) => {
        const p = pt(i, R + 30)
        const anchor = p.x < cx - 4 ? 'end' : p.x > cx + 4 ? 'start' : 'middle'
        return <text key={a.key} x={p.x} y={p.y + 3} textAnchor={anchor} fontSize="8" fontWeight="700" fill="var(--t3)">{a.short}</text>
      })}
      <text x={cx} y={cy - 4} textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--t1)">{labelA}</text>
      <text x={cx} y={cy + 10} textAnchor="middle" fontSize="7" fontWeight="600" fill="var(--t3)">{labelB}</text>
    </svg>
  )
}

// ── Metric bars ───────────────────────────────────────────────────────────────

function MetricBars({ entry, caps }: { entry: Entry; caps: BoardCaps }) {
  const rows = [
    { label: 'Sessions', pct: caps.maxSess > 0 ? Math.min(100, (entry.sessions / caps.maxSess) * 100) : 0, raw: String(entry.sessions) },
    { label: 'Avg score', pct: entry.avgScore >= 0 ? entry.avgScore : 0, raw: entry.avgScore >= 0 ? `${entry.avgScore}%` : '0' },
    { label: 'Lifetime XP', pct: caps.maxXp > 0 ? Math.min(100, (entry.score / caps.maxXp) * 100) : 0, raw: entry.score.toLocaleString() },
    { label: 'Streak', pct: caps.maxStreak > 0 ? Math.min(100, (entry.streak / caps.maxStreak) * 100) : 0, raw: `${entry.streak}d` },
  ]
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="mb-1 flex items-center justify-between text-sn-xs font-medium">
            <span className="text-[color:var(--t2)]">{r.label}</span>
            <span className="tabular-nums text-[color:var(--t1)]">{r.raw}</span>
          </div>
          <div className="h-[3px] overflow-hidden rounded-sm bg-[color:var(--s4)]">
            <div className="h-full rounded-sm bg-[color:var(--blue)]" style={{ width: `${Math.round(r.pct)}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Podium card ───────────────────────────────────────────────────────────────

function PodiumCard({
  entry,
  place,
  isMe,
  isOwner,
  onOpen,
}: {
  entry: Entry
  place: 1 | 2 | 3
  isMe: boolean
  isOwner: boolean
  onOpen: () => void
}) {
  const theme = PODIUM_THEME[place]
  const avg = entry.avgScore >= 0 ? entry.avgScore : 0

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(PODIUM_CARD_BASE, theme.card, theme.shell, isMe && !isOwner && theme.youRing)}
    >
      <div className="mb-3 flex items-center gap-2">
        <span
          className={cn(
            'inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-md border px-2 text-xs font-bold tabular-nums',
            theme.rankBadge,
          )}
        >
          #{entry.rank}
        </span>
        {isMe && !isOwner && (
          <span className={cn('ml-auto rounded-full px-2.5 py-0.5 text-sn-xs font-bold uppercase tracking-wide', theme.youBadge)}>
            You
          </span>
        )}
      </div>
      <div className="mb-5 flex min-w-0 items-center gap-3">
        <div
          className={cn(
            'flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-sm font-bold',
            theme.avatar,
          )}
        >
          {mkInitials(entry.name)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-base font-bold tracking-tight text-[color:var(--t1)]">{entry.name}</p>
          <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">{entry.sessions} practice sessions</p>
        </div>
      </div>
      <div className={cn('space-y-3 rounded-lg p-3', theme.innerWell)}>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[color:var(--t2)]">Avg score</span>
          <span className={cn('font-bold tabular-nums', entry.avgScore >= 0 ? scoreHueClass(avg) : 'text-[color:var(--t3)]')}>
            {entry.avgScore >= 0 ? `${entry.avgScore}%` : '0'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[color:var(--t2)]">Training XP</span>
          <span className={cn('font-bold tabular-nums', theme.xpClass)}>{entry.score.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[color:var(--t2)]">Streak</span>
          <span className="font-bold tabular-nums text-[color:var(--t1)]">{entry.streak}d</span>
        </div>
        <div className="flex items-center justify-between pt-2 text-xs">
          <span className="font-medium text-[color:var(--t2)]">Rank Δ</span>
          <ChangeIndicator change={entry.change} />
        </div>
      </div>
    </button>
  )
}

// ── Loading skeleton ──────────────────────────────────────────────────────────

function TableSkeleton() {
  return (
    <div className="space-y-2 px-5 py-4">
      {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
        <div key={i} className="h-11 rounded-[8px] sn-skeleton" />
      ))}
    </div>
  )
}

function PodiumSkeleton() {
  const heights = ['md:min-h-[272px]', 'md:min-h-[300px]', 'md:min-h-[260px]'] as const
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-end md:gap-5">
      {heights.map((h, i) => (
        <div key={i} className={cn('min-h-[220px] rounded-2xl sn-skeleton', h)} />
      ))}
    </div>
  )
}


// ── Insight block ─────────────────────────────────────────────────────────────

function InsightList({ title, items, accent, expanded }: {
  title: string; items: string[]; accent?: string; expanded: boolean
}) {
  const shown = expanded ? items : items.slice(0, 2)
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
      <p className="text-sn-xs font-semibold uppercase tracking-[0.08em]" style={{ color: accent ?? 'var(--t3)' }}>{title}</p>
      <ul className="mt-2 space-y-1">
        {shown.map((x, i) => (
          <li key={i} className="flex gap-2 text-sn-sm leading-snug text-[color:var(--t1)]">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
            {x}
          </li>
        ))}
      </ul>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

const PER_PAGE = 12
const RANGE_LABELS: Record<RangeKey, string> = { week: 'This week', month: 'This month', year: 'This year' }
const RANKINGS_CACHE_TTL_MS = 60_000
const rankingsCache = new Map<string, { data: Entry[]; fetchedAt: number }>()

function rankingsCacheKey(userId: string, isOwner: boolean, range: RangeKey) {
  return `${isOwner ? 'team' : 'global'}:${userId}:${range}`
}

type RankingsTabContentProps = {
  focusUserId?: string | null
  onFocusConsumed?: () => void
  /** Owner portfolio: same team board + coaching UI as store admins. */
  asManager?: boolean
  embedded?: boolean
}

type RankingsKpiInput = {
  isOwner: boolean
  count: number
  avgTeam: number | null
  totalXp: number
  topName: string
  rank: number
  xp: number
  avg: number
  streak: number
  sessions: number
}

function rankingsKpi(title: string | null, input: RankingsKpiInput) {
  const blank = { value: '', summary: 'Select a metric to see how it is built.', facts: [] as { label: string; detail: string }[], learn: [] as string[] }
  if (title === 'Reps on board') {
    return {
      value: String(input.count),
      summary: 'Reps on the board are people with scored practice in this period. The order below follows training XP.',
      facts: [
        { label: 'Reps ranked', detail: String(input.count) },
        { label: 'Team XP', detail: input.totalXp.toLocaleString() },
      ],
      learn: ['Ask each rep to finish one scored scenario this week so the board reflects current practice.'],
    }
  }
  if (title === 'Team avg score') {
    return {
      value: input.avgTeam != null ? String(input.avgTeam) : '0',
      summary: 'This is the average of scored practice across reps who have a score. It is not the same as how many scenarios they finished.',
      facts: [
        { label: 'Average score', detail: input.avgTeam != null ? String(input.avgTeam) : '0' },
        { label: 'Reps ranked', detail: String(input.count) },
      ],
      learn: ['Have the team replay a scenario they already know and beat their last score. That lifts the average.'],
    }
  }
  if (title === 'Team XP') {
    return {
      value: input.totalXp.toLocaleString(),
      summary: 'Team XP is the sum of training XP from scored practice. Rank uses each person’s XP, not this total.',
      facts: [
        { label: 'Combined XP', detail: input.totalXp.toLocaleString() },
        { label: 'Reps ranked', detail: String(input.count) },
      ],
      learn: ['Every finished scenario adds to this total. One more scored run per rep is the fastest lift.'],
    }
  }
  if (title === 'Top rep') {
    return {
      value: input.topName || '—',
      summary: input.topName
        ? `${input.topName} leads because their scored practice produced the most training XP. Open their row to see what to copy.`
        : 'The leader appears after the first scored scenario.',
      facts: [{ label: 'Leader', detail: input.topName || '—' }],
      learn: input.topName
        ? [`Select ${input.topName} in the list to see the practice that put them first.`]
        : ['Finish a scored scenario to start the board.'],
    }
  }
  if (title === 'Your rank') {
    return {
      value: input.rank ? `#${input.rank}` : '—',
      summary: 'Your rank is your place by training XP. More scored scenarios move you up.',
      facts: [
        { label: 'Rank', detail: input.rank ? `#${input.rank}` : '—' },
        { label: 'Training XP', detail: input.xp.toLocaleString() },
        { label: 'Scenarios', detail: String(input.sessions) },
      ],
      learn: ['Score the next scenario. New XP is what changes this rank.'],
    }
  }
  if (title === 'Lifetime XP') {
    return {
      value: input.xp.toLocaleString(),
      summary: 'Lifetime XP is everything you have earned from scored practice. The board sorts on this number.',
      facts: [
        { label: 'XP', detail: input.xp.toLocaleString() },
        { label: 'Scenarios', detail: String(input.sessions) },
      ],
      learn: ['Complete the next scenario in your current module. A scored finish adds XP.'],
    }
  }
  if (title === 'Avg score') {
    return {
      value: String(input.avg),
      summary: 'Average score is the mean of your scored scenarios. It is separate from how much XP you have.',
      facts: [
        { label: 'Average', detail: String(input.avg) },
        { label: 'Scenarios', detail: String(input.sessions) },
      ],
      learn: ['Replay a scenario you know and beat your last score. That raises the average.'],
    }
  }
  if (title === 'Streak') {
    return {
      value: String(input.streak),
      summary: 'Streak is how many days in a row you have scored practice. It keeps new XP landing on the board.',
      facts: [{ label: 'Days', detail: String(input.streak) }],
      learn: [
        input.streak > 0
          ? `Practice again tomorrow to extend the ${input.streak}-day streak.`
          : 'Score a scenario today, then again tomorrow, to start a streak.',
      ],
    }
  }
  return blank
}

export function RankingsTabContent({
  focusUserId = null,
  onFocusConsumed,
  asManager = false,
  embedded = false,
}: RankingsTabContentProps) {
  const { user, getToken, role } = useAuthStore()
  const { initialized, initialize, summary } = useGamificationStore()
  const isOwner = asManager || role === 'admin'

  const [uiRange, setUiRange] = useState<RangeKey>('week')
  const cacheKey = user ? rankingsCacheKey(user.id, isOwner, uiRange) : null
  const cachedRankings = cacheKey ? rankingsCache.get(cacheKey) : undefined
  const [data, setData] = useState<Entry[]>(() => cachedRankings?.data ?? [])
  const [loading, setLoading] = useState(() => !cachedRankings)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)

  const [insightOpen, setInsightOpen] = useState(false)
  const [kpiTitle, setKpiTitle] = useState<string | null>(null)
  const [insightRow, setInsightRow] = useState<Entry | null>(null)
  const [peerInsight, setPeerInsight] = useState<PeerInsight | null>(null)
  const [rankInsight, setRankInsight] = useState<RankInsight | null>(null)
  const [coachInsight, setCoachInsight] = useState<CoachInsight | null>(null)

  useEffect(() => {
    if (user && !initialized) initialize().catch(console.error)
  }, [user, initialized, initialize])

  useEffect(() => {
    if (!user) return
    const key = rankingsCacheKey(user.id, isOwner, uiRange)
    const cached = rankingsCache.get(key)
    const cacheFresh = cached && Date.now() - cached.fetchedAt < RANKINGS_CACHE_TTL_MS

    if (cached) {
      setData(cached.data)
      setLoading(false)
      if (cacheFresh) return
    } else {
      setData([])
      setLoading(true)
    }

    let cancelled = false
    ;(async () => {
      try {
        const token = await getToken()
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
        const base = isOwner ? '/api/gamification/leaderboard/team' : '/api/gamification/leaderboard'
        const res = await fetch(`${apiUrl}${base}?range=${uiRange}`, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        })
        if (!res.ok) throw new Error()
        const raw = await res.json()
        const nextData = raw.map((e: any, idx: number) => ({
          user_id: e.user_id || '',
          rank: e.rank || idx + 1,
          name: e.name || e.user_name || 'Unknown',
          score: e.xp_total || e.total_points || 0,
          avgScore: e.average_score > 0 ? Math.round(e.average_score) : -1,
          bestScore: e.best_score > 0 ? Math.round(e.best_score) : -1,
          streak: e.streak_current || e.streak || 0,
          sessions: e.total_sessions || 0,
          change: e.previous_rank != null ? (e.previous_rank - (e.rank || idx + 1)) : 0,
        }))
        rankingsCache.set(key, { data: nextData, fetchedAt: Date.now() })
        if (!cancelled) setData(nextData)
      } catch {
        if (!cancelled && !cached) setData([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user, getToken, isOwner, uiRange])

  const currentUserId = user?.id ?? ''
  const myEntry = useMemo(() => data.find((e) => e.user_id === currentUserId), [data, currentUserId])

  // Podium: visual order #2 · #1 · #3
  const podiumSteps = useMemo(() => {
    const top3 = [...data].sort((a, b) => a.rank - b.rank).slice(0, 3)
    if (top3.length === 3) return [
      { entry: top3[1]!, place: 2 as const },
      { entry: top3[0]!, place: 1 as const },
      { entry: top3[2]!, place: 3 as const },
    ]
    if (top3.length === 2) return [
      { entry: top3[1]!, place: 2 as const },
      { entry: top3[0]!, place: 1 as const },
    ]
    if (top3.length === 1) return [{ entry: top3[0]!, place: 1 as const }]
    return []
  }, [data])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? data.filter((e) => e.name.toLowerCase().includes(q)) : data
  }, [data, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const pageRows = useMemo(() => {
    const start = (page - 1) * PER_PAGE
    return filtered.slice(start, start + PER_PAGE)
  }, [filtered, page])

  useEffect(() => { setPage(1) }, [search, uiRange])
  useEffect(() => { if (page > totalPages) setPage(totalPages) }, [page, totalPages])

  const caps = useMemo((): BoardCaps => {
    if (!data.length) return { maxXp: 1, maxSess: 1, maxStreak: 1, maxEff: 1 }
    return {
      maxXp: Math.max(1, ...data.map((e) => e.score)),
      maxSess: Math.max(1, ...data.map((e) => e.sessions)),
      maxStreak: Math.max(1, ...data.map((e) => e.streak)),
      maxEff: Math.max(1, ...data.map(xpPerSess)),
    }
  }, [data])

  const teamPulse = useMemo(() => {
    if (!isOwner || !data.length) return null
    const withAvg = data.filter((e) => e.avgScore >= 0)
    const avgTeam = withAvg.length
      ? Math.round(withAvg.reduce((s, e) => s + e.avgScore, 0) / withAvg.length)
      : null
    const top = [...data].sort((a, b) => a.rank - b.rank)[0]
    return { count: data.length, avgTeam, topName: top?.name ?? '', totalXp: data.reduce((s, e) => s + e.score, 0) }
  }, [isOwner, data])

  const toggleCompare = useCallback((id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= 2) return [prev[1]!, id]
      return [...prev, id]
    })
  }, [])

  const comparePair = useMemo(() => {
    if (compareIds.length !== 2) return null
    const a = data.find((e) => e.user_id === compareIds[0])
    const b = data.find((e) => e.user_id === compareIds[1])
    return a && b ? { a, b } : null
  }, [compareIds, data])

  const compareAxes = useMemo(() => comparePair ? buildDualAxes(comparePair.a, comparePair.b, caps) : null, [comparePair, caps])

  const openInsight = useCallback((row: Entry) => {
    setInsightRow(row)
    setPeerInsight(null)
    setCoachInsight(null)
    setInsightOpen(true)
  }, [])

  const closeInsight = useCallback(() => {
    setInsightOpen(false)
    setInsightRow(null)
    setPeerInsight(null)
    setRankInsight(null)
    setCoachInsight(null)
  }, [])

  const isSelfInsight = Boolean(insightRow && insightRow.user_id === currentUserId && !isOwner)

  useEffect(() => {
    if (!focusUserId || loading || !data.length) return
    const entry = data.find((e) => e.user_id === focusUserId)
    if (entry) {
      openInsight(entry)
      onFocusConsumed?.()
    }
  }, [focusUserId, loading, data, openInsight, onFocusConsumed])

  useEffect(() => {
    if (!insightOpen || !insightRow) return
    let cancelled = false
    ;(async () => {
      setPeerInsight(null)
      setRankInsight(null)
      setCoachInsight(null)
      if (isOwner) {
        const res = await api.post<CoachInsight>('/api/gamification/leaderboard/insights/rep-coach', { target_user_id: insightRow.user_id })
        if (!cancelled) {
          if (res.data) setCoachInsight(res.data)
        }
      } else if (insightRow.user_id === currentUserId) {
        const cohort = data.filter((entry) => entry.user_id !== insightRow.user_id).slice(0, 12)
        const axes = cohort.length
          ? buildInsightAxes(insightRow, cohort, caps).map(({ key, label, you, cohort: cohortVal }) => ({
              key,
              label,
              you,
              cohort: cohortVal,
            }))
          : []
        const res = await api.post<RankInsight>(
          '/api/gamification/leaderboard/insights/rank',
          buildGamificationRankInsightPayload(insightRow, cohort, axes),
        )
        if (!cancelled) {
          if (res.data) setRankInsight(res.data)
        }
      } else {
        const res = await api.post<PeerInsight>('/api/gamification/leaderboard/insights/peer', { target_user_id: insightRow.user_id })
        if (!cancelled) {
          if (res.data) setPeerInsight(res.data)
        }
      }
    })()
    return () => { cancelled = true }
  }, [insightOpen, insightRow, isOwner, currentUserId, data, caps])

  const colCount = isOwner ? 8 : 7

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div
      className={cn(
        'mx-auto w-full space-y-6',
        embedded ? 'max-w-none px-0 pb-2 pt-0' : 'max-w-none px-4 pb-10 pt-2 sm:px-7',
      )}
      aria-busy={loading}
    >

      {/* ── Sales Podium: stats + top 3 ── */}
      <section aria-label="Sales Podium" className="space-y-4">
        <h2 className="text-sn-base font-semibold tracking-[-0.01em] text-[color:var(--t1)]">Sales Podium</h2>

      {isOwner && !embedded && (loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-[88px] rounded-[12px] sn-skeleton" />)}
        </div>
      ) : teamPulse ? (
        <section
          aria-label="Team ranking key metrics"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
        >
          <WorkspaceKpiStatisticCard
            title="Reps on board"
            valueDisplay={String(teamPulse.count)}
            deltaDisplay=""
            tone="neutral"
            comparisonLead="in your org"
            priorDisplay="Active on the board"
            headerIcon={Users}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
            selected={kpiTitle === 'Reps on board'}
            onClick={() => setKpiTitle('Reps on board')}
          />
          <WorkspaceKpiStatisticCard
            title="Team avg score"
            valueDisplay={teamPulse.avgTeam != null ? String(teamPulse.avgTeam) : '0'}
            deltaDisplay=""
            tone="neutral"
            comparisonLead={RANGE_LABELS[uiRange].toLowerCase()}
            priorDisplay="Session quality"
            headerIcon={Gauge}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
            selected={kpiTitle === 'Team avg score'}
            onClick={() => setKpiTitle('Team avg score')}
          />
          <WorkspaceKpiStatisticCard
            title="Team XP"
            valueDisplay={teamPulse.totalXp.toLocaleString()}
            deltaDisplay=""
            tone="neutral"
            comparisonLead={RANGE_LABELS[uiRange].toLowerCase()}
            priorDisplay="Lifetime points"
            headerIcon={Zap}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.orange}
            selected={kpiTitle === 'Team XP'}
            onClick={() => setKpiTitle('Team XP')}
          />
          <WorkspaceKpiStatisticCard
            title="Top rep"
            valueDisplay={teamPulse.topName}
            deltaDisplay=""
            tone="neutral"
            comparisonLead="by XP rank"
            priorDisplay="Current leader"
            headerIcon={Trophy}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
            selected={kpiTitle === 'Top rep'}
            onClick={() => setKpiTitle('Top rep')}
          />
        </section>
      ) : null)}

      {!isOwner && (loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-[88px] rounded-[12px] sn-skeleton" />)}
        </div>
      ) : (myEntry || summary) ? (
        <section
          aria-label="Your ranking key metrics"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
        >
          <WorkspaceKpiStatisticCard
            title="Your rank"
            valueDisplay={`#${myEntry?.rank ?? summary?.rank ?? '0'}`}
            deltaDisplay=""
            tone="neutral"
            comparisonLead="on the board"
            priorDisplay="Current position"
            headerIcon={Trophy}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
            selected={kpiTitle === 'Your rank'}
            onClick={() => setKpiTitle('Your rank')}
          />
          <WorkspaceKpiStatisticCard
            title="Lifetime XP"
            valueDisplay={(myEntry?.score ?? summary?.xp_total ?? 0).toLocaleString()}
            deltaDisplay=""
            tone="neutral"
            comparisonLead="total earned"
            priorDisplay="All-time points"
            headerIcon={Zap}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
            selected={kpiTitle === 'Lifetime XP'}
            onClick={() => setKpiTitle('Lifetime XP')}
          />
          <WorkspaceKpiStatisticCard
            title="Avg score"
            valueDisplay={
              myEntry && myEntry.avgScore >= 0
                ? String(myEntry.avgScore)
                : summary?.average_score != null
                  ? String(summary.average_score)
                  : '0'
            }
            deltaDisplay=""
            tone="neutral"
            comparisonLead="session quality"
            priorDisplay="Practice average"
            headerIcon={Gauge}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.orange}
            selected={kpiTitle === 'Avg score'}
            onClick={() => setKpiTitle('Avg score')}
          />
          <WorkspaceKpiStatisticCard
            title="Streak"
            valueDisplay={`${myEntry?.streak ?? summary?.streak_current ?? 0}`}
            deltaDisplay=""
            tone="neutral"
            comparisonLead="days"
            priorDisplay="Daily practice"
            headerIcon={Flame}
            headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
            selected={kpiTitle === 'Streak'}
            onClick={() => setKpiTitle('Streak')}
          />
        </section>
      ) : null)}

        {embedded && loading ? null : loading ? (
          <PodiumSkeleton />
        ) : podiumSteps.length === 0 ? (
          <TeamPageEmptyPanel
            icon={Trophy}
            title="No rankings yet"
            description={
              isOwner
                ? 'When reps complete practice sessions this period, they will appear on the podium and full board below.'
                : 'Complete a practice session to earn XP and show up on the leaderboard.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-end md:gap-5">
            {podiumSteps.map(({ entry, place }) => (
              <PodiumCard
                key={entry.user_id}
                entry={entry}
                place={place}
                isMe={entry.user_id === currentUserId}
                isOwner={isOwner}
                onOpen={() => openInsight(entry)}
              />
            ))}
          </div>
        )}
      </section>

      {/* ── Rankings table ── */}
      <div className={cn(HATCH_LEARN_LIST_PANEL_CLASS, 'space-y-0 overflow-hidden p-0')} aria-label="Team rankings">
        <div className="bg-[color:var(--s2)]">
          <div className="flex flex-col gap-4 px-5 py-4 sm:px-6 sm:py-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
            <div className="min-w-0 flex-1">
              <p className="text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                Practice leaderboard
              </p>
              <h2 className="mt-1 text-sn-md font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-sn-md">
                {isOwner ? 'Full team board' : 'Everyone on the board'}
              </h2>
            </div>
            <div className="relative w-full shrink-0 lg:w-[min(100%,300px)]">
              <label htmlFor="rankings-search" className="sr-only">
                Search reps
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                aria-hidden
              />
              <input
                id="rankings-search"
                type="search"
                placeholder="Search reps…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={cn(
                  'h-10 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
                  'pl-9 pr-3 text-sn-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)]',
                  'outline-none transition-[border-color,box-shadow,background-color] duration-150',
                  'hover:border-[color:var(--line)]',
                  'focus-visible:border-[color:var(--bb)] focus-visible:bg-[color:var(--s2)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/20',
                )}
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 px-5 pb-4 pt-0 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:pb-4">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-sn-xs font-medium text-[color:var(--t3)]">Period</span>
              <div className={RANGE_PILL_GROUP} role="tablist" aria-label="Leaderboard time range">
                {(['week', 'month', 'year'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={uiRange === k}
                    onClick={() => setUiRange(k)}
                    className={rangePillClass(uiRange === k)}
                  >
                    {RANGE_PILL_LABELS[k]}
                  </button>
                ))}
              </div>
              <span className="text-sn-xs text-[color:var(--t3)]" aria-live="polite">
                {RANGE_LABELS[uiRange]}
                {filtered.length > 0
                  ? ` · ${filtered.length} rep${filtered.length === 1 ? '' : 's'}`
                  : ''}
              </span>
            </div>

            {isOwner ? (
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {compareIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setCompareIds([])}
                    className={cn(
                      'inline-flex h-9 items-center rounded-[9px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
                      'px-3 text-sn-xs font-medium text-[color:var(--t2)] transition-colors',
                      'hover:border-[color:var(--line)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                    )}
                  >
                    Clear
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={compareIds.length < 2}
                  onClick={() => setCompareOpen(true)}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3.5 text-sn-xs font-semibold transition-all',
                    compareIds.length >= 2
                      ? 'bg-[color:var(--blue)] text-white hover:brightness-110'
                      : 'cursor-not-allowed border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t3)]',
                  )}
                >
                  <GitCompareArrows className="size-3.5" aria-hidden />
                  Compare
                  {compareIds.length > 0 ? ` (${compareIds.length}/2)` : ''}
                </button>
              </div>
            ) : null}
          </div>
        </div>
        <div className="overflow-x-auto">
          {embedded && loading ? null : loading ? (
            <TableSkeleton />
          ) : (
            <table className={cn('sn-table-05 ', 'sn-data-table w-full min-w-[760px] border-collapse text-left text-sn-sm', TABLE_BODY_TEXT_CLASS)}>
              <thead className={HATCH_LEARN_TABLE_THEAD_STICKY_CLASS}>
                <tr>
                  {isOwner && <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'w-10')} aria-hidden />}
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-left align-middle')}>Rank</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-left align-middle')}>Rep</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-right align-middle')}>Sessions</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-right align-middle')}>Avg</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-right align-middle')}>XP</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-right align-middle')}>Streak</th>
                  <th className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, HATCH_LEARN_TABLE_HEAD_TEXT_CLASS, 'text-right align-middle')}>Δ</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row, i) => {
                  const isMe = row.user_id === currentUserId && !isOwner
                  const rowIndex = (page - 1) * PER_PAGE + i
                  return (
                    <tr
                      key={row.user_id || i}
                      role="button"
                      tabIndex={0}
                      onClick={() => openInsight(row)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          openInsight(row)
                        }
                      }}
                      className={cn(
                        'cursor-pointer min-h-[56px]',
                        hatchLearnTableBodyRowClass(rowIndex, { emphasis: isMe }),
                      )}
                    >
                      {isOwner && (
                        <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'align-middle')} onClick={(e: MouseEvent) => e.stopPropagation()}>
                          <Checkbox
                            checked={compareIds.includes(row.user_id)}
                            onCheckedChange={() => toggleCompare(row.user_id)}
                            aria-label={`Select ${row.name}`}
                          />
                        </td>
                      )}
                      <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'align-middle')}>
                        <span className={cn('inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 text-xs font-bold tabular-nums', TABLE_BODY_TEXT_CLASS)}>
                          #{row.rank}
                        </span>
                      </td>
                      <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'align-middle')}>
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-xs font-bold text-white">
                            {mkInitials(row.name)}
                          </div>
                          <span className={cn('truncate font-medium', isMe ? 'text-[color:var(--blue)]' : TABLE_BODY_TEXT_CLASS)}>
                            {row.name}
                            {isMe && (
                              <span className="ml-1.5 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]/80">You</span>
                            )}
                          </span>
                        </div>
                      </td>
                      <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'text-right tabular-nums text-[color:var(--t2)]')}>{row.sessions}</td>
                      <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'text-right tabular-nums')}>
                        <span className={cn('font-medium', row.avgScore >= 0 ? scoreHueClass(row.avgScore) : 'text-[color:var(--t3)]')}>
                          {row.avgScore >= 0 ? `${row.avgScore}%` : '0'}
                        </span>
                      </td>
                      <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'text-right')}>
                        <span className={cn('font-semibold tabular-nums', TABLE_BODY_TEXT_CLASS)}>{row.score.toLocaleString()}</span>
                      </td>
                      <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'text-right tabular-nums text-[color:var(--t2)]')}>{row.streak}d</td>
                      <td className={cn(HATCH_LEARN_TABLE_CELL_PAD_CLASS, 'text-right align-middle')}>
                        <div onClick={(e: MouseEvent) => e.stopPropagation()}>
                          <ChangeIndicator change={row.change} />
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {filtered.length === 0 && !loading && (
                  <tr>
                    <td colSpan={colCount} className="p-0">
                      <div className="px-5 py-10">
                        <TeamPageEmptyPanel
                          icon={search ? Users : Trophy}
                          title={search ? 'No matches' : 'No reps on the board'}
                          description={
                            search
                              ? `No teammate names match "${search}". Try another search or clear the filter.`
                              : isOwner
                                ? 'Invite sales reps and have them complete practice sessions to populate the leaderboard.'
                                : 'Practice sessions will add XP and move you up the board.'
                          }
                          className="border-0 bg-transparent shadow-none"
                        />
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
        {!loading && filtered.length > PER_PAGE && (
          <DataTablePagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={filtered.length}
            itemsPerPage={PER_PAGE}
            onPageChange={setPage}
            className="px-1"
          />
        )}
      </div>

      <InsightSidePanel
        open={kpiTitle != null}
        onClose={() => setKpiTitle(null)}
        title={kpiTitle ?? ''}
        value={rankingsKpi(kpiTitle, {
          isOwner,
          count: teamPulse?.count ?? data.length,
          avgTeam: teamPulse?.avgTeam ?? null,
          totalXp: teamPulse?.totalXp ?? 0,
          topName: teamPulse?.topName ?? '',
          rank: myEntry?.rank ?? summary?.rank ?? 0,
          xp: myEntry?.score ?? summary?.xp_total ?? 0,
          avg: myEntry && myEntry.avgScore >= 0 ? myEntry.avgScore : summary?.average_score ?? 0,
          streak: myEntry?.streak ?? summary?.streak_current ?? 0,
          sessions: myEntry?.sessions ?? 0,
        }).value}
        summary={rankingsKpi(kpiTitle, {
          isOwner,
          count: teamPulse?.count ?? data.length,
          avgTeam: teamPulse?.avgTeam ?? null,
          totalXp: teamPulse?.totalXp ?? 0,
          topName: teamPulse?.topName ?? '',
          rank: myEntry?.rank ?? summary?.rank ?? 0,
          xp: myEntry?.score ?? summary?.xp_total ?? 0,
          avg: myEntry && myEntry.avgScore >= 0 ? myEntry.avgScore : summary?.average_score ?? 0,
          streak: myEntry?.streak ?? summary?.streak_current ?? 0,
          sessions: myEntry?.sessions ?? 0,
        }).summary}
        facts={rankingsKpi(kpiTitle, {
          isOwner,
          count: teamPulse?.count ?? data.length,
          avgTeam: teamPulse?.avgTeam ?? null,
          totalXp: teamPulse?.totalXp ?? 0,
          topName: teamPulse?.topName ?? '',
          rank: myEntry?.rank ?? summary?.rank ?? 0,
          xp: myEntry?.score ?? summary?.xp_total ?? 0,
          avg: myEntry && myEntry.avgScore >= 0 ? myEntry.avgScore : summary?.average_score ?? 0,
          streak: myEntry?.streak ?? summary?.streak_current ?? 0,
          sessions: myEntry?.sessions ?? 0,
        }).facts}
        learnTitle={isOwner && !isSelfInsight ? 'What to do' : kpiTitle === 'Top rep' ? 'What to learn' : 'What to do'}
        learn={rankingsKpi(kpiTitle, {
          isOwner,
          count: teamPulse?.count ?? data.length,
          avgTeam: teamPulse?.avgTeam ?? null,
          totalXp: teamPulse?.totalXp ?? 0,
          topName: teamPulse?.topName ?? '',
          rank: myEntry?.rank ?? summary?.rank ?? 0,
          xp: myEntry?.score ?? summary?.xp_total ?? 0,
          avg: myEntry && myEntry.avgScore >= 0 ? myEntry.avgScore : summary?.average_score ?? 0,
          streak: myEntry?.streak ?? summary?.streak_current ?? 0,
          sessions: myEntry?.sessions ?? 0,
        }).learn}
      />

      <OwnerSideDrawer
        open={insightOpen}
        onClose={closeInsight}
        title={insightRow?.name ?? 'Rep'}
        subtitle={insightRow ? `#${insightRow.rank} on the board` : undefined}
        widthClassName="max-w-md"
      >
        {insightRow ? (
          <InsightPanelBody
            value={`#${insightRow.rank}`}
            summary={
              insightRow.user_id === currentUserId
                ? `You are #${insightRow.rank} because scored practice turns into XP. This is your place on the board right now.`
                : `${insightRow.name} is #${insightRow.rank} because their scored practice produced ${insightRow.score.toLocaleString()} XP. These are strengths worth copying.`
            }
            facts={[
              { label: 'Rank', detail: `#${insightRow.rank}` },
              { label: 'Training XP', detail: insightRow.score.toLocaleString() },
              { label: 'Scenarios', detail: String(insightRow.sessions) },
              ...(insightRow.avgScore >= 0 ? [{ label: 'Average score', detail: String(insightRow.avgScore) }] : []),
              ...(insightRow.streak > 0 ? [{ label: 'Practice streak', detail: `${insightRow.streak} days` }] : []),
            ]}
            learnTitle={insightRow.user_id === currentUserId ? 'What to do' : 'What to learn'}
            learn={keepPositive(
              insightRow.user_id === currentUserId
                ? [
                    ...(rankInsight?.next_actions ?? []),
                    ...(rankInsight?.graph_annotations ?? []),
                    insightRow.streak > 0
                      ? `Keep the ${insightRow.streak}-day streak. Daily scored practice is what holds this rank.`
                      : 'Score the next scenario. New XP is what changes this rank.',
                  ]
                : [
                    ...(coachInsight?.doing_well ?? []),
                    ...(peerInsight?.their_edge ?? []),
                    ...(peerInsight?.your_playbook ?? []),
                    coachInsight?.headline,
                    peerInsight?.headline,
                    insightRow.streak > 0
                      ? `${insightRow.name.split(' ')[0]} practices on a ${insightRow.streak}-day streak. Match that with one scored scenario a day.`
                      : null,
                    insightRow.sessions > 0
                      ? `${insightRow.sessions} scored scenarios built this rank. Finish scenarios at that pace.`
                      : null,
                    insightRow.avgScore >= 0
                      ? `An average of ${insightRow.avgScore} comes from repeating scenarios, not from one strong session.`
                      : null,
                  ],
            )}
          />
        ) : (
          <p className="text-sn-sm text-[color:var(--t2)]">Select a rep to see why they are on the board.</p>
        )}
      </OwnerSideDrawer>

      {/* ── Compare Dialog ── */}
      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent
          style={{ width: 'min(92vw, 680px)', maxWidth: 'none' }}
          className="max-h-[min(90vh,780px)] overflow-y-auto border border-[color:var(--line)] bg-[color:var(--s1)] p-0 shadow-lg"
        >
          <DialogHeader className="border-b border-[color:var(--line2)] px-6 py-4 text-left">
            <DialogTitle className="text-sn-base font-semibold tracking-[-0.01em] text-[color:var(--t1)]">Compare reps</DialogTitle>
            <DialogDescription className="text-sn-xs text-[color:var(--t3)]">
              Side-by-side skill shape — solid = first selected, dashed = second.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5 px-6 py-5">
            {!comparePair || !compareAxes ? (
              <p className="text-sn-xs text-[color:var(--t3)]">Select two reps from the table to compare.</p>
            ) : (
              <>
                <p className="text-sn-sm font-medium text-[color:var(--t1)]">
                  <span style={{ color: 'var(--blue)' }}>{comparePair.a.name}</span>
                  <span className="mx-2 text-[color:var(--t3)]">vs</span>
                  <span className="text-[color:var(--t2)]">{comparePair.b.name}</span>
                </p>
                <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                  <DualRadar
                    axes={compareAxes}
                    labelA={comparePair.a.name.split(' ')[0] ?? 'A'}
                    labelB={comparePair.b.name.split(' ')[0] ?? 'B'}
                  />
                  <p className="mt-2 text-center text-sn-xs text-[color:var(--t3)]">Shapes normalized to board caps.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[{ label: comparePair.a.name, entry: comparePair.a }, { label: comparePair.b.name, entry: comparePair.b }].map(({ label, entry }) => (
                    <div key={entry.user_id} className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                      <p className="mb-3 text-sn-xs font-semibold text-[color:var(--t1)]">{label}</p>
                      <MetricBars entry={entry} caps={caps} />
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
