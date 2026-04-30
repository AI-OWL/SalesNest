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
  BookOpen,
  ArrowRight,
  Layers,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { displayNameFromAuth } from '@/lib/utils/display'
import { useGamificationStore } from '@/store/gamificationStore'
import { api, authFetch } from '@/lib/api/authFetch'
import { IndustryContextBadge } from '@/components/layout/IndustryContextBadge'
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  buildDashboardCoachingBrief,
  getWeakestSkill,
} from '@/features/home/homeDashboardInsights'
import { DASHBOARD_CARD_HEADER_CLASS } from '@/lib/dashboardCardChrome'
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
const MultiSeriesBarBig = dynamic(
  () => import('@/components/ui/multi-series-bar-big'),
  { ssr: false, loading: () => <Skeleton className="h-[620px] w-full rounded-2xl" /> },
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
      <Skeleton className="mt-6 min-h-[200px] w-full rounded-2xl" />
      <div className="mt-5 flex flex-col gap-4">
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,400px)]">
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
          </div>
          <aside className="flex min-w-0 flex-col gap-4">
            <Skeleton className="min-h-[200px] w-full rounded-2xl" />
            <Skeleton className="min-h-[180px] w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
          </aside>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
          <Skeleton className="min-h-[280px] w-full rounded-2xl" />
          <Skeleton className="min-h-[280px] w-full rounded-2xl" />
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
  const { user, role, profile } = useAuthStore()
  const isSalesRep = role === 'salesrep'

  useEffect(() => {
    if (role === 'owner' || role === 'admin') {
      router.replace('/workspace')
    }
  }, [role, router])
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
  const authDisplay = user != null ? displayNameFromAuth(user, profile) : 'there'
  const displayName = authDisplay === 'there' ? user?.email?.split('@')[0] || 'User' : authDisplay

  const organizationLine = useMemo(() => {
    const p = profile as Record<string, unknown> | null | undefined
    const meta = user?.user_metadata as Record<string, unknown> | undefined
    const org =
      (p && typeof p.organization_name === 'string' && p.organization_name.trim()) ||
      (p && typeof p.org_name === 'string' && p.org_name.trim()) ||
      (typeof meta?.organization_name === 'string' && meta.organization_name.trim()) ||
      ''
    const industry =
      (p && typeof p.industry === 'string' && p.industry.trim()) ||
      (typeof meta?.industry === 'string' && meta.industry.trim()) ||
      ''
    if (org && industry) return `${org} · ${industry}`
    if (org) return org
    if (industry) return industry
    return null
  }, [profile, user?.user_metadata])

  const welcomeHeading = displayName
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
  /** Named tier from table only; never duplicate "Level N — Level N" when level > 8. */
  const levelTierName = LEVEL_NAMES[level] ?? null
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

  /** Extra density line for the weekly card — complements the AI tip. */
  const weeklyRhythmSubtitle = useMemo(() => {
    const { sessions, minutes } = streakWeekPracticeStats
    const ad = streakWeekActiveCount
    if (streakWeekOffset !== 0) {
      return 'Historical week — compare rhythm with other weeks using the arrows.'
    }
    if (ad === 0) {
      return 'Even one short scored session can light a day and protect your streak multiplier.'
    }
    const spd = ad > 0 ? sessions / ad : 0
    const mps = sessions > 0 ? Math.round(minutes / sessions) : 0
    return `Density · ~${spd.toFixed(1)} sessions per active day · ~${mps} min per session in this window.`
  }, [streakWeekPracticeStats, streakWeekActiveCount, streakWeekOffset])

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

  const weakestSkill = useMemo(
    () => (callsAnalyzed > 0 && skillRadar?.current ? getWeakestSkill(skillRadar.current) : null),
    [callsAnalyzed, skillRadar],
  )

  const coachingBrief = useMemo(
    () =>
      buildDashboardCoachingBrief({
        callsAnalyzed,
        skillAverage,
        weakest: weakestSkill,
        totalSessions,
        avgScore,
        rank,
        streak,
        recentSessions,
      }),
    [callsAnalyzed, skillAverage, weakestSkill, totalSessions, avgScore, rank, streak, recentSessions],
  )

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

        <div className="sn-dashboard sn-dashboard-readable relative flex min-h-full flex-1 flex-col overflow-x-hidden bg-background not-italic font-sans">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[min(480px,52vh)] bg-gradient-to-b from-primary/8 via-fuchsia-500/5 to-transparent dark:from-primary/18 dark:via-fuchsia-500/10"
            aria-hidden
          />
          <div className="relative mx-auto flex w-full max-w-[min(100%,92rem)] flex-1 flex-col px-4 pb-10 pt-8 sm:px-5 sm:pt-10 md:px-6 lg:px-8">
          {/* ── Page header + pills (hero: org → greeting → AI tag → description; status chips right) ── */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8"
          >
            <div className="min-w-0 max-w-3xl flex-1 space-y-3">
              {organizationLine ? (
                <p className="sn-home-company-line text-balance" style={{ color: 'var(--sn-text-2)' }}>
                  {organizationLine}
                </p>
              ) : null}
              <h1
                className="sn-home-welcome-title text-balance"
                style={{ color: 'var(--sn-dash-text-primary, var(--foreground))' }}
              >
                {welcomeHeading}
              </h1>
              <span className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-primary/35 bg-primary/12 px-3 py-1.5 text-[12px] font-semibold uppercase tracking-wide text-primary sm:text-[13px]">
                <Sparkles className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden />
                AI coaching
              </span>
              <p className="max-w-2xl text-pretty font-normal leading-relaxed" style={{ color: 'var(--sn-text-2)', fontSize: 'clamp(0.9375rem, 0.88rem + 0.2vw, 1.0625rem)' }}>
                Your home base for scored practice, lead intel, and what to do next — we surface leverage so you rehearse
                with intent, not guesswork.
              </p>
            </div>
            {dashboardContentReady ? (
              <div className="flex shrink-0 flex-col items-stretch gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
                <IndustryContextBadge />
                <div
                  className="flex min-h-[40px] items-center gap-2 rounded-full border px-3.5 py-2 text-[14px] font-semibold tabular-nums sm:min-h-[42px] sm:px-4 sm:text-[15px]"
                  style={{
                    borderColor: 'var(--sn-dash-streak-border)',
                    color: 'var(--sn-dash-streak)',
                    background: 'var(--sn-dash-streak-bg)',
                    transition: 'opacity 150ms cubic-bezier(0.4, 0, 0.2, 1)',
                  }}
                >
                  <Flame className="h-4 w-4 shrink-0 sm:h-[18px] sm:w-[18px]" aria-hidden />
                  <span>
                    {streak} {streak === 1 ? 'day' : 'days'} streak
                  </span>
                </div>
                <div
                  className="flex min-h-[40px] items-center gap-2 rounded-full border px-3.5 py-2 text-[14px] font-semibold tabular-nums sm:min-h-[42px] sm:px-4 sm:text-[15px]"
                  style={{
                    borderColor: 'var(--sn-dash-gold-border)',
                    color: 'var(--sn-dash-text-xp)',
                    background: 'var(--sn-dash-gold-bg)',
                  }}
                >
                  <Zap className="h-4 w-4 shrink-0 sm:h-[18px] sm:w-[18px]" style={{ color: 'var(--sn-dash-text-xp)' }} aria-hidden />
                  {totalXP.toLocaleString()} XP
                </div>
              </div>
            ) : (
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center" aria-hidden>
                <Skeleton className="h-10 w-full min-w-[200px] rounded-full sm:w-[148px]" />
                <Skeleton className="h-10 w-[108px] rounded-full" />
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
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="text-xs font-semibold" style={{ color: 'var(--sn-text-2)' }}>
                {levelTierName ? `Level ${level} — ${levelTierName}` : `Level ${level}`}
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

          {/* ── AI coaching command center ── */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.07 }}
            className="mt-6"
          >
            <Card variant="glass" className="overflow-hidden border-border/60 p-0 shadow-elevated">
              <div
                className={`${DASHBOARD_CARD_HEADER_CLASS} flex flex-col gap-4 px-5 py-4 sm:px-6 sm:py-4 md:flex-row md:items-center md:justify-between md:gap-6`}
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <CardTitle className="text-lg leading-snug text-inherit sm:text-xl">
                    Your coaching brief
                  </CardTitle>
                  <CardDescription className="text-base font-semibold text-white/85">
                    {coachingBrief.headline}
                  </CardDescription>
                  <p className="max-w-3xl text-sm leading-relaxed text-white/70">{coachingBrief.subhead}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2 sm:gap-2.5 lg:justify-end">
                  {isSalesRep && (
                  <Button
                    type="button"
                    size="sm"
                    className="rounded-xl gap-1.5 shadow-btn-3d"
                    onClick={() => router.push('/training')}
                  >
                    <Play className="h-4 w-4" />
                    Start training
                  </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-xl border-border/80"
                    onClick={() => router.push('/daily-challenge')}
                  >
                    <BookOpen className="h-4 w-4" />
                    Daily challenge
                  </Button>
                </div>
              </div>
              <CardContent className="space-y-5 px-5 pb-6 pt-5 sm:px-6">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <div className="rounded-xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/12 to-transparent p-4 dark:from-emerald-500/12">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800/90 dark:text-emerald-200/85">
                      Skill health
                    </p>
                    <p className="mt-2 text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {callsAnalyzed > 0 && skillAverage > 0 ? `${skillAverage}%` : '—'}
                    </p>
                    <p className="mt-1.5 text-xs leading-snug text-muted-foreground">
                      {callsAnalyzed > 0 ? 'Composite across eight voice dimensions.' : 'Unlocked after scored calls.'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-500/35 bg-gradient-to-br from-sky-500/12 to-transparent p-4 dark:from-sky-500/12">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-800/90 dark:text-sky-200/85">
                      This week
                    </p>
                    <p className="mt-2 text-3xl font-bold tabular-nums text-sky-700 dark:text-sky-300">
                      {streakWeekPracticeStats.sessions}
                    </p>
                    <p className="mt-1.5 text-xs leading-snug text-muted-foreground">Sessions logged in the streak window.</p>
                  </div>
                  <div className="rounded-xl border border-amber-500/35 bg-gradient-to-br from-amber-500/12 to-transparent p-4 dark:from-amber-500/12 sm:col-span-2 xl:col-span-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900/85 dark:text-amber-200/85">
                      Board position
                    </p>
                    <p className="mt-2 text-3xl font-bold tabular-nums text-amber-700 dark:text-amber-300">
                      {rank > 0 ? `#${rank}` : '—'}
                    </p>
                    <p className="mt-1.5 text-xs leading-snug text-muted-foreground">
                      {rank === 1 ? 'You are leading by XP — defend it with consistency.' : 'XP + score quality move you up.'}
                    </p>
                  </div>
                </div>
                <div>
                  <p className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                    Signals we are watching
                  </p>
                  <ul className="space-y-3">
                    {coachingBrief.bullets.map((ins, i) => (
                      <li key={i} className="flex gap-3 text-[13px] leading-relaxed">
                        <span
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                          style={{
                            background:
                              ins.kind === 'positive'
                                ? 'var(--sn-dash-insight-positive)'
                                : ins.kind === 'advisory'
                                  ? 'var(--sn-dash-insight-advisory)'
                                  : 'hsl(var(--muted-foreground) / 0.55)',
                          }}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1" style={{ color: 'var(--sn-text-2)' }}>
                          <span className="font-semibold text-foreground">{ins.bold}</span> {ins.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                {isSalesRep && (
                <button
                  type="button"
                  onClick={() => router.push('/training')}
                  className="group flex w-full items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/10 px-4 py-3 text-left transition-colors hover:bg-primary/15"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/20">
                      <Play className="h-4 w-4 text-primary" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-foreground">Jump into practice hub</span>
                      <span className="block text-xs text-muted-foreground">
                        Scenarios and drills — one tap away.
                      </span>
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </button>
                )}
              </CardContent>
            </Card>
          </motion.div>

          {isSalesRep ? (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.12 }}
              className="mt-6"
            >
              <MultiSeriesBarBig />
            </motion.div>
          ) : null}

          {/* ── Main layout: primary column + sidebar, then leaderboard + weekly, then Recent + Daily ── */}
          <div className="mt-6 flex flex-col gap-5">
          <div className="grid shrink-0 grid-cols-1 items-stretch gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,400px)]">
            <div className="flex h-full min-h-0 min-w-0 flex-col gap-5">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card/90 pb-0 pt-0 shadow-elevated backdrop-blur-sm"
            >
                <div
                  className={`${DASHBOARD_CARD_HEADER_CLASS} flex items-center justify-between px-6 py-3.5`}
                >
                  <h3 className="section-label mb-0 text-muted-foreground">Performance Overview</h3>
                  <button
                    type="button"
                    onClick={() => router.push('/analytics/skills')}
                    className="dashboard-link inline-flex items-center gap-1"
                  >
                    Skill check →
                  </button>
                </div>
                <div
                  className="mb-5 grid text-center px-6 pt-5"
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

                {/* Skill radar + focus area — grows so the card fills the row beside the taller right column */}
                <div className="flex min-h-0 flex-1 flex-col px-6 pb-6">
                <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-2 md:items-stretch">
                  <div className="flex min-h-[240px] flex-1 flex-col rounded-[10px] border border-border bg-muted p-4 md:min-h-[260px]">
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
                        {isSalesRep ? (
                        <button
                          type="button"
                          onClick={() => router.push('/training')}
                          className="text-xs font-semibold px-4 py-2 rounded-lg text-white"
                          style={{ background: 'var(--sn-red)' }}
                        >
                          Start training
                        </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => router.push('/sessions')}
                            className="text-xs font-semibold px-4 py-2 rounded-lg border border-border text-foreground hover:bg-muted"
                          >
                            View sessions
                          </button>
                        )}
                      </div>
                    ) : (
                      <SkillRadar data={skillRadar ?? undefined} loading={skillRadarLoading} compact />
                    )}
                  </div>
                  <div className="flex min-h-[240px] flex-1 flex-col gap-3 rounded-[10px] border border-border bg-muted p-4 md:min-h-[260px]">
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
                      {callsAnalyzed === 0
                        ? 'Run a scored session — we will highlight the weakest axis here and sync bars to live radar data.'
                        : weakestSkill && weakestSkill.value < 50
                          ? `${weakestSkill.label} is your lowest signal (~${weakestSkill.value}%) — give it one deliberate drill before moving on.`
                          : skillAverage >= 70
                            ? 'Strong baseline — tighten objection handling and closing to reach elite performance.'
                            : skillAverage >= 40
                              ? 'Keep logging reps. Prioritize clarity and listening on the next call, then re-check the radar.'
                              : 'Your profile updates after each scored call — short sessions beat occasional marathons.'}
                    </p>
                    <div className="space-y-2.5 pt-1">
                      <DashboardSkillBar
                        label="Confidence"
                        value={
                          callsAnalyzed > 0 ? Math.round(skillRadar?.current?.confidence ?? 0) : 0
                        }
                      />
                      <DashboardSkillBar
                        label="Objections"
                        value={
                          callsAnalyzed > 0
                            ? Math.round(skillRadar?.current?.objection_handling ?? 0)
                            : 0
                        }
                      />
                    </div>
                  </div>
                </div>
                </div>
              </motion.div>
            </div>

            <aside className="flex min-h-0 min-w-0 flex-col gap-4 lg:h-full">
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 }}
                className="min-w-0"
              >
                <CCSDashboardWidget />
              </motion.div>

              {isSalesRep && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.13 }}
                className="min-w-0"
              >
                <div className="overflow-hidden rounded-2xl border border-violet-500/30 bg-gradient-to-b from-violet-500/[0.08] via-card/90 to-card/95 shadow-sm backdrop-blur-sm">
                  <div
                    className={`${DASHBOARD_CARD_HEADER_CLASS} flex items-center gap-3 px-4 py-3.5 sm:px-5`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10">
                      <Layers className="h-4 w-4 text-violet-200" aria-hidden />
                    </div>
                    <p className="section-label mb-0">Training Hub</p>
                  </div>
                  <div className="p-4 pt-4 sm:px-5">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Pick a scenario or industry track, then let scores feed the radar above — same engine as live
                    practice.
                  </p>
                  <ul className="mt-4 space-y-0.5 pt-1">
                    {[
                      {
                        label: 'Browse scenarios & paths',
                        hint: 'Roleplay & drills',
                        href: '/training',
                      },
                      {
                        label: 'Skill check report',
                        hint: '8-axis breakdown',
                        href: '/analytics/skills',
                      },
                      {
                        label: 'Daily challenge',
                        hint: 'Bonus XP',
                        href: '/daily-challenge',
                      },
                    ].map((row) => (
                      <li key={row.href}>
                        <button
                          type="button"
                          onClick={() => router.push(row.href)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-2 text-left transition-colors hover:bg-violet-500/10"
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-foreground">{row.label}</span>
                            <span className="block text-[11px] text-muted-foreground">{row.hint}</span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-300/80" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                  </div>
                </div>
              </motion.div>
              )}

              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.14 }}
              >
                <NBACard />
              </motion.div>
            </aside>
          </div>

          {/* Leaderboard + weekly rhythm — social proof next to habit loop */}
          <div className="grid shrink-0 grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.18 }}
              className="flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card/90 shadow-elevated backdrop-blur-sm"
            >
              <div
                className={`${DASHBOARD_CARD_HEADER_CLASS} flex items-center justify-between px-6 py-3.5`}
              >
                <h3 className="section-label mb-0 text-muted-foreground">Leaderboard</h3>
                <button type="button" onClick={() => router.push('/leaderboard')} className="dashboard-link">
                  Full →
                </button>
              </div>
              <p className="mb-3.5 px-6 pt-4 text-xs leading-snug" style={{ color: 'var(--sn-text-3)' }}>
                Top 3 by XP plus your position (up to 4 rows).
              </p>
              <div className="flex flex-col gap-0.5 px-6 pb-5">
                {!gamInitialized && leaderboardDisplayRows.length === 0 ? (
                  <div className="space-y-2 py-2">
                    {[1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="flex items-center gap-2.5 rounded-[10px] bg-muted px-3 py-2.5"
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
                        className="flex items-center gap-2.5 rounded-[10px] px-2 py-2.5 transition-colors hover:bg-muted"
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
                <div className="mt-3 px-6 pb-5 pt-2">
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

            <div
              className="cursor-pointer rounded-2xl transition-all hover:ring-1 hover:ring-primary/30 focus-visible:outline focus-visible:ring-2 focus-visible:ring-primary/30"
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
                transition={{ delay: 0.2 }}
                className="flex h-full min-h-[300px] flex-col overflow-hidden rounded-2xl border border-cyan-500/20 bg-card/90 shadow-elevated backdrop-blur-sm"
              >
                <div
                  className={`${DASHBOARD_CARD_HEADER_CLASS} mb-0 flex items-center justify-between gap-2 px-[18px] py-3.5`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                      type="button"
                      disabled={!canStreakWeekPrev}
                      onClick={(e) => {
                        e.stopPropagation()
                        setStreakWeekOffset((o) => o + 1)
                      }}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/80 text-muted-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-25"
                      aria-label="View previous week"
                    >
                      <ChevronLeft className="h-[13px] w-[13px]" strokeWidth={2} aria-hidden />
                    </button>
                    <h3 className="section-label min-w-0 flex-1 truncate text-left">
                      {streakWeekTitle}
                    </h3>
                    <button
                      type="button"
                      disabled={!canStreakWeekNext}
                      onClick={(e) => {
                        e.stopPropagation()
                        setStreakWeekOffset((o) => Math.max(0, o - 1))
                      }}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/80 text-muted-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-25"
                      aria-label="View next week"
                    >
                      <ChevronRight className="h-[13px] w-[13px]" strokeWidth={2} aria-hidden />
                    </button>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-amber-100">
                    {streakWeekOffset === 0 ? (
                      <>
                        <Flame className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden />
                        <span className="max-w-[6.5rem] text-right tabular-nums">
                          {streak}d streak
                        </span>
                      </>
                    ) : (
                      <span className="max-w-[6.5rem] text-right tabular-nums text-white/70">
                        {streakWeekActiveCount} active
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-1 flex-col space-y-3 bg-gradient-to-b from-slate-50/95 via-card to-card px-[18px] pb-5 pt-4 dark:from-slate-950/50 dark:via-card/95 dark:to-card/90">
                <div className="flex items-start gap-2.5 rounded-xl border border-cyan-600/25 bg-gradient-to-br from-cyan-500/12 to-transparent px-3 py-2.5 dark:border-cyan-500/30 dark:from-cyan-500/15">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-cyan-800/90 dark:text-cyan-200/80">
                      Week window
                    </p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-cyan-50">{streakWeekRangeLabel}</p>
                    {streakWeekOffset === 0 && daysLeftThisWeek != null && daysLeftThisWeek > 0 && (
                      <p className="mt-1 text-[11px] text-cyan-800/80 dark:text-cyan-200/70">
                        {daysLeftThisWeek} day{daysLeftThisWeek === 1 ? '' : 's'} left in this week
                      </p>
                    )}
                  </div>
                </div>

                <div className="mb-3 grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-emerald-500/35 bg-gradient-to-br from-emerald-500/12 to-transparent px-2 py-2.5 text-center dark:from-emerald-500/15">
                    <p className="text-xl font-bold tabular-nums leading-none text-emerald-700 dark:text-emerald-300">
                      {streakWeekActiveCount}
                    </p>
                    <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-800/85 dark:text-emerald-200/80">
                      Active days
                    </p>
                    <p className="mt-1.5 text-[10px] leading-tight text-muted-foreground">Habit ring</p>
                  </div>
                  <div className="rounded-lg border border-sky-500/35 bg-gradient-to-br from-sky-500/12 to-transparent px-2 py-2.5 text-center dark:from-sky-500/15">
                    <p className="text-xl font-bold tabular-nums leading-none text-sky-700 dark:text-sky-300">
                      {streakWeekPracticeStats.sessions}
                    </p>
                    <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-sky-800/85 dark:text-sky-200/85">
                      Sessions
                    </p>
                    <p className="mt-1.5 text-[10px] leading-tight text-muted-foreground">Volume</p>
                  </div>
                  <div className="rounded-lg border border-violet-500/35 bg-gradient-to-br from-violet-500/12 to-transparent px-2 py-2.5 text-center dark:from-violet-500/15">
                    <p className="text-xl font-bold tabular-nums leading-none text-violet-700 dark:text-violet-300">
                      {streakWeekPracticeStats.minutes >= 60
                        ? `${(streakWeekPracticeStats.minutes / 60).toFixed(1)}h`
                        : `${streakWeekPracticeStats.minutes}m`}
                    </p>
                    <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-violet-800/85 dark:text-violet-200/85">
                      Practice
                    </p>
                    <p className="mt-1.5 text-[10px] leading-tight text-muted-foreground">Time in reps</p>
                  </div>
                </div>

                <div className="mb-3 space-y-2 rounded-xl border border-fuchsia-500/25 bg-gradient-to-br from-fuchsia-500/8 via-primary/[0.03] to-transparent px-3 py-2.5 dark:border-fuchsia-500/30 dark:from-fuchsia-500/10 dark:via-primary/5">
                  <div className="flex gap-2">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-fuchsia-600 dark:text-fuchsia-400" aria-hidden />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-fuchsia-900/90 dark:text-fuchsia-200/90">
                        AI rhythm note
                      </p>
                      <p className="text-xs leading-relaxed text-muted-foreground">{streakWeekTip}</p>
                    </div>
                  </div>
                  <p className="pt-2 text-[11px] leading-relaxed text-muted-foreground/95">
                    {weeklyRhythmSubtitle}
                  </p>
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {streakWeek.map((day, i) => (
                    <div key={i} className="flex flex-col items-center gap-1.5">
                      <span
                        className={
                          day.isActive
                            ? 'text-[10px] font-semibold text-emerald-700 dark:text-emerald-300'
                            : 'text-[10px] font-medium text-muted-foreground'
                        }
                      >
                        {day.label}
                      </span>
                      <div
                        className={[
                          'flex h-8 w-8 items-center justify-center rounded-full border transition-all',
                          day.isActive
                            ? 'border-emerald-400 bg-emerald-500 shadow-[0_0_14px_rgba(16,185,129,0.35)]'
                            : day.isToday && !day.isActive
                              ? 'border-amber-400 bg-transparent shadow-[0_0_0_2px_rgba(251,191,36,0.35)]'
                              : 'border-border/80 bg-muted/50',
                          day.isFuture && !day.isActive ? 'opacity-55' : '',
                        ].join(' ')}
                      >
                        {day.isActive ? (
                          <Check className="h-3 w-3 text-white" strokeWidth={2.5} aria-hidden />
                        ) : (
                          <span
                            className="h-1.5 w-1.5 rounded-full bg-muted-foreground/35"
                            aria-hidden
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <p className="mt-auto pt-3 text-center text-[11px] font-semibold text-cyan-700 transition-colors hover:text-cyan-600 dark:text-cyan-400 dark:hover:text-cyan-300">
                  Tap for full weekly intelligence →
                </p>
                </div>
              </motion.div>
            </div>
          </div>

          {/* Recent + Daily: equal height on large screens */}
          <div className="grid shrink-0 grid-cols-1 gap-3 lg:grid-cols-2 lg:items-stretch lg:gap-4">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22 }}
              className="flex h-full min-h-[240px] max-h-[300px] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:max-h-[300px]"
            >
              <div
                className={`${DASHBOARD_CARD_HEADER_CLASS} flex shrink-0 items-center justify-between px-5 py-3.5`}
              >
                <h3 className="section-label mb-0 text-muted-foreground">Recent Sessions</h3>
                <button
                  type="button"
                  onClick={() => router.push('/sessions')}
                  className="dashboard-link"
                >
                  View all →
                </button>
              </div>
              <div className="min-h-0 flex-1 px-5 pb-4 pt-3">
                {recentSessions.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-8 text-center">
                    <p className="text-sm" style={{ color: 'var(--sn-text-2)' }}>No sessions yet</p>
                    <button
                      onClick={() => router.push(isSalesRep ? '/training' : '/sessions')}
                      className="link mt-2 block text-center"
                    >
                      {isSalesRep ? 'Start your first session →' : 'View sessions →'}
                    </button>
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
