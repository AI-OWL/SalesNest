'use client'

import React, { useEffect, useMemo, useState } from 'react'
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Flame,
  Crown,
  Medal,
  Search,
  Trophy,
} from 'lucide-react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'

// --- Types ---
interface LeaderboardEntry {
  rank: number
  name: string
  avatar: string
  score: number
  streak: number
  sessions: number
  change: number
}

export default function LeaderboardPage() {
  const [timeFilter, setTimeFilter] = useState<'all' | 'week' | 'month'>('all')
  const { user, getToken } = useAuthStore()
  const { initialized, initialize } = useGamificationStore()

  const [leaderboardData, setLeaderboardData] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
          rank: entry.rank || index + 1,
          name: entry.name || entry.user_name || 'Unknown User',
          avatar: '👤',
          score: entry.xp_total || entry.total_points || 0,
          streak: entry.streak_current || entry.streak || 0,
          sessions: entry.total_sessions || entry.sessions || 0,
          change: entry.rank_change || 0,
        }))

        setLeaderboardData(transformed)
      } catch (err) {
        console.error('Error fetching leaderboard:', err)
        setError(err instanceof Error ? err.message : 'Failed to load leaderboard')
        setLeaderboardData([
          { rank: 1, name: 'Alex Morgan', avatar: '👤', score: 9850, streak: 14, sessions: 156, change: 2 },
          { rank: 2, name: 'Maria Garcia', avatar: '👤', score: 9720, streak: 21, sessions: 142, change: -1 },
          { rank: 3, name: 'Peter Green', avatar: '👤', score: 9580, streak: 8, sessions: 137, change: 1 },
          { rank: 4, name: 'Sophia Williams', avatar: '👤', score: 9340, streak: 12, sessions: 120, change: 0 },
          { rank: 5, name: 'Catherine Brown', avatar: '👤', score: 9210, streak: 7, sessions: 110, change: 3 },
          { rank: 6, name: 'Emma Davis', avatar: '👤', score: 9050, streak: 9, sessions: 105, change: -2 },
          { rank: 7, name: 'Michael Lee', avatar: '👤', score: 8920, streak: 7, sessions: 98, change: 1 },
        ])
      } finally {
        setLoading(false)
      }
    }

    if (user) fetchLeaderboard()
  }, [user, getToken, timeFilter])

  const currentUserName =
    user?.user_metadata?.full_name || user?.user_metadata?.name || 'You'

  // --- Helpers ---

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

  const ChangeIndicator = ({ change }: { change: number }) => {
    if (change > 0) {
      return (
        <span className="flex items-center text-xs font-bold text-success">
          <TrendingUp className="h-3 w-3 mr-0.5" />+{change}
        </span>
      )
    }
    if (change < 0) {
      return (
        <span className="flex items-center text-xs font-bold text-destructive">
          <TrendingDown className="h-3 w-3 mr-0.5" />{change}
        </span>
      )
    }
    return (
      <span className="flex items-center text-xs font-bold text-muted-foreground">
        <Minus className="h-3 w-3 mr-0.5" />0
      </span>
    )
  }

  const podiumColors = ['bg-mastery/15 border-mastery/30', 'bg-muted border-border', 'bg-muted border-border']
  const podiumIcons = [
    <Crown key="1" className="h-4 w-4 text-mastery" />,
    <Medal key="2" className="h-4 w-4 text-muted-foreground" />,
    <Medal key="3" className="h-4 w-4 text-muted-foreground" />,
  ]

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="p-8 max-w-6xl mx-auto space-y-6">

          {/* Header */}
          <div className="mb-2">
            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              Leaderboard
            </h1>
            <p className="text-muted-foreground mt-1">
              Track performance and celebrate achievements
            </p>
          </div>

          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {top3.map((p, i) => (
              <div
                key={p.rank}
                className={`bg-card rounded-2xl border shadow-card p-5 ${podiumColors[i]}`}
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-xl bg-primary text-white text-sm font-bold flex items-center justify-center">
                    {initials(p.name)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {podiumIcons[i]}
                      <span className="text-xs font-bold text-muted-foreground">#{p.rank}</span>
                    </div>
                    <h3 className="font-bold text-sm text-foreground truncate">{p.name}</h3>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase">Score</p>
                    <p className="text-sm font-bold text-foreground">{toAvgScorePct(p.score)}%</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase">XP</p>
                    <p className="text-sm font-bold text-foreground">{p.score.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase">Change</p>
                    <ChangeIndicator change={p.change} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Table Card */}
          <div className="bg-card rounded-2xl border border-border shadow-card">
            {/* Toolbar */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 p-5 border-b border-border">
              <div className="bg-muted p-1 rounded-full flex items-center">
                {(['week', 'month', 'year'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setUiRange(k)}
                    className={`px-5 py-2 rounded-full text-xs font-bold transition-all duration-150 ${
                      uiRange === k
                        ? 'bg-card text-foreground shadow-card border border-border'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {k.charAt(0).toUpperCase() + k.slice(1)}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-60">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-10 w-full rounded-full border-transparent bg-muted pl-10 pr-4 text-sm outline-none focus:border-border focus:bg-card focus:ring-0 transition-colors"
                />
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent mb-3" />
                  <p className="text-sm">Loading leaderboard...</p>
                </div>
              ) : (
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Rank</th>
                      <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Name</th>
                      <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Avg. Score</th>
                      <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">XP Earned</th>
                      <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Streak</th>
                      <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredRows.map((row) => {
                      const isMe = row.name === currentUserName
                      return (
                        <tr
                          key={row.rank}
                          className={`transition-colors ${
                            isMe ? 'bg-primary/5' : 'hover:bg-muted'
                          }`}
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-1.5">
                              {row.rank === 1 && <Crown className="h-4 w-4 text-mastery" />}
                              {row.rank === 2 && <Medal className="h-4 w-4 text-muted-foreground" />}
                              {row.rank === 3 && <Medal className="h-4 w-4 text-muted-foreground" />}
                              <span className={`text-sm font-bold ${row.rank <= 3 ? 'text-foreground' : 'text-muted-foreground'}`}>
                                #{row.rank}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-xs font-bold text-white">
                                {initials(row.name)}
                              </div>
                              <span className="text-sm font-semibold text-foreground">{row.name}</span>
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <span className="text-sm font-medium text-foreground">{toAvgScorePct(row.score)}%</span>
                          </td>
                          <td className="px-5 py-3.5">
                            <span className="text-sm font-bold text-foreground">{row.score.toLocaleString()}</span>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-1">
                              <Flame className="h-3.5 w-3.5 text-mastery" />
                              <span className="text-sm font-medium text-foreground">{row.streak}d</span>
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <ChangeIndicator change={row.change} />
                          </td>
                        </tr>
                      )
                    })}
                    {filteredRows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-sm text-muted-foreground">
                          No results found.
                        </td>
                      </tr>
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
