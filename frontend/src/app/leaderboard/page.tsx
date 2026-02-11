'use client'

import React, { useEffect, useMemo, useState } from 'react'
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Flame,
  Crown,
  Medal,
  Award,
  Search,
  ArrowLeft,
  Trophy,
  Headphones,
} from 'lucide-react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
import { Skeleton } from '@/components/ui/skeleton'

// --- Types ---
interface LeaderboardEntry {
  user_id: string
  rank: number
  name: string
  avatar: string
  score: number
  streak: number
  sessions: number
  change: number
}

export default function LeaderboardPage() {
  // --------------------------------------------------------------------------
  // LOGIC & STATE (Unchanged)
  // --------------------------------------------------------------------------
  const [timeFilter, setTimeFilter] = useState<'all' | 'week' | 'month'>('all')
  const { user, getToken } = useAuthStore()
  const { initialized, initialize, summary, achievements } = useGamificationStore()

  const [leaderboardData, setLeaderboardData] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // UI-only state
  const [searchQuery, setSearchQuery] = useState('')
  const [uiRange, setUiRange] = useState<'week' | 'month' | 'year'>('week')

  useEffect(() => {
    if (user && !initialized) {
      initialize().catch((err) => console.error('Failed to initialize gamification:', err))
    }
  }, [user, initialized, initialize])

  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        setLoading(true)
        setError(null)
        const token = await getToken()
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

        const response = await fetch(`${apiUrl}/api/gamification/leaderboard`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        })

        if (!response.ok) throw new Error('Failed to fetch leaderboard')

        const data = await response.json()

        const transformed = data.map((entry: any, index: number) => ({
          user_id: entry.user_id || '',
          rank: entry.rank || index + 1,
          name: entry.name || entry.user_name || 'Unknown User',
          avatar: '👤',
          score: entry.xp_total || entry.total_points || 0,
          streak: entry.streak_current || entry.streak || 0,
          sessions: entry.total_sessions || entry.sessions || 0,
          change: entry.previous_rank != null ? (entry.previous_rank - (entry.rank || index + 1)) : 0,
        }))

        setLeaderboardData(transformed)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load leaderboard')
        setLeaderboardData([])
      } finally {
        setLoading(false)
      }
    }

    if (user) fetchLeaderboard()
  }, [user, getToken, timeFilter])

  const currentUserId = user?.id ?? ''
  const myEntry = useMemo(
    () => leaderboardData.find((e) => e.user_id === currentUserId),
    [leaderboardData, currentUserId]
  )

  // --------------------------------------------------------------------------
  // HELPER FUNCTIONS
  // --------------------------------------------------------------------------

  const initials = (name: string) => {
    const parts = name.trim().split(/\s+/).slice(0, 2)
    const a = parts[0]?.[0] ?? 'U'
    const b = parts[1]?.[0] ?? ''
    return (a + b).toUpperCase()
  }

  const toAvgScorePct = (xp: number) => {
    return Math.max(0, Math.min(100, Math.round(xp / 100)))
  }

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return leaderboardData
    return leaderboardData.filter((r) => r.name.toLowerCase().includes(q))
  }, [leaderboardData, searchQuery])

  const top3 = useMemo(() => {
    return [...leaderboardData].sort((a, b) => a.rank - b.rank).slice(0, 3)
  }, [leaderboardData])

  const earnedBadges = useMemo(() => achievements.filter((a) => a.unlocked), [achievements])
  const toEarnBadges = useMemo(() => achievements.filter((a) => !a.unlocked), [achievements])

  // --- Visual Components ---

  const RankIcon = ({ rank }: { rank: number }) => {
    if (rank === 1) return <Crown className="h-5 w-5 text-yellow-500 fill-yellow-500" />
    if (rank === 2) return <Medal className="h-5 w-5 text-gray-400 fill-gray-100" />
    if (rank === 3) return <Medal className="h-5 w-5 text-amber-700 fill-amber-100" />
    return <span className="text-sm font-bold text-gray-800">#{rank}</span>
  }

  const ChangeIndicator = ({ change }: { change: number }) => {
    if (change > 0) {
      return (
        <div className="flex items-center text-xs font-bold text-green-600">
          <TrendingUp className="h-3 w-3 mr-1" />
          <span>+{change}</span>
        </div>
      )
    }
    if (change < 0) {
      return (
        <div className="flex items-center text-xs font-bold text-red-500">
          <TrendingDown className="h-3 w-3 mr-1" />
          <span>{change}</span>
        </div>
      )
    }
    return (
      <div className="flex items-center text-xs font-bold text-gray-400">
        <Minus className="h-3 w-3 mr-1" />
        <span>0</span>
      </div>
    )
  }

  const BadgeIcons = () => (
    <div className="flex items-center gap-1">
      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-100 text-orange-500">
        <Award className="h-3.5 w-3.5" />
      </div>
      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-100 text-orange-500">
        <Trophy className="h-3.5 w-3.5" />
      </div>
      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-100 text-orange-500">
        <Headphones className="h-3.5 w-3.5" />
      </div>
    </div>
  )

  // --------------------------------------------------------------------------
  // RENDER
  // --------------------------------------------------------------------------
  return (
    <ProtectedRoute>
      <AppShell>
        {/* FIX: Added `h-full`, `overflow-y-auto` and `pb-20` 
           to ensure the container scrolls within the AppShell 
        */}
        <div className="h-full w-full overflow-y-auto bg-primary/10 p-8 pb-20 font-sans">
          
          {/* Header Section */}
          <div className="mb-8 flex items-start gap-4">
            <button className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white shadow-lg transition hover:bg-primary-hover">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-2xl font-bold uppercase tracking-wide text-primary">
                Leaderboard
              </h1>
              <p className="mt-1 text-sm text-gray-600">
                Track performance and celebrate achievements
              </p>
            </div>
          </div>

          {/* My Rank & XP highlight card */}
          {currentUserId && (summary || myEntry) && (
            <div className="mb-6 rounded-xl border-2 border-primary/30 bg-primary/5 p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-lg font-bold text-white">
                  {initials((myEntry?.name ?? user?.user_metadata?.full_name) || 'You')}
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Your rank</p>
                  <p className="text-xl font-bold text-primary">#{myEntry?.rank ?? summary?.rank ?? '—'}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Your XP</p>
                <p className="text-xl font-bold text-gray-900">{(myEntry?.score ?? summary?.xp_total ?? 0).toLocaleString()}</p>
              </div>
              <div className="flex items-center gap-2">
                <Flame className="h-5 w-5 fill-rose-500 text-rose-500" />
                <span className="text-sm font-semibold text-gray-700">{myEntry?.streak ?? summary?.streak_current ?? 0} day streak</span>
              </div>
            </div>
          )}

          {/* Top 3 Cards Grid */}
          <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {top3.map((p) => (
              <div
                key={p.rank}
                className="relative flex flex-col justify-between rounded-xl border border-primary/20 bg-white p-5 shadow-sm transition hover:shadow-md"
              >
                <div className="mb-4 flex items-center gap-2">
                  <div className="text-primary">
                    <Trophy className="h-5 w-5" /> 
                  </div>
                  <span className="text-sm font-bold text-gray-900">Rank #{p.rank}</span>
                </div>

                <div className="mb-6 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-sm font-bold text-white shadow-sm">
                      {initials(p.name)}
                    </div>
                    <div>
                      <div className="text-base font-bold text-gray-900">{p.name}</div>
                    </div>
                  </div>
                  <BadgeIcons />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-gray-500">Average Score</span>
                    <span className="font-bold text-gray-900">{toAvgScorePct(p.score)}%</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-gray-500">XP Earned</span>
                    <span className="font-bold text-gray-900">{p.score.toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-gray-500">Change</span>
                    <ChangeIndicator change={p.change} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Badges: Earned vs To Earn (Duolingo-style) */}
          {initialized && achievements.length > 0 && (
            <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-primary/20 bg-white p-4 shadow-sm">
                <h3 className="text-sm font-bold uppercase tracking-wide text-primary mb-3 flex items-center gap-2">
                  <Award className="h-4 w-4" />
                  Badges earned ({earnedBadges.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {earnedBadges.length === 0 ? (
                    <p className="text-sm text-gray-500">Complete training to earn badges.</p>
                  ) : (
                    earnedBadges.slice(0, 8).map((a) => (
                      <div
                        key={a.code}
                        className="flex h-10 items-center gap-2 rounded-lg bg-primary/10 px-3 text-sm font-medium text-primary"
                        title={a.title}
                      >
                        <Trophy className="h-4 w-4" />
                        <span className="truncate max-w-[120px]">{a.title}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-4 shadow-sm">
                <h3 className="text-sm font-bold uppercase tracking-wide text-gray-500 mb-3 flex items-center gap-2">
                  <Award className="h-4 w-4 text-gray-400" />
                  Badges to earn ({toEarnBadges.length})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {toEarnBadges.slice(0, 8).map((a) => (
                    <div
                      key={a.code}
                      className="flex h-10 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-500 opacity-80"
                      title={a.title}
                    >
                      <span className="truncate max-w-[140px]">{a.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Main List Section */}
          <div className="rounded-2xl border border-primary/20 bg-white shadow-sm">
            {/* Toolbar */}
            <div className="flex flex-col items-center justify-between gap-4 border-b border-gray-100 p-5 md:flex-row">
              <div className="flex items-center rounded-full bg-primary/10 p-1">
                {(['week', 'month', 'year'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setUiRange(k)}
                    className={`
                      rounded-full px-6 py-1.5 text-sm font-semibold transition-all
                      ${
                        uiRange === k
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-gray-500 hover:text-primary'
                      }
                    `}
                  >
                    {k.charAt(0).toUpperCase() + k.slice(1)}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-64">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-10 w-full rounded-full border border-gray-100 bg-gray-50 pl-10 pr-4 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              {loading ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                    <div key={i} className="flex items-center gap-4">
                      <Skeleton className="h-10 w-12" />
                      <Skeleton className="h-10 w-32" />
                      <Skeleton className="h-10 w-16" />
                      <Skeleton className="h-10 w-20" />
                      <Skeleton className="h-10 w-16" />
                      <Skeleton className="h-10 w-12" />
                    </div>
                  ))}
                </div>
              ) : (
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-gray-100 bg-white">
                      <th className="px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-gray-500">Rank</th>
                      <th className="px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-gray-500">Name</th>
                      <th className="px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-gray-500">Avg. Score</th>
                      <th className="px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-gray-500">XP Earned</th>
                      <th className="px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-gray-500">Streak</th>
                      <th className="px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-gray-500">Change</th>
                      <th className="px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-gray-500">Badge</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredRows.map((row) => {
                      const isMe = row.user_id === currentUserId
                      return (
                        <tr
                          key={row.user_id || row.rank}
                          className={`group transition-colors ${
                            isMe ? 'bg-primary/10 ring-1 ring-primary/20' : 'hover:bg-gray-50'
                          }`}
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              {row.rank === 1 && <Crown className="h-5 w-5 text-yellow-500" />}
                              {row.rank === 2 && <Medal className="h-5 w-5 text-gray-400" />}
                              {row.rank === 3 && <Medal className="h-5 w-5 text-amber-700" />}
                              <span className={`font-bold ${row.rank <= 3 ? 'text-gray-900' : 'text-gray-600'}`}>
                                #{row.rank}
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                                {initials(row.name)}
                              </div>
                              <span className="text-sm font-semibold text-gray-900">{row.name}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4"><span className="text-sm font-medium text-gray-700">{toAvgScorePct(row.score)}%</span></td>
                          <td className="px-6 py-4"><span className="text-sm font-bold text-gray-900">{row.score.toLocaleString()}</span></td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-1.5">
                              <Flame className="h-4 w-4 fill-rose-500 text-rose-500" />
                              <span className="text-sm font-medium text-gray-700">{row.streak} days</span>
                            </div>
                          </td>
                          <td className="px-6 py-4"><ChangeIndicator change={row.change} /></td>
                          <td className="px-6 py-4"><BadgeIcons /></td>
                        </tr>
                      )
                    })}
                    {filteredRows.length === 0 && (
                      <tr><td colSpan={7} className="py-8 text-center text-gray-500">No results found.</td></tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}