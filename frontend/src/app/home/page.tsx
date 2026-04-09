'use client'

import { useEffect, useState, useRef, useMemo } from 'react'
import dynamic from 'next/dynamic'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import {
  Flame,
  Trophy,
  Zap,
  ChevronRight,
  ChevronLeft,
  Play,
  Check,
  Target,
  TrendingUp,
  Crown,
  CalendarDays,
  Sparkles,
  Lightbulb,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
import { api, authFetch } from '@/lib/api/authFetch'
import { LoginSuccessAnimator, useLoginAnimation } from '@/components/auth/LoginSuccessAnimator'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { Skeleton } from '@/components/ui/skeleton'
import { motion } from 'framer-motion'
import { NBACard } from '@/components/confidence/NBACard'
import { useQuery } from '@tanstack/react-query'
import type { SkillRadarData } from '@/components/analytics/SkillRadar'
import {
  mapRawTrainingSessionToDashboardItem,
  DashboardSessionRow,
  type DashboardSessionItem,
} from '@/features/training/DashboardRecentSessions'
import { getTrainingDashboard } from '@/features/training/api'
import {
  trainingDashboardQueryKey,
  TRAINING_DASHBOARD_STALE_MS,
} from '@/features/training/dashboardQuery'
import {
  getUserActivity,
  getLeaderboard,
  type ActivityData,
  type LeaderboardEntry,
} from '@/features/gamification/api'

/** API returns global top N plus the current user when they are outside that window. */
const DASHBOARD_LEADERBOARD_FETCH_LIMIT = 3

/** Defer heavy dashboard chunks so first paint + shell stay under ~5s on typical connections. */
const SkillRadar = dynamic(
  () => import('@/components/analytics/SkillRadar').then((m) => m.SkillRadar),
  { ssr: false, loading: () => <Skeleton className="min-h-[200px] w-full rounded-[10px]" /> },
);
const CCSDashboardWidget = dynamic(
  () => import('@/components/confidence/CCSDashboardWidget').then((m) => m.CCSDashboardWidget),
  { ssr: false, loading: () => <Skeleton className="h-48 w-full rounded-2xl" /> },
);
const DailyChallengePanel = dynamic(
  () => import('@/components/dashboard/DailyChallengePanel').then((m) => m.DailyChallengePanel),
  { ssr: false, loading: () => <Skeleton className="h-64 w-full rounded-2xl" /> },
);
const WeeklyIntelligencePanel = dynamic(
  () => import('@/components/analytics/WeeklyIntelligencePanel').then((m) => m.WeeklyIntelligencePanel),
  { ssr: false },
);

function homeLbRowFromEntry(e: LeaderboardEntry): {
  name: string
  xp: number
  rank: number
  user_id?: string
} {
  return {
    name: e.name || e.user_id || 'User',
    xp: e.xp_total ?? 0,
    rank: e.rank ?? 0,
    user_id: e.user_id != null ? String(e.user_id) : undefined,
  }
}

function initialsFromName(name: string): string {
  const s = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
  return s || '?'
}

// ── Level names ──────────────────────────────────────────────────────────────
const LEVEL_NAMES: Record<number, string> = {
  1: 'Rookie', 2: 'Prospector', 3: 'Qualifier', 4: 'Sales Specialist',
  5: 'Account Executive', 6: 'Sales Pro', 7: 'Enterprise Closer', 8: 'Sales Legend',
}

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function localDateKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getMondayOfWeek(ref: Date): Date {
  const d = startOfLocalDay(ref)
  const dow = d.getDay()
  const diff = dow === 0 ? -6 : 1 - dow
  d.setDate(d.getDate() + diff)
  return d
}

function formatStreakWeekLabel(viewMonday: Date, weekOffset: number): string {
  if (weekOffset === 0) return 'This week'
  if (weekOffset === 1) return 'Last week'
  const sun = new Date(viewMonday)
  sun.setDate(sun.getDate() + 6)
  const o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  return `${viewMonday.toLocaleDateString('en-US', o)} – ${sun.toLocaleDateString('en-US', o)}`
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function getWelcomeTitle(name: string) {
  return `Welcome back, ${name}`
}

// ── Animated number — reactive to value changes (works with async data) ──────
function AnimatedNumber({ value, suffix = '' }: { value: number; suffix?: string }) {
  const [display, setDisplay] = useState(0)
  const prevValue = useRef(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    // Only animate when value meaningfully changes (skip 0→0)
    if (value === prevValue.current) return
    const from = prevValue.current
    prevValue.current = value
    if (timerRef.current) clearInterval(timerRef.current)

    const duration = value === 0 ? 0 : 700
    if (duration === 0) { setDisplay(0); return }

    const step = (value - from) / (duration / 16)
    let cur = from
    timerRef.current = setInterval(() => {
      cur += step
      const done = step > 0 ? cur >= value : cur <= value
      if (done) {
        cur = value
        if (timerRef.current) clearInterval(timerRef.current)
      }
      setDisplay(Math.round(cur))
    }, 16)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [value])

  return <>{display.toLocaleString()}{suffix}</>
}

// ── Skill bar (dashboard focus area) ─────────────────────────────────────────
function DashboardSkillBar({ label, value }: { label: string; value: number }) {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const id = setTimeout(() => setWidth(value), 100)
    return () => clearTimeout(id)
  }, [value])
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-xs w-20 shrink-0" style={{ color: 'var(--sn-text-2)' }}>
        {label}
      </span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-[3px] bg-muted">
        <div
          className="h-full rounded-[3px] transition-all duration-700 ease-out"
          style={{ width: `${width}%`, background: 'var(--sn-red)' }}
        />
      </div>
      <span className="text-xs font-semibold w-8 text-right tabular-nums text-foreground">{value}%</span>
    </div>
  )
}

function HomeDashboardSkeleton() {
  return (
    <div className="mt-5" aria-busy="true" aria-label="Loading dashboard">
      <div className="mb-2 flex items-center justify-between gap-3">
        <Skeleton className="h-3.5 w-36" />
        <Skeleton className="h-3.5 w-52" />
      </div>
      <Skeleton className="h-1.5 w-full max-w-full rounded-md" />
      <Skeleton className="mt-6 h-[72px] w-full rounded-[14px]" />
      <div className="mt-5 flex flex-col gap-4">
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-col rounded-2xl border border-border bg-card px-6 pt-5 pb-6 shadow-sm">
              <div className="mb-5 flex items-center justify-between">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-4 w-24" />
              </div>
              <div
                className="mb-5 grid text-center"
                style={{ gridTemplateColumns: '1fr 1px 1fr 1px 1fr' }}
              >
                <Skeleton className="mx-auto h-14 w-20" />
                <div className="w-px self-stretch bg-border" aria-hidden />
                <Skeleton className="mx-auto h-14 w-20" />
                <div className="w-px self-stretch bg-border" aria-hidden />
                <Skeleton className="mx-auto h-14 w-20" />
              </div>
              <div className="grid min-h-0 grid-cols-1 gap-3 md:grid-cols-2">
                <Skeleton className="min-h-[240px] w-full rounded-[10px] md:min-h-[260px]" />
                <Skeleton className="min-h-[240px] w-full rounded-[10px] md:min-h-[260px]" />
              </div>
            </div>
            <Skeleton className="h-52 w-full rounded-2xl" />
          </div>
          <aside className="flex min-w-0 flex-col gap-4">
            <Skeleton className="min-h-[200px] w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-40 w-full rounded-2xl" />
            <Skeleton className="h-72 w-full rounded-2xl" />
          </aside>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
          <Skeleton className="h-[260px] w-full rounded-2xl" />
          <Skeleton className="h-[260px] w-full rounded-2xl" />
        </div>
      </div>
    </div>
  )
}

// ── Main dashboard ────────────────────────────────────────────────────────────
export default function Home() {
  const router = useRouter()
  const { user } = useAuthStore()
  const {
    summary,
    leaderboard: storeLeaderboard,
    initialized: gamInitialized,
    initialize: initGamification,
  } = useGamificationStore()
  const { session, initialized: authInitialized } = useAuthStore()
  const { animData, animDone, onDone: onAnimDone } = useLoginAnimation(user, summary)

  const [homeLeadsMap, setHomeLeadsMap] = useState<Map<string, Record<string, unknown>>>(() => new Map())
  const [streakWeekOffset, setStreakWeekOffset] = useState(0)
  const [weeklyPanelOpen, setWeeklyPanelOpen] = useState(false)

  const { data: activityForStreak, isLoading: activityForStreakLoading, isError: activityForStreakError } = useQuery({
    queryKey: ['gamification-activity', 'home-streak-widget'],
    queryFn: () => getUserActivity(400),
    staleTime: TRAINING_DASHBOARD_STALE_MS,
    enabled: !!user,
  })

  const { data: skillRadar, isLoading: skillRadarLoading } = useQuery<SkillRadarData | null>({
    queryKey: ['skill-radar', 'home'],
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>('/api/analytics/skill-radar')
      if (r.error || !r.data) return null
      return r.data
    },
    staleTime: TRAINING_DASHBOARD_STALE_MS,
  })

  const { data: trainingDash, isPending: trainingDashPending } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: ({ signal }) => getTrainingDashboard(signal),
    staleTime: TRAINING_DASHBOARD_STALE_MS,
    enabled: Boolean(user?.id && authInitialized),
  })

  const rawHomeSessions = useMemo(() => {
    const arr = trainingDash?.recent_sessions
    if (!Array.isArray(arr)) return [] as Record<string, unknown>[]
    return arr.slice(0, 3) as Record<string, unknown>[]
  }, [trainingDash?.recent_sessions])

  useEffect(() => {
    if (!rawHomeSessions.length) {
      setHomeLeadsMap(new Map())
      return
    }
    const leadIds = [
      ...new Set(
        rawHomeSessions
          .filter((row) => row.lead_id != null && String(row.lead_id).trim() !== '')
          .map((row) => String(row.lead_id)),
      ),
    ]
    if (!leadIds.length) {
      setHomeLeadsMap(new Map())
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const batch = await api.get<{ leads?: Record<string, Record<string, unknown>> }>(
          `/api/intelligence/leads/batch?ids=${leadIds.join(',')}`,
        )
        if (cancelled) return
        const m = new Map<string, Record<string, unknown>>()
        Object.entries(batch.data?.leads ?? {}).forEach(([id, row]) => m.set(id, row))
        setHomeLeadsMap(m)
      } catch {
        if (!cancelled) setHomeLeadsMap(new Map())
      }
    })()
    return () => {
      cancelled = true
    }
  }, [rawHomeSessions])

  const recentSessions: DashboardSessionItem[] = useMemo(
    () => rawHomeSessions.map((s) => mapRawTrainingSessionToDashboardItem(s, homeLeadsMap)),
    [rawHomeSessions, homeLeadsMap],
  )

  const leaderboardQueryEnabled = Boolean(user?.id && authInitialized && session && gamInitialized)
  const { data: leaderboardEntries = [], isPending: leaderboardPending } = useQuery({
    queryKey: ['gamification-leaderboard', user?.id, DASHBOARD_LEADERBOARD_FETCH_LIMIT],
    queryFn: () => getLeaderboard(DASHBOARD_LEADERBOARD_FETCH_LIMIT),
    enabled: leaderboardQueryEnabled,
    staleTime: TRAINING_DASHBOARD_STALE_MS,
  })
  const leaderboardQueryReady = leaderboardQueryEnabled && !leaderboardPending

  const leaderboardTop = useMemo(
    () => leaderboardEntries.map(homeLbRowFromEntry),
    [leaderboardEntries],
  )

  useEffect(() => {
    if (authInitialized && user && session && !gamInitialized) initGamification()
  }, [authInitialized, user, session, gamInitialized, initGamification])

  // ── Derived values ──
  const displayName = user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'User'
  const currentXP = summary?.xp_in_level ?? 0
  const xpToNext = summary?.xp_to_next ?? 100
  const totalXP = summary?.xp_total ?? 0
  const totalSessions = summary?.total_sessions ?? 0
  const avgScore = summary?.average_score ?? 0
  const rank = summary?.rank ?? 0
  const streak = summary?.streak_current ?? 0
  const todayStart = startOfLocalDay(new Date())
  const thisWeekMonday = getMondayOfWeek(todayStart)
  const maxStreakWeekOffset = (() => {
    const startStr = activityForStreak?.start_date
    if (!startStr) return 104
    const firstMonday = getMondayOfWeek(new Date(`${startStr}T12:00:00`))
    const diffMs = thisWeekMonday.getTime() - firstMonday.getTime()
    return Math.max(0, Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000)))
  })()

  useEffect(() => {
    if (streakWeekOffset > maxStreakWeekOffset) {
      setStreakWeekOffset(maxStreakWeekOffset)
    }
  }, [maxStreakWeekOffset, streakWeekOffset])

  const level = summary?.level ?? 1
  const levelName = LEVEL_NAMES[level] ?? `Level ${level}`
  const xpPercent = xpToNext > 0 ? (currentXP / xpToNext) * 100 : 0

  const callsAnalyzed = skillRadar?.current?.calls_analyzed ?? 0
  const skillAverage =
    skillRadar?.current && callsAnalyzed > 0
      ? Math.round(
          (
            skillRadar.current.empathy +
            skillRadar.current.confidence +
            skillRadar.current.objection_handling +
            skillRadar.current.clarity +
            skillRadar.current.pacing +
            skillRadar.current.active_listening +
            skillRadar.current.closing +
            skillRadar.current.rapport
          ) / 8
        )
      : avgScore > 0
        ? Math.round(avgScore)
        : 0

  const activityByDate = useMemo(() => {
    const map = new Map<string, ActivityData>()
    activityForStreak?.activities?.forEach((a) => map.set(a.date, a))
    return map
  }, [activityForStreak?.activities])

  const viewMonday = useMemo(() => {
    const d = new Date(thisWeekMonday)
    d.setDate(d.getDate() - streakWeekOffset * 7)
    return d
  }, [thisWeekMonday, streakWeekOffset])
  const useSummaryStreakWeek =
    streakWeekOffset === 0 &&
    Array.isArray(summary?.streak_week_days) &&
    summary!.streak_week_days!.length === 7

  const streakWeek = DAY_LABELS.map((label, i) => {
    const cellDate = new Date(viewMonday)
    cellDate.setDate(cellDate.getDate() + i)
    const key = localDateKey(cellDate)
    const act = activityByDate.get(key)
    let isActive: boolean
    if (useSummaryStreakWeek) {
      isActive = !!summary!.streak_week_days![i]
    } else {
      isActive = (act?.level ?? 0) > 0
    }
    const isToday =
      streakWeekOffset === 0 && cellDate.getTime() === todayStart.getTime()
    const isFuture = cellDate.getTime() > todayStart.getTime()
    return { label, isActive, isToday, isFuture }
  })

  const streakWeekActiveCount = streakWeek.filter((d) => d.isActive).length
  const streakWeekTitle = formatStreakWeekLabel(viewMonday, streakWeekOffset)
  const canStreakWeekPrev = streakWeekOffset < maxStreakWeekOffset
  const canStreakWeekNext = streakWeekOffset > 0

  const streakWeekRangeLabel = useMemo(() => {
    const start = new Date(viewMonday)
    const end = new Date(viewMonday)
    end.setDate(end.getDate() + 6)
    const o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
    return `${start.toLocaleDateString('en-US', o)} – ${end.toLocaleDateString('en-US', o)}`
  }, [viewMonday])

  const streakWeekPracticeStats = useMemo(() => {
    let sessions = 0
    let minutes = 0
    for (let i = 0; i < 7; i++) {
      const cellDate = new Date(viewMonday)
      cellDate.setDate(cellDate.getDate() + i)
      const act = activityByDate.get(localDateKey(cellDate))
      if (act) {
        sessions += act.training_sessions ?? 0
        minutes += Math.round((act.total_hours ?? 0) * 60)
      }
    }
    return { sessions, minutes }
  }, [viewMonday, activityByDate])

  const daysLeftThisWeek = useMemo(() => {
    if (streakWeekOffset !== 0) return null
    const weekEnd = new Date(viewMonday)
    weekEnd.setDate(weekEnd.getDate() + 6)
    weekEnd.setHours(23, 59, 59, 999)
    const diff = weekEnd.getTime() - todayStart.getTime()
    if (diff < 0) return 0
    return Math.ceil(diff / (24 * 60 * 60 * 1000))
  }, [streakWeekOffset, viewMonday, todayStart])

  const streakWeekTip = useMemo(() => {
    if (streakWeekOffset !== 0) {
      return 'Past weeks show when you logged practice — use arrows to compare habits.'
    }
    if (streakWeekActiveCount === 0) {
      return 'Complete any scored session to light up your week and extend your streak.'
    }
    if (streakWeekActiveCount < 3) {
      return `${daysLeftThisWeek !== null && daysLeftThisWeek > 0 ? `${daysLeftThisWeek} day${daysLeftThisWeek === 1 ? '' : 's'} left — ` : ''}Aim for 3+ active days to compound momentum.`
    }
    if (streakWeekActiveCount < 5) {
      return 'Solid rhythm — add one more rep before the week closes to lock the habit.'
    }
    return 'Outstanding consistency this week — protect recovery time so quality stays high.'
  }, [streakWeekOffset, streakWeekActiveCount, daysLeftThisWeek])

  const currentUserId = user?.id != null ? String(user.id) : null

  /** Prefer fresh fetch; fall back to store (loaded on gamification init) so the card is never blank. */
  const leaderboardSourceRows = useMemo(() => {
    if (leaderboardTop.length > 0) return leaderboardTop
    const sorted = [...storeLeaderboard].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    return sorted.slice(0, 3).map(homeLbRowFromEntry)
  }, [leaderboardTop, storeLeaderboard])

  /** Top 3 + you (max 4 rows). Uses summary or store for your global rank when you are not in the top 3. */
  const leaderboardDisplayRows = useMemo(() => {
    const top3 = leaderboardSourceRows.slice(0, 3)
    if (top3.length === 0) return []
    if (!currentUserId) return top3
    const meInTop3 = top3.some((p) => p.user_id === currentUserId)
    if (meInTop3) return top3

    let globalRank =
      typeof summary?.rank === 'number' && summary.rank > 0 ? summary.rank : 0
    let youXp = totalXP
    if (globalRank <= 0) {
      const me = storeLeaderboard.find((e) => String(e.user_id) === currentUserId)
      if (me) {
        globalRank = me.rank ?? 0
        youXp = me.xp_total ?? totalXP
      }
    }
    if (globalRank <= 0) return top3
    return [
      ...top3,
      {
        name: displayName,
        xp: youXp,
        rank: globalRank,
        user_id: currentUserId,
      },
    ]
  }, [leaderboardSourceRows, storeLeaderboard, currentUserId, summary?.rank, totalXP, displayName])

  /** Narrative lines under the leaderboard list — XP gaps vs peers so the card feels “full”. */
  const leaderboardBoardInsights = useMemo(() => {
    if (!currentUserId || leaderboardDisplayRows.length === 0) return []
    const me = leaderboardDisplayRows.find((r) => r.user_id === currentUserId)
    if (!me) return []
    const byRank = new Map(leaderboardDisplayRows.map((r) => [r.rank, r]))
    const first = byRank.get(1)
    const lines: Array<{ kicker: string; text: string }> = []

    const shortName = (n: string) => n.trim().split(/\s+/)[0] || n

    if (me.rank === 1 && first) {
      const second = byRank.get(2)
      if (second && me.xp >= second.xp) {
        lines.push({
          kicker: 'In the lead',
          text: `You’re ${(me.xp - second.xp).toLocaleString()} XP ahead of #2 — daily challenge + streak multipliers make the gap hard to close.`,
        })
      } else {
        lines.push({
          kicker: '#1 right now',
          text: 'Defend the top with scored practice; one quiet week and the pack catches up.',
        })
      }
    } else {
      const directAbove = byRank.get(me.rank - 1)
      if (directAbove && me.xp < directAbove.xp) {
        const gap = directAbove.xp - me.xp
        lines.push({
          kicker: 'Next rank up',
          text: `${gap.toLocaleString()} XP behind ${shortName(directAbove.name)} — extra sessions with solid scores move you fastest.`,
        })
      } else if (me.rank > 3) {
        const third = byRank.get(3)
        if (third && me.xp < third.xp) {
          const gap = third.xp - me.xp
          lines.push({
            kicker: 'Top 3 snapshot',
            text: `Roughly ${gap.toLocaleString()} XP to join the podium strip — prioritize completion XP and your streak.`,
          })
        }
      }
      if (first && me.rank > 1) {
        const pct = first.xp > 0 ? Math.min(100, Math.round((me.xp / first.xp) * 100)) : 0
        lines.push({
          kicker: 'Vs leader',
          text: `You’re at about ${pct}% of ${shortName(first.name)}’s XP — small daily gains compound.`,
        })
      }
    }

    if (lines.length < 2) {
      lines.push({
        kicker: 'Why XP moves',
        text: 'Scored calls, daily challenge, and login streaks all feed XP — variety beats grinding one path.',
      })
    }
    if (lines.length < 3 && avgScore > 0 && avgScore < 70) {
      lines.push({
        kicker: 'Score lever',
        text: `Avg score ~${Math.round(avgScore)}% — higher session scores tend to award more XP per minute of effort.`,
      })
    }
    return lines.slice(0, 3)
  }, [leaderboardDisplayRows, currentUserId, avgScore])

  // AI Insights — semantic dots: positive (green) vs advisory (amber), never red for coaching tips
  const insights = useMemo(() => {
    const list: Array<{ kind: 'positive' | 'advisory'; bold: string; text: string }> = []
    if (totalSessions < 3) {
      list.push({
        kind: 'advisory',
        bold: `${3 - totalSessions} more sessions`,
        text: 'needed to unlock your full skill profile',
      })
    }
    if (rank > 5 && rank > 0) {
      const xpToTop5 = 500
      list.push({
        kind: 'advisory',
        bold: `#${rank} on leaderboard`,
        text: `Complete ${Math.ceil(xpToTop5 / 75)} more calls to reach top 5`,
      })
    }
    if (streak > 0) {
      list.push({
        kind: 'positive',
        bold: `${streak}-day streak`,
        text: `gives you a ${streak >= 7 ? '2×' : '1.5×'} XP multiplier today`,
      })
    }
    if (avgScore > 0 && avgScore < 60) {
      list.push({
        kind: 'advisory',
        bold: `${Math.round(avgScore)}% avg score`,
        text: 'Focus on objection handling — it pulls your average down',
      })
    }
    if (list.length === 0) {
      list.push({
        kind: 'advisory',
        bold: 'Daily challenge is live',
        text: 'Complete it for bonus XP today',
      })
    }
    return list
  }, [totalSessions, rank, streak, avgScore])

  const dashboardContentReady =
    gamInitialized &&
    !trainingDashPending &&
    !skillRadarLoading &&
    !activityForStreakLoading &&
    leaderboardQueryReady

  return (
    <ProtectedRoute>
      <AppShell>
        {animData && !animDone && (
          <LoginSuccessAnimator data={animData} onDone={onAnimDone} />
        )}

        <div className="sn-dashboard flex min-h-full flex-1 flex-col bg-background not-italic font-sans">
          <div className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col px-8 pt-6 pb-6">
          {/* ── Page header + pills ── */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="min-w-0">
              <h1
                className="font-bold tracking-tight text-[26px] leading-tight"
                style={{ color: 'var(--sn-dash-text-primary, var(--foreground))', fontWeight: 700 }}
              >
                {getWelcomeTitle(displayName)}
              </h1>
              <p className="mt-1 text-sm font-normal leading-snug" style={{ color: 'var(--sn-text-2)' }}>
                Every conversation makes you better.
              </p>
            </div>
            {dashboardContentReady ? (
              <div className="flex shrink-0 items-center gap-2">
                <div
                  className="flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold tabular-nums"
                  style={{
                    borderColor: 'var(--sn-dash-streak-border)',
                    color: 'var(--sn-dash-streak)',
                    background: 'var(--sn-dash-streak-bg)',
                    transition: 'opacity 150ms cubic-bezier(0.4, 0, 0.2, 1)',
                  }}
                >
                  <Flame className="h-4 w-4 shrink-0" aria-hidden />
                  <span>
                    {streak} {streak === 1 ? 'day' : 'days'} streak
                  </span>
                </div>
                <div
                  className="flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold tabular-nums"
                  style={{
                    borderColor: 'var(--sn-dash-gold-border)',
                    color: 'var(--sn-dash-text-xp)',
                    background: 'var(--sn-dash-gold-bg)',
                  }}
                >
                  <Zap className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--sn-dash-text-xp)' }} aria-hidden />
                  {totalXP.toLocaleString()} XP
                </div>
              </div>
            ) : (
              <div className="flex shrink-0 items-center gap-2" aria-hidden>
                <Skeleton className="h-9 w-[132px] rounded-full" />
                <Skeleton className="h-9 w-[100px] rounded-full" />
              </div>
            )}
          </motion.div>

          {dashboardContentReady ? (
          <>
          {/* ── XP progress ── */}
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.05 }}
            className="mt-5"
          >
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold" style={{ color: 'var(--sn-text-2)' }}>
                Level {level} — {levelName}
              </span>
              <span
                className="shrink-0 text-xs font-normal tabular-nums"
                style={{ color: 'var(--sn-dash-text-tertiary, var(--sn-text-3))' }}
              >
                {currentXP.toLocaleString()} / {xpToNext.toLocaleString()} XP to Level {level + 1}
              </span>
            </div>
            <ProgressBar value={xpPercent} height={6} color="var(--sn-red)" squareTrack />
          </motion.div>

          {/* ── Start Training CTA ── */}
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.08 }}
            className="mt-6"
          >
            <button
              type="button"
              onClick={() => router.push('/training')}
              className="group flex min-h-[72px] w-full cursor-pointer items-center gap-4 rounded-[14px] pl-6 pr-6 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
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
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20"
                aria-hidden
              >
                <Play className="h-4 w-4 translate-x-px fill-white text-white" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5 py-3">
                <span className="text-base font-bold leading-tight text-white">Start Training</span>
                <span className="text-[13px] font-normal leading-snug text-white/75">
                  AI Practice or train on real leads
                </span>
              </span>
              <ChevronRight
                className="h-5 w-5 shrink-0 text-white/70 transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </button>
          </motion.div>

          {/* ── Main layout: primary column + sidebar, then compact Recent + Daily ── */}
          <div className="mt-5 flex flex-col gap-3">
          <div className="grid shrink-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
            <div className="flex min-h-0 min-w-0 flex-col gap-4">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="flex shrink-0 flex-col rounded-2xl border border-border bg-card px-6 pt-5 pb-0 shadow-sm"
            >
                <div className="mb-5 flex items-center justify-between">
                  <h3 className="section-label">Performance Overview</h3>
                  <button
                    type="button"
                    onClick={() => router.push('/analytics/skills')}
                    className="dashboard-link inline-flex items-center gap-1"
                  >
                    Skill check →
                  </button>
                </div>
                <div
                  className="mb-5 grid text-center"
                  style={{ gridTemplateColumns: '1fr 1px 1fr 1px 1fr' }}
                >
                  <div className="flex flex-col items-center px-5 pb-4">
                    <p className="text-[28px] font-bold tabular-nums leading-tight text-foreground">{totalSessions}</p>
                    <p className="mt-1 text-xs font-normal" style={{ color: 'var(--sn-text-2)' }}>
                      Sessions
                    </p>
                  </div>
                  <div className="w-px self-stretch bg-border" aria-hidden />
                  <div className="flex flex-col items-center px-5 pb-4">
                    <p className="text-[28px] font-bold tabular-nums leading-tight text-foreground">
                      {avgScore > 0 ? `${Math.round(avgScore)}%` : '—'}
                    </p>
                    <p className="mt-1 text-xs font-normal" style={{ color: 'var(--sn-text-2)' }}>
                      Avg Score
                    </p>
                  </div>
                  <div className="w-px self-stretch bg-border" aria-hidden />
                  <div className="flex flex-col items-center px-5 pb-4">
                    <p className="text-[28px] font-bold tabular-nums leading-tight text-foreground">
                      {rank > 0 ? `#${rank}` : '—'}
                    </p>
                    <p className="mt-1 text-xs font-normal" style={{ color: 'var(--sn-text-2)' }}>
                      Rank
                    </p>
                    {rank > 0 && (
                      <span
                        className="mt-1.5 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          background: 'var(--sn-dash-gold-bg)',
                          borderColor: 'rgba(245, 166, 35, 0.25)',
                          color: 'var(--sn-dash-gold)',
                        }}
                      >
                        Live rank
                      </span>
                    )}
                  </div>
                </div>

                {/* Skill radar + focus area */}
                <div className="grid min-h-0 grid-cols-1 gap-3 px-0 pb-6 md:grid-cols-2 md:items-stretch">
                  <div className="flex min-h-[240px] flex-col rounded-[10px] border border-border bg-muted p-4 md:min-h-[260px]">
                    <p
                      className="mb-3 text-xs font-semibold normal-case tracking-normal"
                      style={{ color: 'var(--sn-text-2)' }}
                    >
                      Skill radar
                    </p>
                    {!skillRadarLoading && callsAnalyzed === 0 ? (
                      <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
                        <p className="text-sm text-muted-foreground mb-3">
                          Complete scored practice calls to unlock your 8-axis skill profile.
                        </p>
                        <button
                          type="button"
                          onClick={() => router.push('/training')}
                          className="text-xs font-semibold px-4 py-2 rounded-lg text-white"
                          style={{ background: 'var(--sn-red)' }}
                        >
                          Start training
                        </button>
                      </div>
                    ) : (
                      <SkillRadar data={skillRadar ?? undefined} loading={skillRadarLoading} compact />
                    )}
                  </div>
                  <div className="flex min-h-[240px] flex-col gap-3 rounded-[10px] border border-border bg-muted p-4 md:min-h-[260px]">
                    <div className="flex items-start gap-2.5">
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border"
                        style={{
                          background: 'var(--sn-dash-brand-subtle)',
                          borderColor: 'var(--sn-dash-brand-border)',
                        }}
                      >
                        <Target className="h-4 w-4" style={{ color: 'var(--sn-red)' }} aria-hidden />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">Focus area</p>
                        <p className="mt-px text-[13px] font-normal" style={{ color: 'var(--sn-text-2)' }}>
                          Current average:{' '}
                          <strong className="font-semibold text-foreground">
                            {skillAverage > 0 ? `${skillAverage}%` : '—'}
                          </strong>
                        </p>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--sn-text-2)' }}>
                      {skillAverage >= 70
                        ? 'Strong baseline — tighten objection handling and closing to reach elite performance.'
                        : skillAverage >= 40
                          ? 'Complete more sessions to improve. Prioritize clarity and active listening on your next call.'
                          : 'Complete more sessions to improve. Your skill profile updates after each scored call.'}
                    </p>
                    <div className="space-y-2.5 border-t border-border pt-1">
                      <DashboardSkillBar label="Confidence" value={avgScore > 0 ? Math.min(100, Math.round(avgScore * 0.95)) : 0} />
                      <DashboardSkillBar label="Objections" value={avgScore > 0 ? Math.min(100, Math.round(avgScore * 0.78)) : 0} />
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Leaderboard — height follows content; no forced min-height (avoids dead space) */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="flex flex-col rounded-2xl border border-border bg-card px-6 py-5 shadow-sm"
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <h3 className="section-label">Leaderboard</h3>
                  <button type="button" onClick={() => router.push('/leaderboard')} className="dashboard-link">
                    Full →
                  </button>
                </div>
                <p className="mb-3.5 text-xs leading-snug" style={{ color: 'var(--sn-text-3)' }}>
                  Top 3 by XP plus your position (up to 4 rows).
                </p>
                <div className="flex flex-col">
                  {!gamInitialized && leaderboardDisplayRows.length === 0 ? (
                    <div className="space-y-2 py-2">
                      {[1, 2, 3].map((i) => (
                        <div
                          key={i}
                          className="-mx-3 flex items-center gap-2.5 rounded-[10px] bg-muted px-3 py-2.5"
                        >
                          <div className="h-8 w-8 shrink-0 rounded-full sn-skeleton" />
                          <div className="h-3 flex-1 rounded sn-skeleton" />
                          <div className="h-3 w-12 shrink-0 rounded sn-skeleton" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    leaderboardDisplayRows.map((p) => {
                      const isYou = Boolean(currentUserId && p.user_id === currentUserId)
                      const isFirst = p.rank === 1
                      return (
                        <div
                          key={`${p.rank}-${p.user_id ?? p.name}`}
                          className="-mx-3 flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 transition-colors hover:bg-muted"
                          style={{
                            border: isFirst
                              ? '1px solid var(--sn-dash-gold-border)'
                              : isYou
                                ? '1px solid var(--sn-dash-brand-border)'
                                : '1px solid transparent',
                            background: isYou ? 'var(--sn-dash-brand-subtle)' : 'transparent',
                          }}
                        >
                          {isFirst ? (
                            <Crown className="h-4 w-4 shrink-0" style={{ color: 'var(--sn-dash-gold)' }} aria-hidden />
                          ) : (
                            <span
                              className="w-7 shrink-0 text-center text-xs font-semibold tabular-nums"
                              style={{ color: 'var(--sn-text-3)' }}
                            >
                              #{p.rank}
                            </span>
                          )}
                          <div
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                            style={{
                              background: isYou
                                ? 'linear-gradient(135deg, var(--sn-dash-brand) 0%, #ff8c69 100%)'
                                : 'hsl(var(--muted))',
                              color: isYou ? '#fff' : 'var(--sn-text-2)',
                              border: !isYou && !isFirst ? '1px solid hsl(var(--border))' : undefined,
                            }}
                          >
                            {initialsFromName(p.name)}
                          </div>
                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                            {p.name}
                            {isYou && (
                              <span
                                className="ml-1.5 inline-flex items-center rounded-full border px-1.5 py-px align-middle text-[10px] font-bold leading-normal"
                                style={{
                                  verticalAlign: 'middle',
                                  background: 'var(--sn-dash-brand-subtle)',
                                  borderColor: 'var(--sn-dash-brand-border)',
                                  color: 'var(--sn-dash-text-brand)',
                                }}
                              >
                                YOU
                              </span>
                            )}
                          </span>
                          <span
                            className="shrink-0 text-[13px] font-semibold tabular-nums text-foreground"
                            style={{ fontVariantNumeric: 'tabular-nums' }}
                          >
                            {p.xp.toLocaleString()} XP
                          </span>
                        </div>
                      )
                    })
                  )}
                  {gamInitialized && leaderboardDisplayRows.length === 0 && (
                    <p className="py-6 text-center text-xs" style={{ color: 'var(--sn-text-3)' }}>
                      No leaderboard data yet. Train to earn XP and appear here.
                    </p>
                  )}
                </div>

                {gamInitialized && leaderboardBoardInsights.length > 0 && (
                  <div className="mt-3 border-t border-border pt-3">
                    <div className="flex items-center gap-2">
                      <Lightbulb className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        How you compare
                      </span>
                    </div>
                    <ul className="mt-2.5 space-y-2.5">
                      {leaderboardBoardInsights.map((line, i) => (
                        <li key={i} className="text-[13px] leading-snug text-muted-foreground">
                          <span className="font-semibold text-foreground">{line.kicker}. </span>
                          {line.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </motion.div>
            </div>

            <aside className="flex min-h-0 min-w-0 flex-col gap-4">
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 }}
                className="min-w-0"
              >
                <CCSDashboardWidget />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.14 }}
              >
                <NBACard />
              </motion.div>

              {/* AI Insights — right column for balance with the wider sidebar */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16 }}
                className="rounded-2xl border border-border bg-card px-5 py-5 shadow-sm"
              >
                <h3 className="section-label mb-3.5">AI Insights</h3>
                <div>
                  {insights.slice(0, 3).map((ins, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2.5 border-b border-border py-2 last:border-b-0 last:pb-0"
                    >
                      <div
                        className="mt-[5px] h-2 w-2 shrink-0 rounded-full"
                        style={{
                          background:
                            ins.kind === 'positive'
                              ? 'var(--sn-dash-insight-positive)'
                              : 'var(--sn-dash-insight-advisory)',
                        }}
                        aria-hidden
                      />
                      <p className="text-[13px] leading-normal" style={{ color: 'var(--sn-text-2)', lineHeight: 1.5 }}>
                        <span className="font-semibold text-foreground">{ins.bold}</span> {ins.text}
                      </p>
                    </div>
                  ))}
                </div>
              </motion.div>

              <div
                className="mt-3 mb-3 cursor-pointer rounded-2xl transition-all hover:ring-1 hover:ring-primary/30 focus-visible:outline focus-visible:ring-2 focus-visible:ring-primary/30 lg:mt-4 lg:mb-4"
                onClick={() => setWeeklyPanelOpen(true)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setWeeklyPanelOpen(true)
                  }
                }}
                aria-label="View your weekly performance report"
              >
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.18 }}
                className="flex flex-col rounded-2xl border border-border bg-card px-[18px] py-5 shadow-sm"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                      type="button"
                      disabled={!canStreakWeekPrev}
                      onClick={(e) => {
                        e.stopPropagation()
                        setStreakWeekOffset((o) => o + 1)
                      }}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-0 bg-muted text-muted-foreground transition-colors hover:bg-muted/80 disabled:pointer-events-none disabled:opacity-25"
                      aria-label="View previous week"
                    >
                      <ChevronLeft className="h-[13px] w-[13px]" strokeWidth={2} aria-hidden />
                    </button>
                    <h3 className="section-label min-w-0 flex-1 truncate text-left">{streakWeekTitle}</h3>
                    <button
                      type="button"
                      disabled={!canStreakWeekNext}
                      onClick={(e) => {
                        e.stopPropagation()
                        setStreakWeekOffset((o) => Math.max(0, o - 1))
                      }}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-0 bg-muted text-muted-foreground transition-colors hover:bg-muted/80 disabled:pointer-events-none disabled:opacity-25"
                      aria-label="View next week"
                    >
                      <ChevronRight className="h-[13px] w-[13px]" strokeWidth={2} aria-hidden />
                    </button>
                  </div>
                  <div
                    className="flex shrink-0 items-center gap-1 text-xs font-semibold"
                    style={{ color: 'var(--sn-dash-streak)' }}
                  >
                    {streakWeekOffset === 0 ? (
                      <>
                        <Flame className="h-4 w-4 shrink-0" aria-hidden />
                        <span className="max-w-[6.5rem] text-right">
                          {streak} {streak === 1 ? 'day' : 'days'} streak
                        </span>
                      </>
                    ) : (
                      <span className="max-w-[6.5rem] text-right" style={{ color: 'var(--sn-text-2)' }}>
                        {streakWeekActiveCount} active {streakWeekActiveCount === 1 ? 'day' : 'days'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mb-3 flex items-start gap-2 rounded-xl border border-border/80 bg-muted/40 px-3 py-2.5">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Week window
                    </p>
                    <p className="text-sm font-medium text-foreground">{streakWeekRangeLabel}</p>
                  </div>
                </div>

                <div className="mb-3 grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-border/60 bg-muted/30 px-2 py-2.5 text-center">
                    <p className="text-xl font-bold tabular-nums leading-none text-foreground">
                      {streakWeekActiveCount}
                    </p>
                    <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Active days
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-muted/30 px-2 py-2.5 text-center">
                    <p className="text-xl font-bold tabular-nums leading-none text-foreground">
                      {streakWeekPracticeStats.sessions}
                    </p>
                    <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Sessions
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-muted/30 px-2 py-2.5 text-center">
                    <p className="text-xl font-bold tabular-nums leading-none text-foreground">
                      {streakWeekPracticeStats.minutes >= 60
                        ? `${(streakWeekPracticeStats.minutes / 60).toFixed(1)}h`
                        : `${streakWeekPracticeStats.minutes}m`}
                    </p>
                    <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Practice
                    </p>
                  </div>
                </div>

                <div className="mb-3 flex gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                  <p className="text-xs leading-relaxed text-muted-foreground">{streakWeekTip}</p>
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {streakWeek.map((day, i) => (
                    <div key={i} className="flex flex-col items-center gap-1.5">
                      <span className="text-[10px] font-medium" style={{ color: 'var(--sn-text-3)' }}>
                        {day.label}
                      </span>
                      <div
                        className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors"
                        style={{
                          background: day.isActive
                            ? 'hsl(var(--primary))'
                            : day.isToday
                              ? 'transparent'
                              : 'hsl(var(--muted))',
                          borderColor: day.isActive
                            ? 'hsl(var(--primary))'
                            : day.isToday && !day.isActive
                              ? 'hsl(var(--primary))'
                              : 'hsl(var(--border))',
                          borderWidth: 1,
                          opacity: day.isFuture && !day.isActive ? 0.65 : 1,
                        }}
                      >
                        {day.isActive ? (
                          <Check className="h-3 w-3 text-white" strokeWidth={2.5} aria-hidden />
                        ) : (
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: 'var(--sn-text-3)', opacity: 0.35 }}
                            aria-hidden
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <p className="mt-3 border-t border-border pt-3 text-center text-[11px] font-medium text-primary">
                  Tap for full weekly intelligence →
                </p>
              </motion.div>
              </div>
            </aside>
          </div>

          {/* Recent + Daily: equal height on large screens */}
          <div className="grid shrink-0 grid-cols-1 gap-3 lg:grid-cols-2 lg:items-stretch lg:gap-4">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22 }}
              className="flex h-full min-h-[240px] max-h-[300px] flex-col rounded-2xl border border-border bg-card px-5 py-4 shadow-sm lg:max-h-[300px]"
            >
              <div className="mb-3 flex shrink-0 items-center justify-between">
                <h3 className="section-label">Recent Sessions</h3>
                <button
                  type="button"
                  onClick={() => router.push('/sessions')}
                  className="dashboard-link"
                >
                  View all →
                </button>
              </div>
              <div className="min-h-0 flex-1">
                {recentSessions.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-8 text-center">
                    <p className="text-sm" style={{ color: 'var(--sn-text-2)' }}>No sessions yet</p>
                    <button onClick={() => router.push('/training')} className="link mt-2 block text-center">Start your first session →</button>
                  </div>
                ) : (
                  <div className="sn-scrollbar-none min-h-0 max-h-[200px] flex-1 space-y-0.5 overflow-y-auto pr-0.5">
                    {recentSessions.map(s => (
                      <DashboardSessionRow key={s.id} session={s} onClick={() => router.push(`/sessions/${s.id}`)} />
                    ))}
                  </div>
                )}
              </div>
            </motion.div>

            <DailyChallengePanel className="h-full min-h-[240px] max-h-[300px] w-full overflow-y-auto sn-scrollbar-none lg:max-h-[300px]" />
          </div>
          </div>
          </>
          ) : (
            <HomeDashboardSkeleton />
          )}
        </div>
        </div>
      </AppShell>
      <WeeklyIntelligencePanel isOpen={weeklyPanelOpen} onClose={() => setWeeklyPanelOpen(false)} />
    </ProtectedRoute>
  )
}
