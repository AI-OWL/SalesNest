'use client'

import { useCallback, useEffect, useId, useMemo, useState, type MouseEvent } from 'react'
import {
  Flame, Search, Sparkles, Zap, Loader2, Crown,
  Trophy, Gauge, Users, GitCompareArrows, TrendingUp, TrendingDown, Minus,
} from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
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

function scoreVars(score: number): { fg: string; bg: string; fill: string } {
  if (score >= 75) return { fg: 'var(--g)', bg: 'rgba(48,209,88,.12)', fill: 'var(--g)' }
  if (score >= 55) return { fg: 'var(--blue)', bg: 'rgba(79,142,247,.12)', fill: 'var(--blue)' }
  if (score >= 40) return { fg: 'var(--t2)', bg: 'var(--s3)', fill: 'var(--t2)' }
  return { fg: 'var(--r)', bg: 'rgba(255,69,58,.12)', fill: 'var(--r)' }
}

function rankColor(rank: number): string {
  if (rank === 1) return 'var(--a)'
  if (rank <= 3) return 'var(--t2)'
  return 'var(--t2)'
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
    { label: 'Avg score', pct: entry.avgScore >= 0 ? entry.avgScore : 0, raw: entry.avgScore >= 0 ? `${entry.avgScore}%` : '—' },
    { label: 'Lifetime XP', pct: caps.maxXp > 0 ? Math.min(100, (entry.score / caps.maxXp) * 100) : 0, raw: entry.score.toLocaleString() },
    { label: 'Streak', pct: caps.maxStreak > 0 ? Math.min(100, (entry.streak / caps.maxStreak) * 100) : 0, raw: `${entry.streak}d` },
  ]
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="mb-1 flex items-center justify-between text-[11px] font-medium">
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

// ── Stat tile ─────────────────────────────────────────────────────────────────

function StatTile({ label, value, sub, accent, icon: Icon }: {
  label: string; value: string; sub: string; accent: string; icon: React.ElementType
}) {
  return (
    <div className="rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">{label}</p>
        <Icon className="h-3.5 w-3.5 shrink-0 text-[color:var(--t2)]" />
      </div>
      <p className="mt-2 truncate text-[22px] font-bold tabular-nums tracking-[-0.02em]" style={{ color: accent }}>{value}</p>
      <p className="mt-0.5 text-[11px] text-[color:var(--t1)]">{sub}</p>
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
  const display = entry.avgScore >= 0 ? entry.avgScore : 0
  const c = scoreVars(display)

  const placeTheme = {
    1: {
      border: 'var(--a)',
      bg: 'rgba(255,159,10,0.05)',
      bgHover: 'rgba(255,159,10,0.09)',
      badgeBg: 'rgba(255,159,10,0.15)',
      badgeColor: 'var(--a)',
      scale: true,
    },
    2: {
      border: 'rgba(148,163,184,0.55)',
      bg: 'rgba(148,163,184,0.06)',
      bgHover: 'rgba(148,163,184,0.11)',
      badgeBg: 'rgba(148,163,184,0.18)',
      badgeColor: 'rgb(148,163,184)',
      scale: false,
    },
    3: {
      border: 'rgba(180,110,60,0.45)',
      bg: 'rgba(180,110,60,0.05)',
      bgHover: 'rgba(180,110,60,0.09)',
      badgeBg: 'rgba(180,110,60,0.16)',
      badgeColor: 'rgb(194,134,90)',
      scale: false,
    },
  }[place]

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'group w-full rounded-[12px] border p-4 text-left transition-all duration-150',
        placeTheme.scale && 'sm:scale-[1.02] sm:shadow-sm',
      )}
      style={{
        borderColor: placeTheme.border,
        backgroundColor: placeTheme.bg,
      }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = placeTheme.bgHover }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = placeTheme.bg }}
    >
      {/* Rank badge row */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span
            className="flex size-[22px] items-center justify-center rounded-md"
            style={{
              background: placeTheme.badgeBg,
              color: placeTheme.badgeColor,
            }}
          >
            {place === 1 ? <Crown className="h-3 w-3" /> : <Trophy className="h-3 w-3" />}
          </span>
          <span
            className="text-[12px] font-bold tabular-nums"
            style={{ color: placeTheme.badgeColor }}
          >
            #{entry.rank}
          </span>
        </div>
        {isMe && !isOwner && (
          <span
            className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide"
            style={{ background: 'rgba(79,142,247,0.12)', color: 'var(--blue)' }}
          >
            You
          </span>
        )}
      </div>

      {/* Avatar + name */}
      <div className="mb-4 flex items-center gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-[12px] font-bold"
          style={{ background: c.bg, color: c.fg }}
        >
          {mkInitials(entry.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">{entry.name}</p>
          <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">{entry.sessions} sessions</p>
        </div>
      </div>

      {/* Key stats */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-[8px] bg-[color:var(--s3)] px-2.5 py-2">
          <p className="text-[9px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">Avg score</p>
          <p
            className="mt-0.5 text-[15px] font-bold tabular-nums"
            style={{ color: entry.avgScore >= 0 ? c.fg : 'var(--t2)' }}
          >
            {entry.avgScore >= 0 ? `${entry.avgScore}%` : '—'}
          </p>
        </div>
        <div className="rounded-[8px] bg-[color:var(--s3)] px-2.5 py-2">
          <p className="text-[9px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">Total XP</p>
          <p className="mt-0.5 text-[15px] font-bold tabular-nums text-[color:var(--t1)]">
            {entry.score.toLocaleString()}
          </p>
        </div>
      </div>

      <p className="mt-3 text-center text-[10px] text-[color:var(--t2)] opacity-0 transition-opacity group-hover:opacity-100">
        {isOwner ? 'Open coaching brief →' : 'Open AI breakdown →'}
      </p>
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
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-[168px] rounded-[12px] sn-skeleton" />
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
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em]" style={{ color: accent ?? 'var(--t3)' }}>{title}</p>
      <ul className="mt-2 space-y-1">
        {shown.map((x, i) => (
          <li key={i} className="flex gap-2 text-[13px] leading-snug text-[color:var(--t1)]">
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

export function RankingsTabContent() {
  const { user, getToken } = useAuthStore()
  const { initialized, initialize, summary } = useGamificationStore()
  const isOwner = user?.role === 'owner' || user?.role === 'admin'

  const [data, setData] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [uiRange, setUiRange] = useState<RangeKey>('week')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)

  const [insightOpen, setInsightOpen] = useState(false)
  const [insightRow, setInsightRow] = useState<Entry | null>(null)
  const [peerInsight, setPeerInsight] = useState<PeerInsight | null>(null)
  const [coachInsight, setCoachInsight] = useState<CoachInsight | null>(null)
  const [insightLoading, setInsightLoading] = useState(false)
  const [analysisExpanded, setAnalysisExpanded] = useState(false)
  const [listsExpanded, setListsExpanded] = useState(false)

  useEffect(() => {
    if (user && !initialized) initialize().catch(console.error)
  }, [user, initialized, initialize])

  useEffect(() => {
    if (!user) return
    setLoading(true)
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
        setData(raw.map((e: any, idx: number) => ({
          user_id: e.user_id || '',
          rank: e.rank || idx + 1,
          name: e.name || e.user_name || 'Unknown',
          score: e.xp_total || e.total_points || 0,
          avgScore: e.average_score > 0 ? Math.round(e.average_score) : -1,
          bestScore: e.best_score > 0 ? Math.round(e.best_score) : -1,
          streak: e.streak_current || e.streak || 0,
          sessions: e.total_sessions || 0,
          change: e.previous_rank != null ? (e.previous_rank - (e.rank || idx + 1)) : 0,
        })))
      } catch {
        setData([])
      } finally {
        setLoading(false)
      }
    })()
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
    return { count: data.length, avgTeam, topName: top?.name ?? '—', totalXp: data.reduce((s, e) => s + e.score, 0) }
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

  const insightAxes = useMemo(() => {
    if (!insightRow || data.length < 2) return null
    const cohort = data.filter((e) => e.user_id !== insightRow.user_id).slice(0, 12)
    return cohort.length ? buildInsightAxes(insightRow, cohort, caps) : null
  }, [insightRow, data, caps])

  const openInsight = useCallback((row: Entry) => {
    setInsightRow(row)
    setPeerInsight(null)
    setCoachInsight(null)
    setAnalysisExpanded(false)
    setListsExpanded(false)
    setInsightOpen(true)
  }, [])

  useEffect(() => {
    if (!insightOpen || !insightRow) return
    let cancelled = false
    ;(async () => {
      setInsightLoading(true)
      if (isOwner) {
        const res = await api.post<CoachInsight>('/api/gamification/leaderboard/insights/rep-coach', { target_user_id: insightRow.user_id })
        if (!cancelled) { if (res.data) setCoachInsight(res.data); setInsightLoading(false) }
      } else {
        const res = await api.post<PeerInsight>('/api/gamification/leaderboard/insights/peer', { target_user_id: insightRow.user_id })
        if (!cancelled) { if (res.data) setPeerInsight(res.data); setInsightLoading(false) }
      }
    })()
    return () => { cancelled = true }
  }, [insightOpen, insightRow, isOwner])

  const colCount = isOwner ? 8 : 7

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-6 px-7 pb-10 pt-2 [font-family:var(--font-inter),system-ui,sans-serif]">

      {/* ── Stats strip ── */}
      {isOwner && (loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-[88px] rounded-[12px] sn-skeleton" />)}
        </div>
      ) : teamPulse ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label="Reps on board" value={String(teamPulse.count)} sub="In your org" accent="var(--blue)" icon={Users} />
          <StatTile
            label="Team avg score"
            value={teamPulse.avgTeam != null ? `${teamPulse.avgTeam}%` : '—'}
            sub={RANGE_LABELS[uiRange]}
            accent={teamPulse.avgTeam != null ? (teamPulse.avgTeam >= 75 ? 'var(--g)' : teamPulse.avgTeam >= 55 ? 'var(--blue)' : 'var(--r)') : 'var(--t3)'}
            icon={Gauge}
          />
          <StatTile label="Team XP" value={teamPulse.totalXp.toLocaleString()} sub={RANGE_LABELS[uiRange]} accent="var(--t1)" icon={Zap} />
          <StatTile label="Top rep" value={teamPulse.topName} sub="By XP rank" accent="var(--a)" icon={Trophy} />
        </div>
      ) : null)}

      {!isOwner && (myEntry || summary) && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label="Your rank" value={`#${myEntry?.rank ?? summary?.rank ?? '—'}`} sub="On the board" accent="var(--blue)" icon={Trophy} />
          <StatTile label="Lifetime XP" value={(myEntry?.score ?? summary?.xp_total ?? 0).toLocaleString()} sub="Total earned" accent="var(--t1)" icon={Zap} />
          <StatTile
            label="Avg score"
            value={myEntry && myEntry.avgScore >= 0 ? `${myEntry.avgScore}%` : summary?.average_score != null ? `${summary.average_score}%` : '—'}
            sub="Session quality"
            accent={myEntry && myEntry.avgScore >= 0 ? (myEntry.avgScore >= 75 ? 'var(--g)' : myEntry.avgScore >= 55 ? 'var(--blue)' : 'var(--r)') : 'var(--t3)'}
            icon={Gauge}
          />
          <StatTile label="Streak" value={`${myEntry?.streak ?? summary?.streak_current ?? 0}d`} sub="Daily practice" accent="var(--a)" icon={Flame} />
        </div>
      )}

      {/* ── Top 3 Podium ── */}
      <div>
        <div className="mb-3">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Top performers</p>
          <h2 className="mt-0.5 text-[14px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Podium</h2>
        </div>
        {loading ? (
          <PodiumSkeleton />
        ) : podiumSteps.length === 0 ? (
          <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-8 text-center text-[12px] text-[color:var(--t2)]">
            No ranking data yet for this period.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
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
      </div>

      {/* ── Rankings table ── */}
      <section
        className="overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)]"
        aria-label="Team rankings"
      >
        {/* Table toolbar */}
        <div className="flex flex-col gap-3 border-b border-[color:var(--line)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Rankings</p>
            <h2 className="mt-0.5 text-[14px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {isOwner ? 'Team practice board' : 'Practice leaderboard'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Time range selector */}
            <div
              className="inline-flex rounded-[var(--r-md)] border border-[color:var(--line2)] bg-[color:var(--s3)] p-0.5"
              role="tablist"
              aria-label="Time range"
            >
              {(['week', 'month', 'year'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={uiRange === k}
                  onClick={() => setUiRange(k)}
                  className={cn(
                    'rounded-[calc(var(--r-md)-2px)] px-3 py-1 text-[11px] font-semibold capitalize transition-all',
                    uiRange === k
                      ? 'bg-[color:var(--bg)] text-[color:var(--t1)] shadow-sm'
                      : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {k}
                </button>
              ))}
            </div>

            {/* Compare controls (owner only) */}
            {isOwner && (
              <>
                {compareIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCompareIds([])}
                    className="h-8 rounded-[var(--r-md)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[11px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)]"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  disabled={compareIds.length < 2}
                  onClick={() => setCompareOpen(true)}
                  className={cn(
                    'flex h-8 items-center gap-1.5 rounded-[var(--r-md)] px-3 text-[11px] font-semibold transition-colors',
                    compareIds.length >= 2
                      ? 'bg-[color:var(--blue)] text-white hover:opacity-90'
                      : 'cursor-not-allowed border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t3)]',
                  )}
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  Compare {compareIds.length > 0 ? `(${compareIds.length}/2)` : ''}
                </button>
              </>
            )}

            {/* Search */}
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--t2)]" />
              <input
                type="text"
                placeholder="Search reps…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 w-full min-w-[160px] rounded-[var(--r-md)] border border-[color:var(--line2)] bg-[color:var(--s3)] pl-8 pr-3 text-[12px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] transition-colors focus:border-[color:var(--blue)]"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {loading ? (
            <TableSkeleton />
          ) : (
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[color:var(--line2)]">
                  {isOwner && <th className="w-10 px-4 py-2.5" aria-hidden />}
                  <th className="w-12 px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">#</th>
                  <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Rep</th>
                  <th className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Sessions</th>
                  <th className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Avg</th>
                  <th className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">XP</th>
                  <th className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Streak</th>
                  <th className="px-4 py-2.5 pr-5 text-right text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Δ</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row, i) => {
                  const display = row.avgScore >= 0 ? row.avgScore : 0
                  const c = scoreVars(display)
                  const isMe = row.user_id === currentUserId && !isOwner
                  const last = i === pageRows.length - 1
                  return (
                    <tr
                      key={row.user_id || i}
                      onClick={() => openInsight(row)}
                      className={cn(
                        'cursor-pointer transition-colors duration-100',
                        !last && 'border-b border-[color:var(--line2)]',
                        isMe
                          ? 'bg-[rgba(79,142,247,0.06)] hover:bg-[rgba(79,142,247,0.09)]'
                          : 'hover:bg-[color:var(--s3)]',
                      )}
                    >
                      {isOwner && (
                        <td className="w-10 px-4 py-3 align-middle" onClick={(e: MouseEvent) => e.stopPropagation()}>
                          <Checkbox
                            checked={compareIds.includes(row.user_id)}
                            onCheckedChange={() => toggleCompare(row.user_id)}
                            aria-label={`Select ${row.name}`}
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 align-middle text-[13px] font-bold tabular-nums" style={{ color: rankColor(row.rank) }}>
                        {row.rank}
                      </td>
                      <td className="px-4 py-3 align-middle">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
                            style={{ background: c.bg, color: c.fg }}
                          >
                            {mkInitials(row.name)}
                          </span>
                          <span className="flex items-baseline gap-1.5">
                            <span className="block truncate text-[13px] font-medium text-[color:var(--t1)]">{row.name}</span>
                            {isMe && <span className="shrink-0 text-[10px] font-semibold text-[color:var(--blue)]">You</span>}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 align-middle text-right text-[12px] tabular-nums text-[color:var(--t2)]">{row.sessions}</td>
                      <td className="px-4 py-3 align-middle text-right text-[12px] font-semibold tabular-nums" style={{ color: row.avgScore >= 0 ? c.fg : 'var(--t3)' }}>
                        {row.avgScore >= 0 ? `${row.avgScore}%` : '—'}
                      </td>
                      <td className="px-4 py-3 align-middle text-right text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">{row.score.toLocaleString()}</td>
                      <td className="px-4 py-3 align-middle text-right">
                        <span className="flex items-center justify-end gap-1 text-[11px] tabular-nums text-[color:var(--t2)]">
                          <Flame className="h-3 w-3 shrink-0" style={{ color: 'var(--a)' }} />
                          {row.streak}d
                        </span>
                      </td>
                      <td className="px-4 py-3 pr-5 align-middle text-right text-[11px] font-semibold tabular-nums">
                        {row.change > 0 ? (
                          <span className="flex items-center justify-end gap-0.5" style={{ color: 'var(--g)' }}>
                            <TrendingUp className="h-3 w-3" />+{row.change}
                          </span>
                        ) : row.change < 0 ? (
                          <span className="flex items-center justify-end gap-0.5" style={{ color: 'var(--r)' }}>
                            <TrendingDown className="h-3 w-3" />−{Math.abs(row.change)}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--t3)' }}><Minus className="inline h-3 w-3" /></span>
                        )}
                      </td>
                    </tr>
                  )
                })}
                {filtered.length === 0 && !loading && (
                  <tr>
                    <td colSpan={colCount} className="py-12 text-center text-[12px] text-[color:var(--t3)]">
                      {search ? `No results for "${search}"` : isOwner ? 'No reps on the board yet.' : 'No leaderboard data yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {!loading && filtered.length > PER_PAGE && (
          <div className="border-t border-[color:var(--line2)]">
            <DataTablePagination
              currentPage={page}
              totalPages={totalPages}
              totalItems={filtered.length}
              itemsPerPage={PER_PAGE}
              onPageChange={setPage}
            />
          </div>
        )}
      </section>

      {/* ── AI Insight Dialog ── */}
      <Dialog
        open={insightOpen}
        onOpenChange={(o) => {
          setInsightOpen(o)
          if (!o) { setInsightRow(null); setPeerInsight(null); setCoachInsight(null) }
        }}
      >
        <DialogContent
          style={{ width: 'min(92vw, 820px)', maxWidth: 'none' }}
          className="max-h-[min(92vh,880px)] overflow-y-auto border border-[color:var(--line)] bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-lg"
        >
          <DialogHeader className="border-b border-[color:var(--line2)] px-6 py-4 text-left">
            <DialogTitle className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
              <Sparkles className="h-4 w-4" style={{ color: 'var(--blue)' }} />
              {insightRow?.name ?? 'Rep profile'}
            </DialogTitle>
            <DialogDescription className="text-[12px] text-[color:var(--t2)]">
              {insightLoading
                ? 'Loading…'
                : isOwner && coachInsight?.target_team_rank != null
                  ? `Team #${coachInsight.target_team_rank} · Coaching snapshot`
                  : !isOwner && peerInsight?.target_rank != null
                    ? `#${peerInsight.target_rank} on the board · Peer snapshot`
                    : 'Training signals & AI notes'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 px-6 py-5">
            {insightLoading ? (
              <div className="flex flex-col items-center justify-center gap-3 py-14 text-[color:var(--t2)]">
                <Loader2 className="h-8 w-8 animate-spin" style={{ color: 'var(--blue)' }} />
                <p className="text-[12px]">Building profile…</p>
              </div>
            ) : insightRow ? (
              <>
                <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
                  <div className="min-w-0 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Skill shape</p>
                    {insightAxes ? (
                      <>
                        <DualRadar
                          axes={insightAxes}
                          labelA={insightRow.name.split(' ')[0] ?? 'Rep'}
                          labelB={isOwner ? 'vs team' : 'vs board'}
                        />
                        <div className="mt-2 flex items-center justify-center gap-3 text-[10px] text-[color:var(--t2)]">
                          <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-[color:var(--blue)]" /> Rep</span>
                          <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm border border-dashed border-[color:var(--t2)]" /> {isOwner ? 'Team' : 'Board'}</span>
                        </div>
                      </>
                    ) : (
                      <p className="text-[11px] text-[color:var(--t2)]">Not enough data to plot.</p>
                    )}
                  </div>
                  <div className="min-w-0 space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { k: 'Rank', v: `#${insightRow.rank}` },
                        { k: 'Sessions', v: String(insightRow.sessions) },
                        { k: 'Avg', v: insightRow.avgScore >= 0 ? `${insightRow.avgScore}%` : '—' },
                        { k: 'XP', v: insightRow.score.toLocaleString() },
                      ].map((c) => (
                        <div key={c.k} className="min-w-0 overflow-hidden rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5">
                          <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">{c.k}</p>
                          <p className="mt-0.5 text-[15px] font-bold tabular-nums text-[color:var(--t1)]">{c.v}</p>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                      <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Metric mix</p>
                      <MetricBars entry={insightRow} caps={caps} />
                    </div>
                  </div>
                </div>

                {isOwner && coachInsight ? (
                  <>
                    {coachInsight.headline && <p className="text-[14px] font-semibold leading-snug text-[color:var(--t1)]">{coachInsight.headline}</p>}
                    {coachInsight.analysis && (
                      <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Analysis</p>
                        <p className={cn('text-[13px] leading-relaxed text-[color:var(--t1)]', !analysisExpanded && 'line-clamp-4')}>{coachInsight.analysis}</p>
                        {coachInsight.analysis.length > 200 && (
                          <button type="button" onClick={() => setAnalysisExpanded((x) => !x)} className="mt-2 text-[11px] font-semibold text-[color:var(--blue)]">
                            {analysisExpanded ? 'Show less' : 'Show more'}
                          </button>
                        )}
                      </div>
                    )}
                    <InsightList title="Doing well" items={coachInsight.doing_well} accent="var(--g)" expanded={listsExpanded} />
                    <InsightList title="Focus areas" items={coachInsight.objections_focus} accent="var(--a)" expanded={listsExpanded} />
                    <InsightList title="Coaching moves" items={coachInsight.coaching_actions} accent="var(--blue)" expanded={listsExpanded} />
                    {(coachInsight.doing_well.length > 2 || coachInsight.objections_focus.length > 2 || coachInsight.coaching_actions.length > 2) && (
                      <button type="button" onClick={() => setListsExpanded((x) => !x)} className="w-full rounded-[var(--r-md)] border border-[color:var(--line2)] bg-[color:var(--s2)] py-2 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)]">
                        {listsExpanded ? 'Show less' : 'Show all'}
                      </button>
                    )}
                  </>
                ) : !isOwner && peerInsight ? (
                  <>
                    {peerInsight.headline && <p className="text-[14px] font-semibold leading-snug text-[color:var(--t1)]">{peerInsight.headline}</p>}
                    <InsightList title="Their edge" items={peerInsight.their_edge} expanded={listsExpanded} />
                    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">Momentum</p>
                      <p className={cn('text-[13px] leading-relaxed text-[color:var(--t1)]', !analysisExpanded && 'line-clamp-3')}>{peerInsight.session_story}</p>
                      {peerInsight.session_story.length > 140 && (
                        <button type="button" onClick={() => setAnalysisExpanded((x) => !x)} className="mt-2 text-[11px] font-semibold text-[color:var(--blue)]">
                          {analysisExpanded ? 'Less' : 'More'}
                        </button>
                      )}
                    </div>
                    <InsightList title="Your playbook" items={peerInsight.your_playbook} expanded={listsExpanded} />
                    <InsightList title="Bridge the gap" items={peerInsight.bridge_the_gap} expanded={listsExpanded} />
                    {(peerInsight.their_edge.length > 2 || peerInsight.your_playbook.length > 2 || peerInsight.bridge_the_gap.length > 2) && (
                      <button type="button" onClick={() => setListsExpanded((x) => !x)} className="w-full rounded-[var(--r-md)] border border-[color:var(--line2)] bg-[color:var(--s2)] py-2 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)]">
                        {listsExpanded ? 'Show less' : 'Show all'}
                      </button>
                    )}
                  </>
                ) : (
                  <p className="py-6 text-center text-[12px] text-[color:var(--t2)]">Couldn't load AI notes.</p>
                )}
              </>
            ) : (
              <p className="py-8 text-center text-[12px] text-[color:var(--t2)]">Couldn't open row.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Compare Dialog ── */}
      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent
          style={{ width: 'min(92vw, 680px)', maxWidth: 'none' }}
          className="max-h-[min(90vh,780px)] overflow-y-auto border border-[color:var(--line)] bg-[color:var(--s1)] p-0 shadow-lg"
        >
          <DialogHeader className="border-b border-[color:var(--line2)] px-6 py-4 text-left">
            <DialogTitle className="text-[15px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">Compare reps</DialogTitle>
            <DialogDescription className="text-[12px] text-[color:var(--t3)]">
              Side-by-side skill shape — solid = first selected, dashed = second.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5 px-6 py-5">
            {!comparePair || !compareAxes ? (
              <p className="text-[12px] text-[color:var(--t3)]">Select two reps from the table to compare.</p>
            ) : (
              <>
                <p className="text-[13px] font-medium text-[color:var(--t1)]">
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
                  <p className="mt-2 text-center text-[10px] text-[color:var(--t3)]">Shapes normalized to board caps.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[{ label: comparePair.a.name, entry: comparePair.a }, { label: comparePair.b.name, entry: comparePair.b }].map(({ label, entry }) => (
                    <div key={entry.user_id} className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                      <p className="mb-3 text-[12px] font-semibold text-[color:var(--t1)]">{label}</p>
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
