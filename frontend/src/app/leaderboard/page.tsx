'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  TrendingUp, TrendingDown, Minus, Flame,
  Search, Trophy, Lightbulb,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { getCompareWithPeer } from '@/features/analytics/api'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { BackButton } from '@/components/navigation/BackButton'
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
  const { initialized, initialize, summary } = useGamificationStore()

  const [leaderboardData, setLeaderboardData] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [uiRange, setUiRange] = useState<'week' | 'month' | 'year'>('week')
  const [leaderboardPage, setLeaderboardPage] = useState(1)
  const LEADERBOARD_PER_PAGE = 12

  const [peerOpen, setPeerOpen] = useState(false)
  const [peerName, setPeerName] = useState('')
  const [peerLoading, setPeerLoading] = useState(false)
  const [peerAdvice, setPeerAdvice] = useState<string | null>(null)
  const [peerExercises, setPeerExercises] = useState<string[]>([])
  const [peerError, setPeerError] = useState<string | null>(null)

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

  const openPeerInsight = async (peerId: string, name: string) => {
    setPeerName(name)
    setPeerOpen(true)
    setPeerLoading(true)
    setPeerAdvice(null)
    setPeerExercises([])
    setPeerError(null)
    const res = await getCompareWithPeer(peerId)
    setPeerLoading(false)
    if (res.error) {
      setPeerError(typeof res.error === 'string' ? res.error : 'Could not load comparison')
      return
    }
    if (res.data) {
      setPeerAdvice(res.data.ai_advice || null)
      setPeerExercises(Array.isArray(res.data.specific_exercises) ? res.data.specific_exercises : [])
    }
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="h-full w-full overflow-y-auto bg-background font-sans">
          <div className="pb-20 pt-2">
          <BackButton overrideTo="/dashboard" label="Back" />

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
            <div className="mb-8 grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
              {top3.map((p) => (
                <PodiumCard key={p.rank} p={p} isMe={p.user_id === currentUserId} />
              ))}
            </div>
          )}

          {/* ── Full Leaderboard Table ── */}
          <Dialog open={peerOpen} onOpenChange={setPeerOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-primary" aria-hidden />
                  How do they do it?
                </DialogTitle>
                <DialogDescription>
                  Practice habits vs <span className="font-medium text-foreground">{peerName || 'this rep'}</span> (last 30 days).
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                {peerLoading ? (
                  <p className="text-muted-foreground">Comparing your training patterns…</p>
                ) : peerError ? (
                  <p className="text-destructive">{peerError}</p>
                ) : (
                  <>
                    {peerAdvice ? (
                      <p className="text-foreground leading-relaxed whitespace-pre-wrap">{peerAdvice}</p>
                    ) : (
                      <p className="text-muted-foreground">No advice returned.</p>
                    )}
                    {peerExercises.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">Try next</p>
                        <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                          {peerExercises.map((ex, i) => (
                            <li key={i}>{ex}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>
            </DialogContent>
          </Dialog>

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
                  <table className="w-full min-w-[820px] border-collapse text-left">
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
                          Learn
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
                              {isMe ? (
                                <span className="text-xs text-muted-foreground">—</span>
                              ) : (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 gap-1 text-xs font-medium text-primary"
                                  onClick={() => void openPeerInsight(row.user_id, row.name)}
                                >
                                  <Lightbulb className="h-3.5 w-3.5" />
                                  How?
                                </Button>
                              )}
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
