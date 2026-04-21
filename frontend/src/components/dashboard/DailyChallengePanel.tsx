'use client'

import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Zap, Trophy, ChevronRight, Sparkles, Users } from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { cn } from '@/lib/utils'
import { DASHBOARD_CARD_HEADER_CLASS } from '@/lib/dashboardCardChrome'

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
        className={cn(
          'overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:flex lg:min-h-0 lg:flex-col',
          className,
        )}
      >
        <div className={`${DASHBOARD_CARD_HEADER_CLASS} flex items-center gap-2 px-[18px] py-3.5`}>
          <div
            className="h-7 w-7 shrink-0 rounded-full border"
            style={{
              background: 'rgba(232, 58, 58, 0.12)',
              borderColor: 'rgba(232, 58, 58, 0.25)',
            }}
          />
          <div className="sn-skeleton h-4 w-32 rounded" />
        </div>
        <div className="px-[18px] py-4">
          <div className="sn-skeleton h-24 rounded-[10px] mb-4" />
          <div className="sn-skeleton h-10 rounded-[10px]" />
        </div>
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div
        className={cn(
          'overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:flex lg:min-h-0 lg:flex-col',
          className,
        )}
      >
        <div className={`${DASHBOARD_CARD_HEADER_CLASS} flex items-center gap-2 px-[18px] py-3.5`}>
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border"
            style={{
              background: 'rgba(232, 58, 58, 0.12)',
              borderColor: 'rgba(232, 58, 58, 0.25)',
            }}
          >
            <Zap className="w-3.5 h-3.5" style={{ color: 'var(--sn-red)' }} aria-hidden />
          </div>
          <span className="section-label text-muted-foreground">Daily challenge</span>
        </div>
        <div className="px-[18px] py-4">
          <p className="text-sm text-muted-foreground">Couldn&apos;t load daily challenge. Try again later.</p>
          <button type="button" onClick={() => router.push('/daily-challenge')} className="dashboard-link mt-2 text-left">
            Open daily challenge →
          </button>
        </div>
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
        'flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm',
        className,
      )}
    >
      <div
        className={`${DASHBOARD_CARD_HEADER_CLASS} flex items-center gap-2 px-[18px] py-3.5`}
      >
        <div
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border"
          style={{
            background: 'rgba(232, 58, 58, 0.12)',
            borderColor: 'rgba(232, 58, 58, 0.25)',
          }}
        >
          <Zap className="w-3.5 h-3.5" style={{ color: 'var(--sn-red)' }} aria-hidden />
        </div>
        <span className="section-label min-w-0 flex-1 truncate leading-none text-muted-foreground">
          Daily challenge
        </span>
        <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
          Next · {formatReset(data.resets_at)}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col px-[18px] pb-4 pt-3">
      <div className="rounded-[10px] bg-muted p-3">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-sm font-semibold text-foreground line-clamp-2 min-w-0">{ch.title}</span>
          <span
            className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums"
            style={{
              background: 'var(--sn-dash-gold-bg, rgba(245, 166, 35, 0.12))',
              borderColor: 'var(--sn-dash-gold-border, rgba(245, 166, 35, 0.25))',
              color: 'var(--sn-dash-gold, var(--sn-gold))',
            }}
          >
            +{ch.xp_reward} XP
          </span>
        </div>
        <p className="text-xs leading-snug mb-2.5 line-clamp-2" style={{ color: 'var(--sn-text-2)' }}>
          {ch.scenario_brief}
        </p>
        <div className="flex items-center justify-between text-[11px] mb-1" style={{ color: 'var(--sn-text-3)' }}>
          <span>{done ? `Your score · ${data.my_score}%` : 'Complete once to rank'}</span>
          <span className="flex items-center gap-1 tabular-nums">
            <Users className="w-3 h-3 shrink-0 opacity-80" aria-hidden />
            {data.total_participants} today
          </span>
        </div>
        <ProgressBar value={done ? progressPct : 0} height={4} color="var(--sn-red)" squareTrack animated={false} />
      </div>

      {done ? (
        <div
          className="rounded-[10px] px-3 py-2 text-xs flex items-center justify-between gap-2 mt-3"
          style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)' }}
        >
          <span className="font-semibold text-foreground tabular-nums">
            Your rank #{data.my_rank} · +{data.my_xp} XP
          </span>
          <Trophy className="w-4 h-4 shrink-0" style={{ color: 'var(--sn-dash-gold, var(--sn-gold))' }} aria-hidden />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => router.push('/daily-challenge')}
          className="mt-3 w-full flex items-center justify-center gap-2 py-3 rounded-[10px] text-sm font-semibold text-white transition-colors"
          style={{
            background: 'var(--sn-red)',
            transition: 'background 150ms cubic-bezier(0.4, 0, 0.2, 1)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'var(--sn-red-hover)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'var(--sn-red)';
          }}
        >
          Start today&apos;s challenge
          <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden />
        </button>
      )}

      <div className="mt-3 pt-3">
        <div className="flex items-center gap-1.5 mb-1.5">
          <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sn-dash-gold, var(--sn-gold))' }} aria-hidden />
          <span className="text-[13px] font-semibold text-foreground">Learn from the board</span>
        </div>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--sn-text-2)' }}>
          {data.learn_tip}
        </p>

        <div className="mt-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="section-label !mb-0">Today&apos;s top scores</span>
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
                    background: e.is_you ? 'rgba(99,102,241,0.12)' : 'transparent',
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
          <div className="mt-3 pt-3">
            <p className="text-[10px] font-semibold mb-2" style={{ color: 'var(--sn-text-3)' }}>
              Leaders to watch
            </p>
            <div className="flex flex-wrap gap-1.5">
              {data.peers_above.slice(0, 3).map((p) => (
                <span
                  key={p.rank + p.display_name}
                  className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
                >
                  {p.display_name} · {p.score} pts
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
      </div>
    </motion.div>
  )
}
