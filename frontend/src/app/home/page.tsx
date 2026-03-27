'use client'

import { useEffect, useState, useRef, useMemo } from 'react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { Flame, Trophy, Zap, ChevronRight, ChevronLeft, Play, Check, Target, TrendingUp, Crown } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
import { api, authFetch } from '@/lib/api/authFetch'
import { LoginSuccessAnimator, useLoginAnimation } from '@/components/auth/LoginSuccessAnimator'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { motion } from 'framer-motion'
import { CCSDashboardWidget } from '@/components/confidence/CCSDashboardWidget'
import { NBACard } from '@/components/confidence/NBACard'
import { useQuery } from '@tanstack/react-query'
import { SkillRadar } from '@/components/analytics/SkillRadar'
import type { SkillRadarData } from '@/components/analytics/SkillRadar'
import { DailyChallengePanel } from '@/components/dashboard/DailyChallengePanel'
import {
  getUserActivity,
  getLeaderboard,
  type ActivityData,
  type LeaderboardEntry,
} from '@/features/gamification/api'

/** API returns global top N plus the current user when they are outside that window. */
const DASHBOARD_LEADERBOARD_FETCH_LIMIT = 3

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
  const {
    summary,
    leaderboard: storeLeaderboard,
    initialized: gamInitialized,
    initialize: initGamification,
  } = useGamificationStore()
  const { session, initialized: authInitialized } = useAuthStore()
  const { animData, animDone, onDone: onAnimDone } = useLoginAnimation(user, summary)

  const [recentSessions, setRecentSessions] = useState<SessionItem[]>([])
  const [loadingSessions, setLoadingSessions] = useState(true)
  const [leaderboardTop, setLeaderboardTop] = useState<Array<{ name: string; xp: number; rank: number; user_id?: string }>>([])
  const [streakWeekOffset, setStreakWeekOffset] = useState(0)

  const { data: activityForStreak, isLoading: activityForStreakLoading, isError: activityForStreakError } = useQuery({
    queryKey: ['gamification-activity', 'home-streak-widget'],
    queryFn: () => getUserActivity(400),
    staleTime: 5 * 60_000,
    enabled: !!user,
  })

  const { data: skillRadar, isLoading: skillRadarLoading } = useQuery<SkillRadarData | null>({
    queryKey: ['skill-radar', 'home'],
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>('/api/analytics/skill-radar')
      if (r.error || !r.data) return null
      return r.data
    },
    staleTime: 60_000,
  })

  useEffect(() => {
    if (authInitialized && user && session && !gamInitialized) initGamification()
  }, [authInitialized, user, session, gamInitialized, initGamification])

  useEffect(() => {
    if (!user || !authInitialized || !session) return
    loadDashboardData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, authInitialized, session])

  // Leaderboard: fetch after gamification init (token + login path stable); store fallback fills gap
  useEffect(() => {
    if (!user || !authInitialized || !session || !gamInitialized) return
    let cancelled = false
    ;(async () => {
      try {
        const entries = await getLeaderboard(DASHBOARD_LEADERBOARD_FETCH_LIMIT)
        if (cancelled) return
        setLeaderboardTop(entries.map(homeLbRowFromEntry))
      } catch {
        if (!cancelled) setLeaderboardTop([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user, authInitialized, session, gamInitialized])

  const loadDashboardData = async () => {
    try {
      // Sessions — newest first from API; show the 3 most recent regardless of lead vs AI
      const sessionsResult = await api.get<any>('/api/training/sessions?limit=3')
      const sessionsArray = Array.isArray(sessionsResult.data)
        ? sessionsResult.data
        : (sessionsResult.data?.sessions ?? [])
      const limited = sessionsArray.slice(0, 3)

      const leadIds = [...new Set(limited.filter((s: any) => s.lead_id).map((s: any) => s.lead_id))] as string[]
      const leadsMap = new Map<string, any>()
      if (leadIds.length > 0) {
        try {
          const batch = await api.get<any>(`/api/intelligence/leads/batch?ids=${leadIds.join(',')}`)
          Object.entries(batch.data?.leads ?? {}).forEach(([id, lead]: [string, any]) => leadsMap.set(id, lead))
        } catch { /* silent */ }
      }

      setRecentSessions(limited.map((s: any) => {
        const lead = s.lead_id ? leadsMap.get(s.lead_id) : null
        const meta = (s.metadata || {}) as Record<string, unknown>
        const leadSource =
          (typeof s.lead_source === 'string' ? s.lead_source : '') ||
          (typeof lead?.source === 'string' ? lead.source : '')
        const isPlayground = meta.mode === 'playground' && !s.lead_id
        const isAiPracticeLead = Boolean(s.lead_id) && leadSource === 'ai_practice'

        let name: string
        let company: string
        if (isPlayground) {
          name =
            typeof meta.scenario_title === 'string' && meta.scenario_title.trim()
              ? String(meta.scenario_title).trim()
              : 'AI Practice Session'
          company = 'AI Practice'
        } else if (isAiPracticeLead) {
          name =
            typeof meta.scenario_title === 'string' && meta.scenario_title.trim()
              ? String(meta.scenario_title).trim()
              : (typeof s.lead_display_name === 'string' && s.lead_display_name.trim()
                ? s.lead_display_name.trim()
                : 'AI Practice Session')
          company = 'AI Practice'
        } else if (s.lead_id) {
          name =
            (typeof s.lead_display_name === 'string' && s.lead_display_name.trim()) ||
            lead?.full_name ||
            (lead?.first_name ? `${lead.first_name} ${lead.last_name || ''}`.trim() : null) ||
            'Lead Session'
          company =
            (typeof s.lead_company_name === 'string' && s.lead_company_name.trim()) ||
            lead?.company_name ||
            'Company'
        } else {
          name =
            typeof meta.scenario_title === 'string' && meta.scenario_title.trim()
              ? String(meta.scenario_title).trim()
              : 'AI Practice Session'
          company = 'AI Practice'
        }

        const rawScore = s.overall_score ?? s.score
        return {
          id: s.session_id || s.id,
          name,
          company,
          score: rawScore != null && rawScore > 0 ? Math.round(rawScore) : null,
          xpEarned: rawScore ? Math.min(150, Math.round(rawScore * 0.75)) : 0,
          date: s.created_at || s.started_at,
          duration: s.duration_seconds || 0,
        }
      }))

    } catch (err) {
      console.error('Dashboard data error:', err)
    } finally {
      setLoadingSessions(false)
    }
  }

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

        <div className="p-6 max-w-6xl mx-auto space-y-6 pb-10 not-italic font-sans">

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
              <div
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-semibold tabular-nums"
                style={{
                  borderColor: 'var(--sn-red-border)',
                  color: 'var(--sn-red)',
                  background: 'rgba(0,0,0,0.28)',
                }}
              >
                <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden />
                {streak}
              </div>
              <div
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-semibold tabular-nums"
                style={{
                  borderColor: 'rgba(245,158,11,0.38)',
                  color: 'var(--sn-gold)',
                  background: 'rgba(0,0,0,0.28)',
                }}
              >
                <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden />
                {totalXP.toLocaleString()} XP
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
            <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
              <span className="font-semibold text-foreground tracking-tight">
                Level {level} — {levelName}
              </span>
              <span className="shrink-0 text-xs tabular-nums" style={{ color: 'var(--sn-text-2)' }}>
                {currentXP.toLocaleString()} / {xpToNext.toLocaleString()} XP to Level {level + 1}
              </span>
            </div>
            <ProgressBar value={xpPercent} height={6} color="var(--sn-red)" />
          </motion.div>

          {/* ── Start Training — full-width red banner (matches dashboard reference) ── */}
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.08 }}
          >
            <button
              type="button"
              onClick={() => router.push('/training')}
              className="group w-full rounded-3xl px-5 py-4 sm:px-6 sm:py-5 flex items-center justify-between gap-4 text-left shadow-lg transition-all hover:brightness-[1.06] active:scale-[0.995] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
              style={{ background: 'var(--sn-red)', boxShadow: '0 12px 40px -12px rgba(229, 57, 53, 0.55)' }}
            >
              <div className="flex items-center gap-4 min-w-0">
                <span
                  className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/25"
                  aria-hidden
                >
                  <Play className="h-6 w-6 sm:h-7 sm:w-7 text-white fill-white translate-x-0.5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-base sm:text-lg font-bold text-white tracking-tight">
                    Start Training
                  </span>
                  <span className="block text-sm text-white/80 mt-0.5 leading-snug">
                    AI Practice or train on real leads
                  </span>
                </span>
              </div>
              <ChevronRight
                className="h-6 w-6 sm:h-7 sm:w-7 text-white shrink-0 opacity-90 group-hover:translate-x-0.5 transition-transform"
                aria-hidden
              />
            </button>
          </motion.div>

          {/* ── Row 1: Performance + Call Confidence (equal height on lg via grid stretch) ── */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 lg:items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="rounded-xl border p-5 space-y-4 flex flex-col h-full min-h-0"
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
                    { label: 'Sessions', value: totalSessions, color: 'var(--sn-text-1)' },
                    { label: 'Avg Score', value: avgScore > 0 ? `${Math.round(avgScore)}%` : '—', color: avgScore > 75 ? 'var(--sn-green)' : avgScore > 50 ? 'var(--sn-gold)' : 'var(--sn-text-3)' },
                    { label: 'Rank', value: rank > 0 ? `#${rank}` : '—', color: 'var(--sn-gold)' },
                  ].map(({ label, value, color }) => (
                    <div key={label}>
                      <p className="text-xl font-bold" style={{ color }}>{value}</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--sn-text-2)' }}>{label}</p>
                    </div>
                  ))}
                </div>

                {/* Skill radar + focus area */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch flex-1 min-h-0">
                  <div className="rounded-xl border p-4 md:flex md:flex-col md:min-h-0" style={{ background: 'var(--sn-bg-elevated)', borderColor: 'var(--sn-border)' }}>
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
                    className="rounded-xl border p-4 flex flex-col gap-3 md:min-h-0"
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

              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 }}
                className="flex flex-col min-h-0 h-full"
              >
                <CCSDashboardWidget className="flex-1 min-h-0" />
              </motion.div>
            </div>

            {/* ── Remaining dashboard: two columns (equal row height on lg; spacer fills left) ── */}
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 lg:items-stretch">
              <div className="flex min-h-0 flex-col lg:h-full lg:min-h-0 lg:self-stretch">
              <div className="flex shrink-0 flex-col gap-5">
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
                {loadingSessions ? (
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
              </div>
              {/* Fills remaining grid row height so bottoms align with the right column */}
              <div className="hidden min-h-0 flex-1 basis-0 lg:block" aria-hidden />
              </div>

            {/* RIGHT COLUMN */}
            <div className="flex min-h-0 flex-col gap-5 lg:h-full lg:min-h-0 lg:self-stretch">

              {/* NBA Widget */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.14 }}
              >
                <NBACard />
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

            </div>
          </div>

          {/* ── Leaderboard + Daily Challenge (equal-height pair on lg) ── */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 lg:items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.28 }}
              className="flex min-h-0 flex-col rounded-xl border p-5 lg:h-full lg:min-h-[min(320px,50vh)]"
              style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
            >
              <div className="mb-4 flex shrink-0 items-center justify-between">
                <h3 className="section-label">Leaderboard</h3>
                <button type="button" onClick={() => router.push('/leaderboard')} className="link text-[11px]">
                  Full →
                </button>
              </div>
              <p className="mb-3 text-[11px] leading-snug" style={{ color: 'var(--sn-text-2)' }}>
                Top 3 by XP plus your position (up to 4 rows). Your row is highlighted in red.
              </p>
              <div className="flex min-h-0 flex-1 flex-col justify-center">
                <div className="min-h-0 flex-1 space-y-2">
                {!gamInitialized && leaderboardDisplayRows.length === 0 ? (
                  <div className="space-y-2 py-2">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex items-center gap-2.5 rounded-lg p-2.5" style={{ background: 'var(--sn-bg-elevated)' }}>
                        <div className="h-7 w-7 shrink-0 rounded-full sn-skeleton" />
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
                      className="flex items-center gap-2.5 rounded-lg p-2.5 transition-colors"
                      style={{
                        background: isYou
                          ? 'rgba(229,57,53,0.1)'
                          : isFirst
                            ? 'rgba(245,158,11,0.08)'
                            : 'var(--sn-bg-elevated)',
                        border: isYou
                          ? '2px solid var(--sn-red)'
                          : isFirst
                            ? '1px solid rgba(245,158,11,0.25)'
                            : '1px solid var(--sn-border)',
                        boxShadow: isYou ? '0 0 0 1px rgba(229,57,53,0.12)' : undefined,
                      }}
                    >
                      {isFirst ? (
                        <Crown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--sn-gold)' }} aria-hidden />
                      ) : (
                        <span
                          className="w-3.5 shrink-0 text-center text-[10px] font-bold"
                          style={{ color: 'var(--sn-text-3)' }}
                        >
                          #{p.rank}
                        </span>
                      )}
                      <div
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                        style={{
                          background: isYou ? 'var(--sn-red)' : isFirst ? 'var(--sn-gold)' : 'var(--sn-bg-card)',
                        }}
                      >
                        <span style={{ color: isYou || isFirst ? '#fff' : 'var(--sn-text-2)' }}>
                          {initialsFromName(p.name)}
                        </span>
                      </div>
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                        {p.name}
                        {isYou && (
                          <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--sn-red)' }}>
                            You
                          </span>
                        )}
                      </span>
                      <span
                        className="shrink-0 text-[10px] font-bold tabular-nums"
                        style={{ color: isFirst ? 'var(--sn-gold)' : 'var(--sn-text-2)' }}
                      >
                        {p.xp.toLocaleString()} XP
                      </span>
                    </div>
                  )
                })
                )}
                </div>
                {gamInitialized && leaderboardDisplayRows.length === 0 && (
                  <p className="py-6 text-center text-xs" style={{ color: 'var(--sn-text-3)' }}>
                    No leaderboard data yet. Train to earn XP and appear here.
                  </p>
                )}
              </div>
            </motion.div>

            <DailyChallengePanel className="min-h-0 lg:min-h-[min(320px,50vh)] lg:h-full" />
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
