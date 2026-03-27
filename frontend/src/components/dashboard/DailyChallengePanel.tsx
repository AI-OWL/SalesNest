'use client'

import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Zap, Trophy, Clock, ChevronRight, Sparkles, Users } from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { cn } from '@/lib/utils'

export interface DailyChallengeDashboard {
  challenge: {
    id: string
    title: string
    scenario_brief: string
    difficulty: number
    xp_reward: number
    bonus_xp_top3: number
    attempts_count: number
    user_attempt: { rank: number; score: number; xp_earned: number; user_id: string } | null
  }
  resets_at: string
  leaderboard: Array<{
    rank: number
    user_id: string
    display_name: string
    score: number
    xp_earned: number
    is_you?: boolean
  }>
  my_rank: number | null
  my_score: number | null
  my_xp: number | null
  total_participants: number
  peers_above: Array<{
    rank: number
    display_name: string
    score: number
    points_ahead_of_you: number
  }>
  learn_tip: string
}

function formatReset(iso: string) {
  try {
    const d = new Date(iso)
    return d.toLocaleString(undefined, {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return '—'
  }
}

export function DailyChallengePanel({ className }: { className?: string }) {
  const router = useRouter()

  const { data, isLoading, isError } = useQuery<DailyChallengeDashboard | null>({
    queryKey: ['daily-challenge-dashboard'],
    queryFn: async () => {
      const r = await authFetch<DailyChallengeDashboard>('/api/daily-challenge/dashboard')
      if (r.error) throw new Error(r.error)
      return r.data ?? null
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  })

  const done = !!data?.challenge.user_attempt
  const progressPct = useMemo(() => {
    if (!data?.my_score && data?.my_score !== 0) return 0
    return Math.min(100, Math.round(data.my_score))
  }, [data?.my_score])

  if (isLoading) {
    return (
      <div
        className={cn('rounded-xl border p-5 lg:flex lg:h-full lg:min-h-0 lg:flex-col', className)}
        style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
      >
        <div className="sn-skeleton h-5 w-40 rounded mb-4" />
        <div className="sn-skeleton h-24 rounded-lg mb-4" />
        <div className="sn-skeleton h-8 rounded" />
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div
        className={cn('rounded-xl border p-5 lg:flex lg:h-full lg:min-h-0 lg:flex-col', className)}
        style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
      >
        <p className="text-sm text-muted-foreground">Couldn&apos;t load daily challenge. Try again later.</p>
        <button type="button" onClick={() => router.push('/daily-challenge')} className="link text-[11px] mt-2">
          Open daily challenge →
        </button>
      </div>
    )
  }

  const ch = data.challenge

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className={cn(
        'flex min-h-0 flex-col space-y-4 rounded-xl border p-5 lg:h-full lg:min-h-0',
        className,
      )}
      style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: 'var(--sn-red-soft)' }}
          >
            <Zap className="w-4 h-4" style={{ color: 'var(--sn-red)' }} />
          </div>
          <div className="min-w-0">
            <h3 className="section-label truncate">Daily Challenge</h3>
            <p className="text-[10px] text-muted-foreground flex items-center gap-1 truncate">
              <Clock className="w-3 h-3 shrink-0" />
              Next scenario · {formatReset(data.resets_at)}
            </p>
          </div>
        </div>
        <button type="button" onClick={() => router.push('/daily-challenge')} className="link text-[11px] shrink-0">
          Details →
        </button>
      </div>

      <button
        type="button"
        onClick={() => router.push('/daily-challenge')}
        className="w-full text-left rounded-lg p-3 border transition-all hover:-translate-y-0.5"
        style={{ borderColor: 'var(--sn-border)', background: 'var(--sn-bg-elevated)' }}
      >
        <div className="flex items-start justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-foreground line-clamp-2">{ch.title}</span>
          <span
            className="text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0"
            style={{ background: 'rgba(229,57,53,0.12)', color: 'var(--sn-red)' }}
          >
            +{ch.xp_reward} XP
          </span>
        </div>
        <p className="text-[11px] line-clamp-2 mb-3" style={{ color: 'var(--sn-text-2)' }}>
          {ch.scenario_brief}
        </p>
        <div className="flex items-center justify-between text-[10px] mb-1" style={{ color: 'var(--sn-text-3)' }}>
          <span>{done ? `Your score · ${data.my_score}%` : 'Complete once to rank'}</span>
          <span className="flex items-center gap-0.5">
            <Users className="w-3 h-3" />
            {data.total_participants} today
          </span>
        </div>
        <ProgressBar value={done ? progressPct : 0} height={4} color="var(--sn-red)" />
      </button>

      {done ? (
        <div
          className="rounded-lg px-3 py-2 text-xs flex items-center justify-between gap-2"
          style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)' }}
        >
          <span className="font-semibold text-foreground">
            Your rank #{data.my_rank} · +{data.my_xp} XP
          </span>
          <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => router.push('/daily-challenge')}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold text-white"
          style={{ background: 'var(--sn-red)' }}
        >
          Start today&apos;s challenge
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      <div
        className="rounded-lg p-3 border space-y-2"
        style={{ borderColor: 'var(--sn-border)', background: 'var(--sn-bg-elevated)' }}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          Learn from the board
        </div>
        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--sn-text-2)' }}>
          {data.learn_tip}
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--sn-text-3)' }}>
            Today&apos;s top scores
          </span>
        </div>
        <div className="space-y-1.5">
          {data.leaderboard.length === 0 ? (
            <p className="text-[11px] text-muted-foreground py-2">No scores yet — be first.</p>
          ) : (
            data.leaderboard.slice(0, 3).map((e) => (
              <div
                key={`${e.rank}-${e.user_id}`}
                className={cn(
                  'flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px]',
                  e.is_you && 'ring-1 ring-[var(--sn-red)]/40',
                )}
                style={{
                  background: e.is_you ? 'rgba(229,57,53,0.12)' : 'transparent',
                  border: e.is_you ? '1px solid var(--sn-red-border)' : '1px solid transparent',
                }}
              >
                <span className="w-6 text-center font-mono text-muted-foreground">
                  {e.rank <= 3 ? ['🥇', '🥈', '🥉'][e.rank - 1] : `#${e.rank}`}
                </span>
                <span className={cn('flex-1 truncate text-foreground', e.is_you ? 'font-semibold' : 'font-medium')}>
                  {e.display_name}
                  {e.is_you && (
                    <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--sn-red)' }}>
                      You
                    </span>
                  )}
                </span>
                <span className="font-bold tabular-nums">{e.score}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {!done && data.peers_above.length > 0 && (
        <div className="pt-1 border-t" style={{ borderColor: 'var(--sn-border)' }}>
          <p className="text-[10px] font-semibold mb-2" style={{ color: 'var(--sn-text-3)' }}>
            Leaders to watch
          </p>
          <div className="flex flex-wrap gap-1.5">
            {data.peers_above.slice(0, 3).map((p) => (
              <span
                key={p.rank + p.display_name}
                className="text-[10px] px-2 py-0.5 rounded-full"
                style={{ background: 'var(--sn-bg-elevated)', color: 'var(--sn-text-2)' }}
              >
                {p.display_name} · {p.score} pts
              </span>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  )
}
