'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Zap, Clock, Trophy, Users, ChevronRight, CheckCircle, Loader2 } from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import { AppShell } from '@/components/layout/AppShell'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'

// ── Interfaces matching backend DTOs ──────────────────────────────────────────

interface UserAttempt {
  user_id: string
  rank: number
  score: number
  xp_earned: number
}

interface DailyChallengeToday {
  id: string
  title: string
  scenario_brief: string
  difficulty: number
  xp_reward: number
  bonus_xp_top3: number
  attempts_count: number
  user_attempt: UserAttempt | null
}

interface LeaderboardEntry {
  user_id: string
  rank: number
  display_name: string
  score: number
  xp_earned: number
  is_you?: boolean
}

// ── Difficulty badge ──────────────────────────────────────────────────────────

function DifficultyBadge({ level }: { level: number }) {
  const labels = ['', 'Beginner', 'Easy', 'Medium', 'Hard', 'Expert']
  const colors = ['', '#3B82F6', '#22C55E', '#F59E0B', '#F97316', '#EF4444']
  return (
    <span
      className="text-xs font-semibold px-2 py-0.5 rounded-full"
      style={{ background: `${colors[level] ?? '#888'}22`, color: colors[level] ?? '#888' }}
    >
      {labels[level] ?? `Level ${level}`}
    </span>
  )
}

// ── Countdown to next challenge ───────────────────────────────────────────────

function CountdownTimer() {
  const now = new Date()
  const next = new Date(now)
  next.setHours(9, 0, 0, 0)
  if (now.getTime() >= next.getTime()) next.setDate(next.getDate() + 1)
  const diffMs = next.getTime() - now.getTime()
  const h = Math.floor(diffMs / 3600000)
  const m = Math.floor((diffMs % 3600000) / 60000)
  return <span className="font-mono text-foreground">{h}h {m}m</span>
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function DailyChallengePage() {
  const router = useRouter()
  const { getToken, user } = useAuthStore()
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  const { data: challenge, isLoading } = useQuery<DailyChallengeToday | null>({
    queryKey: ['daily-challenge'],
    queryFn: async (): Promise<DailyChallengeToday | null> => {
      const r = await authFetch<DailyChallengeToday>('/api/daily-challenge/today')
      if (r.error) throw new Error(r.error)
      return r.data ?? null
    },
  })

  const { data: skillFocus } = useQuery<{ focus?: { summary?: string; weakest?: string; strongest?: string } } | null>({
    queryKey: ['skill-radar', 'daily-challenge'],
    queryFn: async () => {
      const r = await authFetch<{ focus?: { summary?: string } }>('/api/analytics/skill-radar')
      if (r.error) return null
      return r.data ?? null
    },
    staleTime: 120_000,
  })

  const { data: leaderboard } = useQuery<LeaderboardEntry[]>({
    queryKey: ['daily-leaderboard'],
    queryFn: async (): Promise<LeaderboardEntry[]> => {
      const r = await authFetch<LeaderboardEntry[]>('/api/daily-challenge/leaderboard')
      if (r.error) throw new Error(r.error)
      return r.data ?? []
    },
    refetchInterval: 30_000,
  })

  const handleStart = async () => {
    if (starting) return
    setStartError(null)
    setStarting(true)
    try {
      const token = await getToken()
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
      const uid = user?.id
      if (!token || !uid) {
        router.push('/auth/login')
        return
      }
      const dailyDate = new Date().toISOString().slice(0, 10)
      const res = await fetch(`${apiUrl}/api/training/sessions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_id: uid,
          session_type: 'voice',
          metadata: {
            mode: 'daily-challenge',
            daily_challenge_date: dailyDate,
          },
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(typeof err.detail === 'string' ? err.detail : 'Could not start session')
      }
      const session = await res.json()
      const sid = session.id || session.session_id
      router.push(`/training/${sid}?mode=daily-challenge`)
    } catch (e) {
      setStartError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setStarting(false)
    }
  }

  if (isLoading) {
    return (
      <AppShell>
        <div className="p-6 max-w-4xl mx-auto">
          <div className="sn-skeleton h-48 rounded-2xl" />
        </div>
      </AppShell>
    )
  }

  const alreadyCompleted = !!challenge?.user_attempt

  return (
    <AppShell>
      <div className="page-enter p-6 max-w-4xl mx-auto space-y-6">
        {/* Hero banner */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl p-6 border relative overflow-hidden"
          style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
        >
          <div
            className="absolute inset-0 opacity-5"
            style={{ background: 'radial-gradient(ellipse at top left, var(--sn-red) 0%, transparent 60%)' }}
          />

          <div className="relative z-10">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="space-y-1">
                <div className="flex items-center gap-2 mb-2">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center"
                    style={{ background: 'var(--sn-red-soft)' }}
                  >
                    <Zap className="w-4 h-4 text-primary" />
                  </div>
                  <span className="text-xs uppercase tracking-widest font-semibold text-muted-foreground">
                    Today&apos;s Challenge
                  </span>
                  <DifficultyBadge level={challenge?.difficulty ?? 3} />
                </div>
                <h1 className="text-2xl font-black text-foreground">
                  {challenge?.title ?? 'Loading...'}
                </h1>
                <p className="text-muted-foreground max-w-xl mt-2">{challenge?.scenario_brief}</p>
              </div>

              <div className="flex flex-col items-end gap-2 text-sm shrink-0">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Users className="w-4 h-4" />
                  <span>{challenge?.attempts_count ?? 0} reps completed</span>
                </div>
                <div className="flex items-center gap-1.5" style={{ color: 'var(--sn-gold)' }}>
                  <Zap className="w-4 h-4" />
                  <span className="font-semibold">{challenge?.xp_reward ?? 200} XP</span>
                </div>
                <div className="flex items-center gap-1.5 text-amber-400">
                  <Trophy className="w-4 h-4" />
                  <span className="font-semibold">Top 3 earns +{challenge?.bonus_xp_top3 ?? 500} XP</span>
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3 flex-wrap">
              {alreadyCompleted ? (
                <div
                  className="flex items-center gap-2 px-4 py-2 rounded-xl"
                  style={{ background: 'var(--sn-green-soft)' }}
                >
                  <CheckCircle className="w-4 h-4 text-green-400" />
                  <span className="text-sm font-semibold text-green-400">
                    Completed! Your rank: #{challenge?.user_attempt?.rank ?? '--'}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => void handleStart()}
                    className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white transition-all hover:-translate-y-0.5 active:scale-95 disabled:opacity-60"
                    style={{ background: 'var(--sn-red)' }}
                  >
                    {starting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {starting ? 'Starting…' : 'Start Challenge'}
                    {!starting && <ChevronRight className="w-4 h-4" />}
                  </button>
                  {startError && (
                    <p className="text-xs text-red-500 max-w-md">{startError}</p>
                  )}
                </div>
              )}
              <div className="text-sm text-muted-foreground flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                ~5 minutes &nbsp;|&nbsp; Next challenge in <CountdownTimer />
              </div>
            </div>
          </div>
        </motion.div>

        {/* Strengths / focus — compare to top reps conceptually */}
        {skillFocus?.focus?.summary && (
          <div
            className="rounded-2xl border p-5"
            style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
          >
            <h3 className="text-sm font-semibold text-foreground mb-2">Your skill focus</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">{skillFocus.focus.summary}</p>
            <p className="text-xs text-muted-foreground mt-3">
              Compare your daily score with the board — top reps usually score high on clarity and objection handling under time pressure.
            </p>
          </div>
        )}

        {/* Leaderboard */}
        <div
          className="rounded-2xl border overflow-hidden"
          style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
        >
          <div
            className="px-5 py-4 border-b flex items-center gap-2"
            style={{ borderColor: 'var(--sn-border)' }}
          >
            <Trophy className="w-4 h-4 text-primary" />
            <span className="font-semibold text-foreground">Today&apos;s Leaderboard</span>
          </div>

          {!leaderboard || leaderboard.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No submissions yet — be the first!
            </div>
          ) : (
            <div>
              {leaderboard.slice(0, 10).map((entry, i) => {
                const MEDALS = ['🥇', '🥈', '🥉']
                const isUser = entry.is_you || challenge?.user_attempt?.user_id === entry.user_id
                return (
                  <motion.div
                    key={entry.rank}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="flex items-center gap-4 px-5 py-3 border-b last:border-0 transition-colors"
                    style={{
                      borderColor: 'var(--sn-border)',
                      background: isUser ? 'var(--sn-red-soft)' : 'transparent',
                    }}
                  >
                    <span className="w-6 text-center text-sm">
                      {entry.rank <= 3 ? MEDALS[entry.rank - 1] : `#${entry.rank}`}
                    </span>
                    <span className="flex-1 text-sm font-medium text-foreground truncate">
                      {entry.display_name}
                      {isUser && (
                        <span className="ml-1.5 text-xs text-primary">(you)</span>
                      )}
                    </span>
                    <span className="text-sm font-bold text-foreground">{entry.score}/100</span>
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Zap className="w-3 h-3" />{entry.xp_earned}
                    </span>
                  </motion.div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  )
}
