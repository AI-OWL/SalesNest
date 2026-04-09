'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  TrendingUp, TrendingDown, Minus, Flame, Award,
  Search, Trophy, Headphones, Lock,
} from 'lucide-react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
import { SkeletonLeaderboard } from '@/components/ui/skeletons'
import { DataTablePagination } from '@/components/ui/data-table-pagination'

// ── Types ─────────────────────────────────────────────────────────────────────

interface LeaderboardEntry {
  user_id: string
  rank: number
  name: string
  avatar: string
  score: number       // XP total
  avgScore: number    // average score 0-100 or -1 if not available
  streak: number
  sessions: number
  change: number
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase()
}

const toAvgScorePct = (xp: number) => Math.max(0, Math.min(100, Math.round(xp / 100)))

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

function BadgeIcons() {
  const wrap = 'flex h-6 w-6 items-center justify-center rounded-full bg-muted/80 text-muted-foreground'
  return (
    <div className="flex items-center gap-1 opacity-90">
      <div className={wrap} aria-hidden>
        <Award className="h-3.5 w-3.5" />
      </div>
      <div className={wrap} aria-hidden>
        <Trophy className="h-3.5 w-3.5" />
      </div>
      <div className={wrap} aria-hidden>
        <Headphones className="h-3.5 w-3.5" />
      </div>
    </div>
  )
}

// ── Podium card (dark, themed) ────────────────────────────────────────────────

function PodiumCard({ p, isMe }: { p: LeaderboardEntry; isMe: boolean }) {
  return (
    <div
      className={`
        relative flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-sm
        transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md
        ${isMe ? 'ring-1 ring-primary/25' : ''}
      `}
    >
      <div className="mb-5 flex items-center gap-2">
        <RankBadge rank={p.rank} />
        {isMe && (
          <span className="ml-auto rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
            You
          </span>
        )}
      </div>

      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
            {initials(p.name)}
          </div>
          <span className="truncate text-base font-bold text-foreground">{p.name}</span>
        </div>
        <BadgeIcons />
      </div>

      <div className="space-y-2.5 border-t border-border/60 pt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-muted-foreground">Average score</span>
          <span className="font-bold tabular-nums text-foreground">{toAvgScorePct(p.score)}%</span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-muted-foreground">XP earned</span>
          <span className="font-bold tabular-nums text-foreground">{p.score.toLocaleString()}</span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-muted-foreground">Change</span>
          <ChangeIndicator change={p.change} />
        </div>
      </div>
    </div>
  )
}

// ── Podium skeleton ───────────────────────────────────────────────────────────

function PodiumSkeleton() {
  return (
    <div className="mb-8 grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
      {[1, 2, 3].map((i) => (
        <div key={i} className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-muted animate-pulse" />
            <div className="w-20 h-4 rounded bg-muted animate-pulse" />
          </div>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-muted animate-pulse" />
            <div className="w-28 h-5 rounded bg-muted animate-pulse" />
          </div>
          <div className="space-y-2">
            {[1, 2, 3].map((j) => (
              <div key={j} className="flex justify-between">
                <div className="w-20 h-3 rounded bg-muted animate-pulse" />
                <div className="w-12 h-3 rounded bg-muted animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function LeaderboardPage() {
  const [timeFilter] = useState<'all' | 'week' | 'month'>('all')
  const { user, getToken } = useAuthStore()
  const { initialized, initialize, summary, achievements } = useGamificationStore()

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
        const res = await fetch(`${apiUrl}/api/gamification/leaderboard`, {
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
  }, [user, getToken, timeFilter])

  const currentUserId = user?.id ?? ''
  const myEntry = useMemo(
    () => leaderboardData.find((e) => e.user_id === currentUserId),
    [leaderboardData, currentUserId]
  )
  const top3 = useMemo(
    () => [...leaderboardData].sort((a, b) => a.rank - b.rank).slice(0, 3),
    [leaderboardData]
  )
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

  const earnedBadges = useMemo(() => achievements.filter((a) => a.unlocked), [achievements])
  const toEarnBadges = useMemo(() => achievements.filter((a) => !a.unlocked), [achievements])

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="h-full w-full overflow-y-auto bg-background font-sans">
          <div className="mx-auto w-full max-w-6xl px-6 lg:px-8 py-8 pb-20">

          {/* ── Header ── */}
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
            <TrainingFlowBackButton href="/home" ariaLabel="Back to dashboard" className="mt-0.5" />
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-foreground tracking-tight">Leaderboard</h1>
              <p className="mt-1 text-sm text-muted-foreground">Track performance and celebrate achievements</p>
            </div>
          </div>

          {/* ── Your Stats Bar ── */}
          {currentUserId && (summary || myEntry) && (
            <div className="mb-6 rounded-xl border bg-card p-4 flex flex-wrap items-center justify-between gap-4"
              style={{ borderColor: 'var(--sn-border)', borderLeftWidth: 4, borderLeftColor: 'var(--sn-red)' }}>
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold text-white"
                  style={{ background: 'var(--sn-red)' }}>
                  {initials((myEntry?.name ?? user?.user_metadata?.full_name) || 'You')}
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--sn-text-3)' }}>Your Rank</p>
                  <p className="text-xl font-bold" style={{ color: 'var(--sn-red)' }}>#{myEntry?.rank ?? summary?.rank ?? '—'}</p>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--sn-text-3)' }}>Your XP</p>
                <p className="text-xl font-bold text-foreground">
                  {(myEntry?.score ?? summary?.xp_total ?? 0).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4" style={{ fill: 'var(--sn-red)', color: 'var(--sn-red)' }} />
                <span className="text-sm font-semibold text-foreground">
                  {myEntry?.streak ?? summary?.streak_current ?? 0} day streak
                </span>
              </div>
            </div>
          )}

          {/* ── Top 3 Podium ── */}
          {loading ? (
            <PodiumSkeleton />
          ) : (
            <div className="mb-8 grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
              {top3.map((p) => (
                <PodiumCard key={p.rank} p={p} isMe={p.user_id === currentUserId} />
              ))}
            </div>
          )}

          {/* ── Badges Section ── */}
          {initialized && achievements.length > 0 && (
            <div className="mb-6 grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6">
              {/* Earned — yellow / amber celebration */}
              <div
                className="overflow-hidden rounded-2xl border border-amber-400/45 bg-gradient-to-b from-amber-50/90 to-amber-100/80 shadow-[0_1px_0_rgba(251,191,36,0.35)] ring-1 ring-amber-400/25 dark:from-amber-950/50 dark:to-amber-950/30 dark:border-amber-500/35 dark:ring-amber-500/20"
              >
                <div className="relative border-b border-amber-400/25 bg-amber-500/[0.06] dark:border-amber-500/20 dark:bg-amber-400/[0.05]">
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent"
                    aria-hidden
                  />
                  <div className="relative flex items-start justify-between gap-4 px-5 pb-4 pt-5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold tracking-tight text-amber-950 dark:text-amber-100">
                          Badges earned
                        </h3>
                        <span
                          className="inline-flex min-w-[1.5rem] items-center justify-center rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold tabular-nums text-amber-950 shadow-sm ring-1 ring-amber-600/25 dark:bg-amber-400 dark:text-amber-950"
                          title="Unlocked count"
                        >
                          {earnedBadges.length}
                        </span>
                      </div>
                      <p className="text-sm text-amber-900/75 dark:text-amber-200/80">
                        Milestones you&apos;ve unlocked through practice
                      </p>
                    </div>
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/25 text-amber-800 ring-1 ring-amber-500/30 dark:bg-amber-400/15 dark:text-amber-300 dark:ring-amber-400/25"
                      aria-hidden
                    >
                      <Award className="h-5 w-5" strokeWidth={2} />
                    </div>
                  </div>
                </div>
                <div className="bg-amber-500/[0.04] px-5 py-5 dark:bg-amber-950/20">
                  <div className="flex flex-wrap gap-2.5">
                    {earnedBadges.length === 0 ? (
                      <p className="text-sm text-amber-900/70 dark:text-amber-200/70">
                        Complete a few training sessions to earn your first badges.
                      </p>
                    ) : (
                      earnedBadges.slice(0, 8).map((a) => (
                        <div
                          key={a.code}
                          title={a.title}
                          className="inline-flex max-w-full items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/20 px-3 py-1.5 text-sm font-medium text-amber-950 shadow-sm dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-50"
                        >
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.9)] dark:bg-amber-400"
                            aria-hidden
                          />
                          <span className="truncate">{a.title}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* To earn — inactive / locked (muted, low emphasis) */}
              <div className="overflow-hidden rounded-2xl border border-border/80 bg-muted/30 shadow-sm ring-1 ring-border/50 dark:bg-muted/25">
                <div className="flex items-center gap-3 border-b border-border/60 bg-muted/50 px-5 py-4 dark:bg-muted/30">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-muted-foreground/20 bg-muted text-muted-foreground/70"
                    aria-hidden
                  >
                    <Lock className="h-5 w-5 opacity-70" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                      Badges to earn
                    </h3>
                    <p className="text-xs text-muted-foreground/80">
                      <span className="font-semibold tabular-nums text-muted-foreground">{toEarnBadges.length}</span>
                      {' '}
                      <span className="text-muted-foreground/60">still locked</span>
                    </p>
                  </div>
                </div>
                <div className="bg-muted/20 p-5 dark:bg-muted/15">
                  <div className="grid grid-cols-2 gap-2.5">
                    {toEarnBadges.slice(0, 8).map((a) => (
                      <div
                        key={a.code}
                        title={a.title}
                        className="flex items-center gap-2 rounded-lg border border-dashed border-muted-foreground/20 bg-background/40 px-2.5 py-2 text-xs text-muted-foreground/65 dark:bg-muted/20 dark:text-muted-foreground/55"
                      >
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground/25"
                          aria-hidden
                        />
                        <span className="truncate">{a.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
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
                          Rank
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
                          Badges
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedLeaderboardRows.map((row, idx) => {
                        const isMe = row.user_id === currentUserId
                        return (
                          <tr
                            key={row.user_id || `${row.rank}-${idx}`}
                            className={`
                              border-b border-border/40 transition-colors
                              ${isMe ? 'bg-primary/[0.06] hover:bg-primary/[0.09]' : 'even:bg-muted/20 hover:bg-muted/60'}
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
                                  className={`truncate text-sm font-semibold ${isMe ? 'text-primary' : 'text-foreground'}`}
                                >
                                  {row.name}
                                  {isMe && (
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
                            <td className="px-5 py-3.5 align-middle">
                              <BadgeIcons />
                            </td>
                          </tr>
                        )
                      })}
                      {filteredRows.length === 0 && !loading && (
                        <tr>
                          <td colSpan={8} className="py-14 text-center text-sm text-muted-foreground">
                            {searchQuery ? `No results for "${searchQuery}"` : 'No leaderboard data yet.'}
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
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
