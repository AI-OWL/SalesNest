'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  TrendingUp, TrendingDown, Minus, Flame, Crown, Medal, Award,
  Search, Trophy, Headphones,
} from 'lucide-react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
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

// ── Rank medal colours (accent-top border + glow) ─────────────────────────────

const RANK_STYLES: Record<number, { border: string; glow: string; label: string }> = {
  1: {
    border: 'border-t-[3px] border-t-[#F59E0B]',
    glow:   'shadow-[0_0_18px_rgba(245,158,11,0.18)]',
    label:  'text-[#F59E0B]',
  },
  2: {
    border: 'border-t-[3px] border-t-[#94A3B8]',
    glow:   'shadow-[0_0_12px_rgba(148,163,184,0.12)]',
    label:  'text-[#94A3B8]',
  },
  3: {
    border: 'border-t-[3px] border-t-[#CD7F32]',
    glow:   'shadow-[0_0_12px_rgba(205,127,50,0.14)]',
    label:  'text-[#CD7F32]',
  },
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase()
}

const toAvgScorePct = (xp: number) => Math.max(0, Math.min(100, Math.round(xp / 100)))

// ── Sub-components ────────────────────────────────────────────────────────────

function RankIcon({ rank }: { rank: number }) {
  if (rank === 1) return <Crown className="h-4 w-4 text-[#F59E0B] fill-[#F59E0B]" />
  if (rank === 2) return <Medal className="h-4 w-4 text-[#94A3B8] fill-[#94A3B8]" />
  if (rank === 3) return <Medal className="h-4 w-4 text-[#CD7F32] fill-[#CD7F32]" />
  return <span className="text-sm font-bold text-muted-foreground">#{rank}</span>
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
  return (
    <div className="flex items-center gap-1">
      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B]/15 text-[#F59E0B]">
        <Award className="h-3.5 w-3.5" />
      </div>
      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B]/15 text-[#F59E0B]">
        <Trophy className="h-3.5 w-3.5" />
      </div>
      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F59E0B]/15 text-[#F59E0B]">
        <Headphones className="h-3.5 w-3.5" />
      </div>
    </div>
  )
}

// ── Podium card (dark, themed) ────────────────────────────────────────────────

function PodiumCard({ p, isMe }: { p: LeaderboardEntry; isMe: boolean }) {
  const rs = RANK_STYLES[p.rank] ?? { border: 'border-t-[3px] border-t-border', glow: '', label: 'text-muted-foreground' }

  return (
    <div
      className={`
        relative flex flex-col justify-between rounded-xl
        bg-card border border-border/70
        ${rs.border} ${rs.glow}
        p-5 transition-all duration-200
        hover:-translate-y-0.5 hover:border-border
        ${isMe ? 'ring-1 ring-primary/30' : ''}
      `}
    >
      {/* Rank header */}
      <div className="mb-4 flex items-center gap-2">
        <RankIcon rank={p.rank} />
        <span className={`text-sm font-bold ${rs.label}`}>Rank #{p.rank}</span>
        {isMe && (
          <span className="ml-auto text-[10px] font-black px-1.5 py-0.5 rounded-full bg-primary/15 text-primary uppercase tracking-wide">You</span>
        )}
      </div>

      {/* Avatar + name */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground shadow">
            {initials(p.name)}
          </div>
          <span className="text-base font-bold text-foreground">{p.name}</span>
        </div>
        <BadgeIcons />
      </div>

      {/* Stats */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-muted-foreground">Average Score</span>
          <span className="font-bold text-foreground">{toAvgScorePct(p.score)}%</span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-muted-foreground">XP Earned</span>
          <span className="font-bold text-foreground">{p.score.toLocaleString()}</span>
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
    <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="rounded-xl bg-card border border-border/70 border-t-[3px] border-t-border p-5 space-y-4">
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
        <div className="h-full w-full overflow-y-auto bg-background p-8 pb-20 font-sans">

          {/* ── Header ── */}
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-foreground tracking-tight">Leaderboard</h1>
            <p className="mt-1 text-sm text-muted-foreground">Track performance and celebrate achievements</p>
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
            <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {top3.map((p) => (
                <PodiumCard key={p.rank} p={p} isMe={p.user_id === currentUserId} />
              ))}
            </div>
          )}

          {/* ── Badges Section ── */}
          {initialized && achievements.length > 0 && (
            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Earned badges */}
              <div className="rounded-xl border border-border bg-card p-4">
                <h3 className="text-sm font-bold uppercase tracking-wide text-primary mb-3 flex items-center gap-2">
                  <Award className="h-4 w-4" />
                  Badges Earned ({earnedBadges.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {earnedBadges.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Complete training to earn badges.</p>
                  ) : (
                    earnedBadges.slice(0, 8).map((a) => (
                      <div
                        key={a.code}
                        title={a.title}
                        className="flex h-9 items-center gap-2 rounded-lg border border-primary/20 bg-primary/10 px-3 text-sm font-semibold text-primary transition-all hover:scale-105 hover:border-primary/40 cursor-default"
                      >
                        <Trophy className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate max-w-[120px]">{a.title}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Badges to earn */}
              <div className="rounded-xl border border-border bg-card p-4">
                <h3 className="text-sm font-bold uppercase tracking-wide text-muted-foreground mb-3 flex items-center gap-2">
                  <Award className="h-4 w-4 text-muted-foreground/60" />
                  Badges to Earn ({toEarnBadges.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {toEarnBadges.slice(0, 8).map((a) => (
                    <div
                      key={a.code}
                      title={a.title}
                      className="flex h-9 items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 text-sm text-muted-foreground opacity-70 transition-all hover:opacity-100 hover:border-border cursor-default"
                    >
                      <span className="truncate max-w-[140px]">{a.title}</span>
                    </div>
                  ))}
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
                        const isTop3 = row.rank <= 3
                        return (
                          <tr
                            key={row.user_id || `${row.rank}-${idx}`}
                            className={`
                              border-b border-border/40 transition-colors
                              ${isMe ? 'bg-primary/[0.06] hover:bg-primary/[0.09]' : 'even:bg-muted/20 hover:bg-muted/60'}
                            `}
                          >
                            <td className="px-5 py-3.5 align-middle">
                              <div className="flex items-center gap-2">
                                <RankIcon rank={row.rank} />
                                {isTop3 && (
                                  <span
                                    className={`text-sm font-bold ${
                                      row.rank === 1
                                        ? 'text-warning'
                                        : row.rank === 2
                                          ? 'text-muted-foreground'
                                          : 'text-amber-700 dark:text-amber-600'
                                    }`}
                                  >
                                    #{row.rank}
                                  </span>
                                )}
                              </div>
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
      </AppShell>
    </ProtectedRoute>
  )
}
