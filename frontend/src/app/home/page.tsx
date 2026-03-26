'use client'

import { useEffect, useState, useRef, useMemo } from 'react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { Flame, Trophy, Zap, Award, ChevronRight, ChevronLeft, Play, Check, Target, TrendingUp, Crown, Star } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
import { authFetch } from '@/lib/api/authFetch'
import { getTrainingDashboard } from '@/features/training/api'
import {
  trainingDashboardQueryKey,
  TRAINING_DASHBOARD_STALE_MS,
} from '@/features/training/dashboardQuery'
import { queryGc, queryStale } from '@/lib/reactQuery/queryDefaults'
import { LoginSuccessAnimator, useLoginAnimation } from '@/components/auth/LoginSuccessAnimator'
import { ProgressBar } from '@/components/ui/ProgressBar'
import dynamic from 'next/dynamic'
import { motion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import { DoorOpen, Plus } from 'lucide-react'
import type { SkillRadarData } from '@/components/analytics/SkillRadar'
import { type ActivityData, type UserActivityResponse } from '@/features/gamification/api'

const CCSDashboardWidget = dynamic(
  () =>
    import('@/components/confidence/CCSDashboardWidget').then((m) => ({
      default: m.CCSDashboardWidget,
    })),
  { loading: () => <div className="rounded-xl border p-5 h-[180px] sn-skeleton" /> }
)

const NBACard = dynamic(
  () =>
    import('@/components/confidence/NBACard').then((m) => ({
      default: m.NBACard,
    })),
  { loading: () => <div className="rounded-xl border p-5 h-[160px] sn-skeleton" /> }
)

const DailyChallengePanel = dynamic(
  () =>
    import('@/components/dashboard/DailyChallengePanel').then((m) => ({
      default: m.DailyChallengePanel,
    })),
  { loading: () => <div className="rounded-xl border p-5 h-[220px] sn-skeleton" /> }
)

const SkillRadar = dynamic(
  () =>
    import('@/components/analytics/SkillRadar').then((m) => ({
      default: m.SkillRadar,
    })),
  { loading: () => <div className="h-[200px] w-full sn-skeleton rounded-xl" /> }
)

// ── Meeting Rooms quick-access dashboard widget ───────────────────────────────

const DASHBOARD_FETCH_MS = 10_000

function MeetingRoomsWidget({ enabled }: { enabled: boolean }) {
  const router = useRouter()
  const { user } = useAuthStore()
  const { data: meetings = [] } = useQuery<{ id: string; name: string; company_name: string | null; deal_stage: string; meeting_date: string | null; stakeholder_count: number }[]>({
    queryKey: ['meetings-widget', user?.id],
    queryFn: async ({ signal }): Promise<{ id: string; name: string; company_name: string | null; deal_stage: string; meeting_date: string | null; stakeholder_count: number }[]> => {
      const r = await authFetch<{ id: string; name: string; company_name: string | null; deal_stage: string; meeting_date: string | null; stakeholder_count: number }[]>(
        '/api/meetings?status=prep',
        { signal: AbortSignal.any([signal, AbortSignal.timeout(DASHBOARD_FETCH_MS)]) }
      )
      return r.data ?? []
    },
    staleTime: queryStale.liveList,
    gcTime: queryGc.default,
    enabled: Boolean(user) && enabled,
    retry: false,
    refetchOnWindowFocus: false,
  })

  const upcoming = meetings.slice(0, 2)

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.28 }}
      className="rounded-xl border p-5"
      style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <DoorOpen className="w-4 h-4 text-primary" />
          <h3 className="section-label">Meeting Rooms</h3>
        </div>
        <button onClick={() => router.push('/meetings')} className="link text-[11px]">All →</button>
      </div>

      {upcoming.length === 0 ? (
        <button
          onClick={() => router.push('/meetings/new')}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-lg border-2 border-dashed text-xs font-semibold text-muted-foreground hover:text-foreground hover:border-[var(--sn-red)] transition-all"
          style={{ borderColor: 'var(--sn-border)' }}
        >
          <Plus className="w-3.5 h-3.5" /> Prep your next meeting
        </button>
      ) : (
        <div className="space-y-2">
          {upcoming.map(m => (
            <button
              key={m.id}
              onClick={() => router.push(`/meetings/${m.id}`)}
              className="w-full flex items-center gap-3 p-2.5 rounded-lg text-left hover:bg-[var(--sn-bg-elevated)] transition-colors"
            >
              <div className="w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                style={{ background: 'var(--sn-red)' }}>
                {m.name[0]}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold text-foreground truncate">{m.name}</div>
                {m.company_name && <div className="text-[10px] text-muted-foreground truncate">{m.company_name}</div>}
              </div>
              <div className="text-[10px] text-muted-foreground shrink-0">{m.stakeholder_count} ppl</div>
            </button>
          ))}
        </div>
      )}
    </motion.div>
  )
}

// ── Level names ──────────────────────────────────────────────────────────────
const LEVEL_NAMES: Record<number, string> = {
  1: 'Starter', 2: 'Prospector', 3: 'Qualifier', 4: 'Sales Specialist',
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

function scoreColor(score: number | null): string {
  if (score === null) return 'var(--sn-text-3)'
  if (score >= 75) return 'var(--sn-green)'
  if (score >= 50) return 'var(--sn-gold)'
  return 'var(--sn-red)'
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds < 60) return '< 1m'
  const m = Math.floor(seconds / 60)
  return `${m}m`
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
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

// ── Session row (compact) ────────────────────────────────────────────────────
interface SessionItem {
  id: string
  name: string
  company: string
  score: number | null
  xpEarned: number
  date: string
  duration: number
}

function mapTrainingSessionToSessionItem(s: Record<string, unknown>): SessionItem {
  const rawScore =
    (typeof s.overall_score === 'number' ? s.overall_score : null) ??
    (typeof s.score === 'number' ? s.score : null)
  const leadName = typeof s.lead_display_name === 'string' ? s.lead_display_name.trim() : ''
  const hasLead = Boolean(s.lead_id)
  const name = leadName || (hasLead ? 'Lead session' : 'AI Practice')
  const companyRaw = typeof s.lead_company_name === 'string' ? s.lead_company_name.trim() : ''
  const company = companyRaw || (hasLead ? '—' : 'AI Practice')
  const id = String(s.session_id ?? s.id ?? '')
  const date = String(s.created_at ?? s.started_at ?? '')
  const duration = Number(s.duration_seconds ?? s.duration ?? 0) || 0
  return {
    id,
    name,
    company,
    score: rawScore != null && rawScore > 0 ? Math.round(rawScore) : null,
    xpEarned: rawScore ? Math.min(150, Math.round(rawScore * 0.75)) : 0,
    date,
    duration,
  }
}

function SessionRow({ session, onClick }: { session: SessionItem; onClick: () => void }) {
  const initials = session.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
  const isUnscored = session.score === null || session.score === 0
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 rounded-xl p-3 text-left transition-all duration-150 group"
      style={{ background: 'transparent' }}
      onMouseOver={e => (e.currentTarget.style.background = 'var(--sn-bg-elevated)')}
      onMouseOut={e => (e.currentTarget.style.background = 'transparent')}
    >
      <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 text-white"
        style={{ background: 'var(--sn-red)' }}>
        {initials || '?'}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground truncate">{session.name}</p>
        <p className="text-[11px] truncate" style={{ color: 'var(--sn-text-3)' }}>
          {session.company} · {formatDate(session.date)} · {formatDuration(session.duration)}
        </p>
      </div>
      <div className="text-right flex-shrink-0">
        {isUnscored ? (
          <p className="text-xs font-medium" style={{ color: 'var(--sn-text-3)' }}>Unscored</p>
        ) : (
          <p className="text-sm font-bold" style={{ color: scoreColor(session.score) }}>
            {session.score}%
          </p>
        )}
        <p className="text-[10px] font-semibold mt-0.5" style={{ color: 'var(--sn-gold)' }}>
          +{session.xpEarned} XP
        </p>
      </div>
    </button>
  )
}

// ── Skill bar ────────────────────────────────────────────────────────────────
function SkillBar({ label, value }: { label: string; value: number }) {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const id = setTimeout(() => setWidth(value), 100)
    return () => clearTimeout(id)
  }, [value])
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs w-28 flex-shrink-0" style={{ color: 'var(--sn-text-2)' }}>{label}</span>
      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--sn-bg-elevated)' }}>
        <div className="h-full rounded-full transition-all duration-700"
          style={{ width: `${width}%`, background: 'var(--sn-red)' }} />
      </div>
      <span className="text-xs w-8 text-right font-medium text-foreground">{value}%</span>
    </div>
  )
}

// ── Main dashboard ────────────────────────────────────────────────────────────
export default function Home() {
  const router = useRouter()
  const { user } = useAuthStore()
  const { summary, achievements: gamAchievements, loading: gamLoading } = useGamificationStore()
  const { animData, animDone, onDone: onAnimDone } = useLoginAnimation(user, summary)

  const [streakWeekOffset, setStreakWeekOffset] = useState(0)
  const [insightsReady, setInsightsReady] = useState(false)
  const [widgetsReady, setWidgetsReady] = useState(false)

  useEffect(() => {
    const insightsTimer = window.setTimeout(() => setInsightsReady(true), 650)
    const widgetsTimer = window.setTimeout(() => setWidgetsReady(true), 1700)
    return () => {
      window.clearTimeout(insightsTimer)
      window.clearTimeout(widgetsTimer)
    }
  }, [])

  const { data: activityForStreak, isLoading: activityForStreakLoading, isError: activityForStreakError } = useQuery({
    queryKey: ['gamification-activity', 'home-streak-widget'],
    queryFn: async ({ signal }) => {
      const r = await authFetch<UserActivityResponse>(`/api/gamification/activity?days=120`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(DASHBOARD_FETCH_MS)]),
      })
      if (r.error || !r.data) throw new Error(r.error || 'activity')
      return r.data
    },
    staleTime: queryStale.reference,
    gcTime: queryGc.default,
    enabled: !!user && insightsReady,
    retry: false,
    refetchOnWindowFocus: false,
  })

  const { data: skillRadar, isLoading: skillRadarLoading } = useQuery<SkillRadarData | null>({
    queryKey: ['skill-radar', 'home'],
    queryFn: async ({ signal }) => {
      const r = await authFetch<SkillRadarData>('/api/analytics/skill-radar', {
        signal: AbortSignal.any([signal, AbortSignal.timeout(DASHBOARD_FETCH_MS)]),
      })
      if (r.error || !r.data) return null
      return r.data
    },
    staleTime: queryStale.reference,
    gcTime: queryGc.default,
    enabled: Boolean(user) && insightsReady,
    retry: false,
    refetchOnWindowFocus: false,
  })

  const { data: dashboard, isPending: dashboardLoading } = useQuery({
    queryKey: trainingDashboardQueryKey(user?.id),
    queryFn: async ({ signal }) =>
      getTrainingDashboard(AbortSignal.any([signal, AbortSignal.timeout(DASHBOARD_FETCH_MS)])),
    staleTime: TRAINING_DASHBOARD_STALE_MS,
    gcTime: queryGc.default,
    enabled: Boolean(user),
    refetchOnWindowFocus: false,
    retry: false,
  })

  useEffect(() => {
    if (!dashboard?.gamification) return
    useGamificationStore.getState().mergeSummaryFromDashboard(dashboard.gamification)
  }, [dashboard?.gamification])

  const recentSessions = useMemo(() => {
    const rows = dashboard?.recent_sessions
    if (!rows?.length) return []
    return rows.slice(0, 3).map(mapTrainingSessionToSessionItem)
  }, [dashboard?.recent_sessions])

  const leaderboardTop = useMemo(() => {
    const rows = dashboard?.leaderboard_top
    if (!rows?.length) return []
    return rows.slice(0, 3).map((e) => ({
      name: e.name || String(e.user_id ?? 'User'),
      xp: e.xp_total ?? 0,
      rank: e.rank ?? 1,
    }))
  }, [dashboard?.leaderboard_top])

  const sessionsLoading = dashboardLoading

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

  const gamStatsReady = summary != null
  const level = summary?.level ?? 1
  const levelName = LEVEL_NAMES[level] ?? `Level ${level}`
  const xpPercent = xpToNext > 0 ? (currentXP / xpToNext) * 100 : 0

  const sessionsStatDisplay: string | number = gamStatsReady ? totalSessions : '—'
  const avgStatDisplay: string =
    !gamStatsReady ? '—' : avgScore > 0 ? `${Math.round(avgScore)}%` : '—'
  const rankStatDisplay: string = !gamStatsReady ? '—' : rank > 0 ? `#${rank}` : '—'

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

  const earnedAchievements = gamAchievements.filter((a: any) => a.earned).slice(0, 4)
  const lockedCount = gamAchievements.filter((a: any) => !a.earned).length

  const activityByDate = useMemo(() => {
    const map = new Map<string, ActivityData>()
    activityForStreak?.activities?.forEach((a) => map.set(a.date, a))
    return map
  }, [activityForStreak?.activities])

  const viewMonday = new Date(thisWeekMonday)
  viewMonday.setDate(viewMonday.getDate() - streakWeekOffset * 7)
  const todayDow = todayStart.getDay()
  const todayIdx = todayDow === 0 ? 6 : todayDow - 1
  const streakWeek = DAY_LABELS.map((label, i) => {
    const cellDate = new Date(viewMonday)
    cellDate.setDate(cellDate.getDate() + i)
    const key = localDateKey(cellDate)
    const act = activityByDate.get(key)
    let isActive = (act?.level ?? 0) > 0
    const useStreakFallback =
      streakWeekOffset === 0 &&
      (activityForStreakLoading || activityForStreakError || activityForStreak === undefined)
    if (useStreakFallback) {
      const daysBack = todayIdx - i
      isActive = daysBack >= 0 && daysBack < streak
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

  // AI Insights
  const insights: Array<{ color: string; bold: string; text: string }> = []
  if (totalSessions < 3) {
    insights.push({ color: 'var(--sn-blue)', bold: `${3 - totalSessions} more sessions`, text: 'needed to unlock your full skill profile' })
  }
  if (rank > 5 && rank > 0) {
    const xpToTop5 = 500
    insights.push({ color: 'var(--sn-gold)', bold: `#${rank} on leaderboard`, text: `Complete ${Math.ceil(xpToTop5 / 75)} more calls to reach top 5` })
  }
  if (streak > 0) {
    insights.push({ color: 'var(--sn-green)', bold: `${streak}-day streak`, text: `gives you a ${streak >= 7 ? '2×' : '1.5×'} XP multiplier today` })
  }
  if (avgScore > 0 && avgScore < 60) {
    insights.push({ color: 'var(--sn-red)', bold: `${Math.round(avgScore)}% avg score`, text: 'Focus on objection handling — it pulls your average down' })
  }
  if (insights.length === 0) {
    insights.push({ color: 'var(--sn-blue)', bold: 'Daily challenge is live', text: `Complete it for bonus XP today` })
  }

  return (
    <ProtectedRoute>
      <AppShell>
        {animData && !animDone && (
          <LoginSuccessAnimator data={animData} onDone={onAnimDone} />
        )}

        <div className="p-6 max-w-6xl mx-auto space-y-6 pb-10">

          {/* ── TOPBAR ── */}
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex items-start justify-between gap-4 flex-wrap"
          >
            <div>
              <h1 className="text-2xl font-bold text-foreground tracking-tight">
                {getWelcomeTitle(displayName)}
              </h1>
              <p className="text-sm mt-0.5" style={{ color: 'var(--sn-text-2)' }}>
                Every conversation makes you better.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-semibold"
                style={{ borderColor: 'rgba(229,57,53,0.3)', color: 'var(--sn-red)', background: 'var(--sn-red-soft)' }}>
                <Flame className="w-3.5 h-3.5" />
                {gamStatsReady ? streak : gamLoading ? '…' : '—'}
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-semibold"
                style={{ borderColor: 'rgba(245,158,11,0.3)', color: 'var(--sn-gold)', background: 'var(--sn-gold-soft)' }}>
                <Zap className="w-3.5 h-3.5" />
                {gamStatsReady ? `${totalXP.toLocaleString()} XP` : gamLoading ? '…' : '—'}
              </div>
            </div>
          </motion.div>

          {/* ── LEVEL PROGRESS ── */}
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.05 }}
            className="space-y-1.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">
                {gamStatsReady
                  ? <>Level {level} — {levelName}</>
                  : gamLoading
                    ? <span className="text-muted-foreground">Loading your level…</span>
                    : <span className="text-muted-foreground">Level —</span>}
              </span>
              <span style={{ color: 'var(--sn-text-2)' }}>
                {gamStatsReady
                  ? <>{currentXP.toLocaleString()} / {xpToNext.toLocaleString()} XP to Level {level + 1}</>
                  : '—'}
              </span>
            </div>
            <ProgressBar value={gamStatsReady ? xpPercent : 0} height={7} color="var(--sn-red)" />
          </motion.div>

          {/* ── START TRAINING CTA ── */}
          <motion.button
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.1 }}
            onClick={() => router.push('/training')}
            className="w-full flex items-center justify-between gap-4 rounded-xl p-5 text-left group transition-all duration-150"
            style={{ background: 'var(--sn-red)' }}
            onMouseOver={e => (e.currentTarget.style.background = 'var(--sn-red-hover)')}
            onMouseOut={e => (e.currentTarget.style.background = 'var(--sn-red)')}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
          >
            <div className="flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.18)' }}>
                <Play className="w-5 h-5 text-white fill-white" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Start Training</h2>
                <p className="text-sm text-white/70">Preset scenarios or train on real leads</p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-white/60 group-hover:text-white transition-all group-hover:translate-x-0.5" />
          </motion.button>

          {/* ── TWO COLUMN LAYOUT ──
              Left column stretches to match right (items-stretch). Leaderboard under AI Insights
              uses flex-1 so its bottom aligns with Meeting Rooms on the right. */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 lg:items-stretch">

            {/* LEFT COLUMN */}
            <div className="flex flex-col gap-5 min-h-0 lg:h-full">

              {/* Performance overview + skill radar (spider chart) */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="rounded-xl border p-5 space-y-4"
                style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
              >
                <div className="flex items-center justify-between">
                  <h3 className="section-label">Performance Overview</h3>
                  <button onClick={() => router.push('/analytics/skills')} className="link text-[11px]">
                    Skill check →
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center pb-4 border-b" style={{ borderColor: 'var(--sn-border)' }}>
                  {[
                    { label: 'Sessions', value: sessionsStatDisplay, color: 'var(--sn-text-1)' },
                    {
                      label: 'Avg Score',
                      value: avgStatDisplay,
                      color:
                        !gamStatsReady || avgScore <= 0
                          ? 'var(--sn-text-3)'
                          : avgScore > 75
                            ? 'var(--sn-green)'
                            : avgScore > 50
                              ? 'var(--sn-gold)'
                              : 'var(--sn-text-3)',
                    },
                    { label: 'Rank', value: rankStatDisplay, color: 'var(--sn-gold)' },
                  ].map(({ label, value, color }) => (
                    <div key={label}>
                      <p className="text-xl font-bold" style={{ color }}>{value}</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--sn-text-2)' }}>{label}</p>
                    </div>
                  ))}
                </div>

                {/* Skill radar + focus area */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
                  <div className="rounded-xl border p-4" style={{ background: 'var(--sn-bg-elevated)', borderColor: 'var(--sn-border)' }}>
                    <p className="text-xs font-semibold text-foreground mb-2">Skill radar</p>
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
                  <div
                    className="rounded-xl border p-4 flex flex-col gap-3"
                    style={{ background: 'var(--sn-bg-elevated)', borderColor: 'var(--sn-border)' }}
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: 'rgba(229,57,53,0.12)' }}>
                        <Target className="w-4 h-4" style={{ color: 'var(--sn-red)' }} />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-foreground">Focus area</p>
                        <p className="text-[11px] text-muted-foreground">
                          Current average:{' '}
                          <span className="font-bold text-foreground">{skillAverage > 0 ? `${skillAverage}%` : '—'}</span>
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
                    <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--sn-border)' }}>
                      <SkillBar label="Confidence" value={avgScore > 0 ? Math.min(100, Math.round(avgScore * 0.95)) : 0} />
                      <SkillBar label="Objections" value={avgScore > 0 ? Math.min(100, Math.round(avgScore * 0.78)) : 0} />
                    </div>
                  </div>
                </div>
              </motion.div>

              {/* Recent sessions */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className="rounded-xl border p-5"
                style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="section-label">Recent Sessions</h3>
                  <button onClick={() => router.push('/sessions')} className="link text-[11px]">View all →</button>
                </div>
                {sessionsLoading ? (
                  <div className="space-y-2">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="flex items-center gap-3 p-3">
                        <div className="w-9 h-9 rounded-full sn-skeleton" />
                        <div className="flex-1 space-y-1.5">
                          <div className="h-3.5 w-32 rounded sn-skeleton" />
                          <div className="h-3 w-24 rounded sn-skeleton" />
                        </div>
                        <div className="h-4 w-10 rounded sn-skeleton" />
                      </div>
                    ))}
                  </div>
                ) : recentSessions.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-sm" style={{ color: 'var(--sn-text-2)' }}>No sessions yet</p>
                    <button onClick={() => router.push('/training')} className="link mt-2 block text-center">Start your first session →</button>
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {recentSessions.map(s => (
                      <SessionRow key={s.id} session={s} onClick={() => router.push(`/sessions/${s.id}`)} />
                    ))}
                  </div>
                )}
              </motion.div>

              {/* AI Insights */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="rounded-xl border p-5 shrink-0"
                style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
              >
                <h3 className="section-label mb-4">AI Insights</h3>
                <div className="space-y-3">
                  {insights.slice(0, 3).map((ins, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <div className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ background: ins.color }} />
                      <p className="text-sm" style={{ color: 'var(--sn-text-2)', lineHeight: 1.5 }}>
                        <span className="font-semibold text-foreground">{ins.bold}</span>{' '}
                        {ins.text}
                      </p>
                    </div>
                  ))}
                </div>
              </motion.div>

              {/* Leaderboard snapshot — grows on lg to align bottom with right column (Meeting Rooms) */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.28 }}
                className="rounded-xl border p-5 flex flex-col lg:flex-1 lg:min-h-0"
                style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
              >
                <div className="flex items-center justify-between mb-4 shrink-0">
                  <h3 className="section-label">Leaderboard</h3>
                  <button type="button" onClick={() => router.push('/leaderboard')} className="link text-[11px]">Full →</button>
                </div>
                <div className="space-y-2 flex-1 flex flex-col min-h-0">
                  {leaderboardTop.slice(0, 3).map((p, i) => (
                    <div
                      key={`${p.rank}-${p.name}`}
                      className="flex items-center gap-2.5 p-2 rounded-lg"
                      style={{
                        background: i === 0 ? 'rgba(245,158,11,0.07)' : 'var(--sn-bg-elevated)',
                        border: i === 0 ? '1px solid rgba(245,158,11,0.15)' : '1px solid var(--sn-border)',
                      }}
                    >
                      {i === 0 ? (
                        <Crown className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'var(--sn-gold)' }} />
                      ) : (
                        <span className="w-3.5 text-center text-[10px] font-bold shrink-0" style={{ color: 'var(--sn-text-3)' }}>
                          #{p.rank}
                        </span>
                      )}
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0"
                        style={{ background: i === 0 ? 'var(--sn-gold)' : 'var(--sn-bg-card)' }}
                      >
                        <span style={{ color: i === 0 ? '#fff' : 'var(--sn-text-2)' }}>
                          {p.name.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2)}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-foreground flex-1 truncate">{p.name}</span>
                      <span className="text-[10px] font-bold tabular-nums" style={{ color: i === 0 ? 'var(--sn-gold)' : 'var(--sn-text-2)' }}>
                        {p.xp.toLocaleString()} XP
                      </span>
                    </div>
                  ))}
                  {rank > 0 && (
                    <div className="flex items-center gap-2.5 p-2 rounded-lg"
                      style={{ background: 'var(--sn-red-soft)', border: '1px solid var(--sn-red-border)' }}>
                      <span className="text-[10px] font-bold w-7 text-center flex-shrink-0" style={{ color: 'var(--sn-red)' }}>#{rank}</span>
                      <div className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0"
                        style={{ background: 'var(--sn-red)' }}>
                        {displayName.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2)}
                      </div>
                      <span className="text-xs font-semibold flex-1" style={{ color: 'var(--sn-red)' }}>You</span>
                      <span className="text-[10px] font-bold" style={{ color: 'var(--sn-text-2)' }}>{totalXP.toLocaleString()} XP</span>
                    </div>
                  )}
                  {leaderboardTop.length === 0 && rank <= 0 && (
                    <p className="text-xs py-6 text-center" style={{ color: 'var(--sn-text-3)' }}>
                      Complete sessions to appear on the leaderboard
                    </p>
                  )}
                  {/* Fills remaining height so card stretches with the right column */}
                  <div className="flex-1 min-h-0 hidden lg:block" aria-hidden />
                </div>
              </motion.div>
            </div>

            {/* RIGHT COLUMN */}
            <div className="flex flex-col gap-5 min-h-0">

              {/* CCS Widget */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 }}
              >
                {widgetsReady ? <CCSDashboardWidget /> : <div className="rounded-xl border p-5 h-[180px] sn-skeleton" />}
              </motion.div>

              {/* NBA Widget */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.14 }}
              >
                {widgetsReady ? <NBACard /> : <div className="rounded-xl border p-5 h-[160px] sn-skeleton" />}
              </motion.div>

              {/* This Week */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="rounded-xl border p-5"
                style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
              >
                <div className="flex items-center justify-between mb-4 gap-2">
                  <div className="flex items-center gap-0.5 min-w-0 flex-1">
                    <button
                      type="button"
                      disabled={!canStreakWeekPrev}
                      onClick={() => setStreakWeekOffset((o) => o + 1)}
                      className="p-1 rounded-md shrink-0 transition-opacity hover:bg-[var(--sn-bg-elevated)] disabled:opacity-25 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sn-red)]"
                      aria-label="View previous week"
                    >
                      <ChevronLeft className="w-4 h-4" style={{ color: 'var(--sn-text-2)' }} />
                    </button>
                    <h3 className="section-label truncate min-w-0 text-center flex-1">{streakWeekTitle}</h3>
                    <button
                      type="button"
                      disabled={!canStreakWeekNext}
                      onClick={() => setStreakWeekOffset((o) => Math.max(0, o - 1))}
                      className="p-1 rounded-md shrink-0 transition-opacity hover:bg-[var(--sn-bg-elevated)] disabled:opacity-25 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sn-red)]"
                      aria-label="View next week"
                    >
                      <ChevronRight className="w-4 h-4" style={{ color: 'var(--sn-text-2)' }} />
                    </button>
                  </div>
                  <span className="text-xs font-medium shrink-0 text-right max-w-[7.5rem]" style={{ color: 'var(--sn-text-2)' }}>
                    {streakWeekOffset === 0 ? (
                      <>
                        <Flame className="w-3 h-3 inline mr-0.5 align-middle" style={{ color: 'var(--sn-red)' }} />
                        {streak} day streak
                      </>
                    ) : (
                      <>{streakWeekActiveCount} active {streakWeekActiveCount === 1 ? 'day' : 'days'}</>
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  {streakWeek.map((day, i) => (
                    <div key={i} className="flex flex-col items-center gap-1.5">
                      <span className="text-[10px] font-medium" style={{ color: 'var(--sn-text-3)' }}>{day.label}</span>
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
                        style={{
                          background: day.isActive ? 'var(--sn-green)' : day.isToday ? 'transparent' : 'var(--sn-bg-elevated)',
                          border: day.isToday && !day.isActive ? '2px solid var(--sn-red)' : 'none',
                          opacity: day.isFuture && !day.isActive ? 0.65 : 1,
                        }}
                      >
                        {day.isActive ? (
                          <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
                        ) : (
                          <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--sn-text-3)', opacity: 0.4 }} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>

              {/* Daily Challenge (24h board + learn tips) */}
              {widgetsReady ? <DailyChallengePanel /> : <div className="rounded-xl border p-5 h-[220px] sn-skeleton" />}

              {/* Achievements */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="rounded-xl border p-5"
                style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
              >
                <h3 className="section-label mb-4">Achievements</h3>
                {gamLoading ? (
                  <div className="flex gap-2">
                    {[1, 2, 3, 4].map(i => <div key={i} className="w-9 h-9 rounded-full sn-skeleton" />)}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    {earnedAchievements.map((ach: any) => (
                      <div
                        key={ach.id || ach.code}
                        title={ach.title || ach.name}
                        className="w-9 h-9 rounded-full flex items-center justify-center transition-transform hover:scale-110"
                        style={{ background: 'var(--sn-red-soft)', border: '1px solid var(--sn-red-border)' }}
                      >
                        <Award className="w-4 h-4" style={{ color: 'var(--sn-red)' }} />
                      </div>
                    ))}
                    {earnedAchievements.length === 0 && (
                      <p className="text-xs" style={{ color: 'var(--sn-text-3)' }}>Complete sessions to earn achievements</p>
                    )}
                    {lockedCount > 0 && (
                      <div className="w-9 h-9 rounded-full flex items-center justify-center"
                        style={{ background: 'var(--sn-bg-elevated)', color: 'var(--sn-text-3)', fontSize: 10 }}>
                        +{lockedCount}
                      </div>
                    )}
                  </div>
                )}
              </motion.div>

              {/* Meeting Rooms quick-access widget */}
              <MeetingRoomsWidget enabled={widgetsReady} />

            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
