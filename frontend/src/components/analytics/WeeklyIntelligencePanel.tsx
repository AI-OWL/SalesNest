'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  X,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  Clock,
  Phone,
  Star,
  Flame,
  ListChecks,
  Route,
} from 'lucide-react'
import { api } from '@/lib/api/authFetch'
import { cn } from '@/lib/utils'
import { humanizeDisplayList, humanizeDisplayText } from '@/lib/copy/humanize'

// --- Types (aligned with backend JSON) ---

export interface WeeklyNarrative {
  headline: string
  summary: string
  what_went_well: string[]
  what_needs_work: string[]
  biggest_win: string
  biggest_opportunity: string
  momentum_label: string
  one_thing_to_do: string
  encouragement: string
  /** Long-form coach analysis (LLM); may be absent on older payloads */
  detailed_analysis?: string
  skill_coaching?: string[]
  cross_call_patterns?: string[]
  next_week_playbook?: string[]
}

export interface SessionSummary {
  session_id: string
  title: string
  date: string
  time_of_day: string
  hour_of_day: number
  day_of_week: string
  duration_minutes: number
  overall_score: number
  skill_scores: Record<string, number>
  outcome: 'strong' | 'average' | 'needs_work'
  xp_earned: number
  persona_name: string
  call_direction: string
  top_strength_this_call: string
  top_weakness_this_call: string
}

export interface SkillTrend {
  skill_name: string
  this_week_avg: number
  last_week_avg: number
  delta: number
  trend: 'improving' | 'declining' | 'stable'
  percentile_in_org: number | null
}

export interface TimePatternInsight {
  best_hour_range: string
  best_day: string
  worst_hour_range: string
  avg_score_morning: number
  avg_score_afternoon: number
  avg_score_evening: number
  pattern_note: string
}

export interface WeeklyIntelligenceReport {
  user_id: string
  week_label: string
  generated_at: string
  total_sessions: number
  total_practice_minutes: number
  practice_days: string[]
  streak_days: number
  xp_earned_this_week: number
  sessions: SessionSummary[]
  skill_trends: SkillTrend[]
  overall_score_this_week: number
  overall_score_last_week: number
  score_delta: number
  time_pattern: TimePatternInsight
  narrative: WeeklyNarrative | null
  heatmap: Array<{ date: string; minutes: number; sessions: number }>
  narrative_pending?: boolean
}

type TabId = 'overview' | 'sessions' | 'skills' | 'timing'

function humanizeWeeklyNarrative(n: WeeklyNarrative | null | undefined): WeeklyNarrative | null {
  if (!n) return null
  return {
    ...n,
    headline: humanizeDisplayText(n.headline),
    summary: humanizeDisplayText(n.summary),
    what_went_well: humanizeDisplayList(n.what_went_well),
    what_needs_work: humanizeDisplayList(n.what_needs_work),
    biggest_win: humanizeDisplayText(n.biggest_win),
    biggest_opportunity: humanizeDisplayText(n.biggest_opportunity),
    momentum_label: humanizeDisplayText(n.momentum_label),
    one_thing_to_do: humanizeDisplayText(n.one_thing_to_do),
    encouragement: humanizeDisplayText(n.encouragement),
    detailed_analysis: n.detailed_analysis ? humanizeDisplayText(n.detailed_analysis) : n.detailed_analysis,
    skill_coaching: humanizeDisplayList(n.skill_coaching),
    cross_call_patterns: humanizeDisplayList(n.cross_call_patterns),
    next_week_playbook: humanizeDisplayList(n.next_week_playbook),
  }
}

export interface WeeklyIntelligencePanelProps {
  isOpen: boolean
  onClose: () => void
}

export function WeeklyIntelligencePanel({ isOpen, onClose }: WeeklyIntelligencePanelProps) {
  const router = useRouter()
  const [report, setReport] = useState<WeeklyIntelligenceReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [activeTab, setActiveTab] = useState<TabId>('overview')
  const [loadError, setLoadError] = useState<string | null>(null)

  const fetchReport = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    setReport(null)
    try {
      const { data, error } = await api.get<WeeklyIntelligenceReport>(
        '/api/analytics/weekly-intelligence',
        { timeoutMs: 60_000 },
      )
      if (error) {
        setLoadError(error)
        setReport(null)
      } else {
        setReport(data)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return
    void fetchReport()
  }, [isOpen, fetchReport])

  const handleRefresh = async () => {
    setRefreshing(true)
    setLoadError(null)
    try {
      const { data, error } = await api.post<WeeklyIntelligenceReport>(
        '/api/analytics/weekly-intelligence/refresh',
        undefined,
        { timeoutMs: 90_000 },
      )
      if (error) {
        setLoadError(error)
        return
      }
      if (data) setReport(data)
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    if (isOpen) window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [isOpen, onClose])

  useEffect(() => {
    if (!isOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [isOpen])

  if (!isOpen) return null

  return (
    <>
      <div
        className="fixed inset-0 z-[100] bg-background/80 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />

      <div
        className={cn(
          'fixed top-0 right-0 z-[110] h-full w-full max-w-[680px]',
          'border-l border-border bg-card text-foreground shadow-2xl',
          'transform transition-transform duration-300 ease-out',
          'sn-scrollbar-none overflow-y-auto overscroll-contain',
          isOpen ? 'translate-x-0' : 'translate-x-full',
        )}
        role="dialog"
        aria-modal
        aria-labelledby="weekly-intel-title"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card/95 px-6 py-4 backdrop-blur supports-[backdrop-filter]:bg-card/90">
          <div>
            <h2 id="weekly-intel-title" className="text-lg font-semibold text-foreground">
              This Week
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {loading
                ? 'Loading…'
                : loadError
                  ? 'Report unavailable'
                  : humanizeDisplayText(report?.week_label ?? '')}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing || loading}
              className="text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
              title="Refresh analysis"
            >
              <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-muted-foreground transition-colors hover:text-foreground"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {loadError && (
          <div className="mx-6 mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {humanizeDisplayText(loadError)}
          </div>
        )}

        {loading && !loadError && <WeeklyPanelSkeleton />}

        {!loading && report && (
          <div className="px-6 pb-12">
            {report.narrative_pending && !report.narrative && (
              <p className="mt-4 text-center text-sm text-muted-foreground">
                Analysis is still generating , check back shortly. Stats below are up to date.
              </p>
            )}

            {report.total_sessions === 0 ? (
              <>
                <MomentumBanner narrative={report.narrative} scoreDelta={report.score_delta} />
                <QuickStatsRow report={report} />
                <EmptyWeekState
                  narrative={report.narrative}
                  onStart={() => {
                    onClose()
                    router.push('/training')
                  }}
                />
              </>
            ) : (
              <>
                <MomentumBanner narrative={report.narrative} scoreDelta={report.score_delta} />
                <QuickStatsRow report={report} />
                <TabNav activeTab={activeTab} onChange={setActiveTab} />
                {activeTab === 'overview' && <OverviewTab report={report} />}
                {activeTab === 'sessions' && <SessionsTab sessions={report.sessions} />}
                {activeTab === 'skills' && <SkillsTab trends={report.skill_trends} />}
                {activeTab === 'timing' && (
                  <TimingTab timePattern={report.time_pattern} sessions={report.sessions} />
                )}
              </>
            )}
          </div>
        )}
      </div>
    </>
  )
}

function MomentumBanner({
  narrative,
  scoreDelta }: {
  narrative: WeeklyNarrative | null
  scoreDelta: number
}) {
  const hn = humanizeWeeklyNarrative(narrative)
  const label = hn?.momentum_label ?? 'Steady 💪'
  const colorMap: Record<string, string> = {
    'On a Roll 🔥':
      'bg-gradient-to-br from-primary/25 via-card to-muted/40 border-primary/35',
    'Building 📈':
      'bg-gradient-to-br from-emerald-500/15 via-card to-muted/40 border-emerald-500/30',
    'Steady 💪': 'bg-gradient-to-br from-primary/10 via-card to-muted/50 border-border',
    'Needs Push ⚠️':
      'bg-gradient-to-br from-amber-500/15 via-card to-muted/40 border-amber-500/35' }

  return (
    <div
      className={cn(
        'mt-5 rounded-2xl border p-5',
        colorMap[label] ?? colorMap['Steady 💪'],
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            {label}
          </span>
          <h3 className="mt-1 text-base font-semibold leading-snug text-foreground">
            {hn?.headline ?? 'Your weekly snapshot'}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {hn?.summary ??
              'We are still generating your personalized narrative , your session stats are ready below.'}
          </p>
        </div>
        <div
          className={cn(
            'min-w-[60px] shrink-0 rounded-xl px-3 py-2 text-center',
            scoreDelta > 0
              ? 'bg-emerald-500/20 text-emerald-400'
              : scoreDelta < 0
                ? 'bg-red-500/20 text-red-400'
                : 'bg-muted text-muted-foreground',
          )}
        >
          <span className="text-xl font-bold">
            {scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta}
          </span>
          <div className="mt-0.5 text-[10px] opacity-70">vs last wk</div>
        </div>
      </div>
    </div>
  )
}

function QuickStatsRow({ report }: { report: WeeklyIntelligenceReport }) {
  const stats = [
    { label: 'Sessions', value: String(report.total_sessions), icon: Phone },
    { label: 'Practice time', value: `${report.total_practice_minutes}m`, icon: Clock },
    {
      label: 'Avg score',
      value: `${report.overall_score_this_week.toFixed(0)}`,
      icon: Star },
    { label: 'XP earned', value: `+${report.xp_earned_this_week}`, icon: Flame },
  ]

  return (
    <div className="mt-4 grid grid-cols-4 gap-3">
      {stats.map(({ label, value, icon: Icon }) => (
        <div key={label} className="rounded-xl bg-muted/50 p-3 text-center">
          <Icon size={14} className="mx-auto mb-1.5 text-muted-foreground/90" />
          <div className="text-lg font-semibold leading-none text-foreground">{value}</div>
          <div className="mt-1 text-[11px] text-muted-foreground">{label}</div>
        </div>
      ))}
    </div>
  )
}

function TabNav({
  activeTab,
  onChange }: {
  activeTab: TabId
  onChange: (t: TabId) => void
}) {
  const tabs: { id: TabId; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'sessions', label: 'Sessions' },
    { id: 'skills', label: 'Skills' },
    { id: 'timing', label: 'Best Time' },
  ]

  return (
    <div className="mt-5 flex gap-1 rounded-xl bg-muted/50 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={cn(
            'flex-1 rounded-lg py-2 text-xs font-medium transition-all',
            activeTab === tab.id
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}

function OverviewTab({ report }: { report: WeeklyIntelligenceReport }) {
  const n = humanizeWeeklyNarrative(report.narrative)
  const well = n?.what_went_well ?? []
  const needs = n?.what_needs_work ?? []
  const deepDive = (n?.detailed_analysis ?? '').trim()
  const skillLines = n?.skill_coaching ?? []
  const patterns = n?.cross_call_patterns ?? []
  const playbook = n?.next_week_playbook ?? []
  const deepDiveParagraphs = deepDive
    ? deepDive.split(/\n\n+/).map((p) => p.trim()).filter(Boolean)
    : []

  return (
    <div className="mt-5 space-y-4">
      {deepDiveParagraphs.length > 0 && (
        <section className="rounded-2xl border border-primary/20 bg-gradient-to-b from-primary/10 via-card to-card p-5">
          <div className="mb-4 flex items-center gap-2">
            
            <h4 className="text-xs font-semibold uppercase tracking-widest text-primary">
              Weekly coach brief
            </h4>
          </div>
          <div className="space-y-3">
            {deepDiveParagraphs.map((para, i) => (
              <p key={i} className="text-sm leading-relaxed text-foreground/95">
                {para}
              </p>
            ))}
          </div>
        </section>
      )}

      {skillLines.length > 0 && (
        <section className="rounded-2xl bg-muted/50 p-5">
          <div className="mb-4 flex items-center gap-2">
            <ListChecks size={16} className="text-muted-foreground" aria-hidden />
            <h4 className="text-xs font-semibold uppercase tracking-widest text-foreground">
              Skill playbook
            </h4>
          </div>
          <ul className="space-y-3">
            {skillLines.map((line, i) => (
              <li
                key={i}
                className="rounded-xl border border-border/60 bg-card/80 px-4 py-3 text-sm leading-relaxed text-muted-foreground"
              >
                {line}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="rounded-2xl bg-muted/50 p-5">
        <h4 className="mb-3 text-xs font-semibold uppercase tracking-widest text-emerald-400">
          What went well
        </h4>
        <ul className="space-y-3">
          {(well.length ? well : ['Add more sessions to unlock specific wins.']).map((item, i) => (
            <li key={i} className="flex gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-400">
                {i + 1}
              </span>
              <p className="text-sm leading-relaxed text-muted-foreground">{item}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl bg-muted/50 p-5">
        <h4 className="mb-3 text-xs font-semibold uppercase tracking-widest text-amber-400">
          Focus areas
        </h4>
        <ul className="space-y-3">
          {(needs.length ? needs : ['Keep practicing , patterns will emerge.']).map((item, i) => (
            <li key={i} className="flex gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-xs font-bold text-amber-400">
                {i + 1}
              </span>
              <p className="text-sm leading-relaxed text-muted-foreground">{item}</p>
            </li>
          ))}
        </ul>
      </div>

      {patterns.length > 0 && (
        <section className="rounded-2xl border border-border/80 bg-card/60 p-5">
          <div className="mb-3 flex items-center gap-2">
            <Route size={16} className="text-muted-foreground" aria-hidden />
            <h4 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Patterns across your calls
            </h4>
          </div>
          <ul className="space-y-2.5">
            {patterns.map((item, i) => (
              <li key={i} className="flex gap-2 text-sm leading-relaxed text-muted-foreground">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/80" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-900/20 p-4">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
            Biggest win
          </div>
          <p className="text-sm leading-relaxed text-foreground/90">{n?.biggest_win ?? '·'}</p>
        </div>
        <div className="rounded-2xl border border-amber-500/20 bg-amber-900/20 p-4">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-amber-400">
            Biggest opportunity
          </div>
          <p className="text-sm leading-relaxed text-foreground/90">{n?.biggest_opportunity ?? '·'}</p>
        </div>
      </div>

      {playbook.length > 0 && (
        <section className="rounded-2xl border border-primary/25 bg-primary/5 p-5">
          <h4 className="mb-4 text-xs font-semibold uppercase tracking-widest text-primary">
            Next week playbook
          </h4>
          <ol className="space-y-3">
            {playbook.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm leading-relaxed text-foreground/95">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary">
                  {i + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="rounded-2xl border border-red-500/30 bg-red-900/20 p-5">
        <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-red-400">
          One thing to do next week
        </div>
        <p className="text-sm font-medium leading-relaxed text-foreground">{n?.one_thing_to_do ?? '·'}</p>
      </div>

      <div className="py-3 text-center">
        <p className="text-sm italic text-muted-foreground">&ldquo;{n?.encouragement ?? ''}&rdquo;</p>
      </div>

      <HeatmapStrip heatmap={report.heatmap} />
    </div>
  )
}

function SessionsTab({ sessions }: { sessions: SessionSummary[] }) {
  if (sessions.length === 0) {
    return (
      <div className="mt-8 py-12 text-center text-sm text-muted-foreground">
        No sessions this week yet.
        <br />
        <span className="text-xs text-muted-foreground/70">Start a call to see your analysis here.</span>
      </div>
    )
  }

  return (
    <div className="mt-5 space-y-3">
      {sessions.map((session) => (
        <div key={session.session_id} className="rounded-2xl bg-muted/50 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{humanizeDisplayText(session.title)}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {session.day_of_week} · {session.time_of_day} · {session.duration_minutes}m
              </p>
            </div>
            <div
              className={cn(
                'shrink-0 text-xl font-bold',
                session.overall_score >= 75
                  ? 'text-emerald-400'
                  : session.overall_score >= 55
                    ? 'text-amber-400'
                    : 'text-red-400',
              )}
            >
              {session.overall_score.toFixed(0)}
            </div>
          </div>

          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                'h-full rounded-full transition-all',
                session.overall_score >= 75
                  ? 'bg-emerald-500'
                  : session.overall_score >= 55
                    ? 'bg-amber-500'
                    : 'bg-red-500',
              )}
              style={{ width: `${Math.min(100, session.overall_score)}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-400">
              ✓ {humanizeDisplayText(session.top_strength_this_call)}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] text-amber-400">
              ↑ {humanizeDisplayText(session.top_weakness_this_call)}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

function SkillsTab({ trends }: { trends: SkillTrend[] }) {
  if (!trends.length) {
    return (
      <p className="mt-8 text-center text-sm text-muted-foreground">No skill trend data for this period.</p>
    )
  }

  return (
    <div className="mt-5 space-y-3">
      {trends.map((trend) => (
        <div key={trend.skill_name} className="rounded-2xl bg-muted/50 p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium capitalize text-foreground">
              {humanizeDisplayText(trend.skill_name.replace(/_/g, ' '))}
            </span>
            <div className="flex items-center gap-1.5">
              {trend.trend === 'improving' && <TrendingUp size={13} className="text-emerald-400" />}
              {trend.trend === 'declining' && <TrendingDown size={13} className="text-red-400" />}
              {trend.trend === 'stable' && <Minus size={13} className="text-muted-foreground" />}
              <span
                className={cn(
                  'text-sm font-semibold',
                  trend.delta > 0
                    ? 'text-emerald-400'
                    : trend.delta < 0
                      ? 'text-red-400'
                      : 'text-muted-foreground',
                )}
              >
                {trend.delta > 0 ? `+${trend.delta.toFixed(1)}` : trend.delta.toFixed(1)}
              </span>
            </div>
          </div>

          <div className="relative h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="absolute left-0 top-0 h-full rounded-full bg-muted-foreground/25"
              style={{ width: `${Math.min(100, trend.last_week_avg)}%` }}
            />
            <div
              className={cn(
                'absolute left-0 top-0 h-full rounded-full transition-all',
                trend.trend === 'improving'
                  ? 'bg-emerald-500'
                  : trend.trend === 'declining'
                    ? 'bg-red-500'
                    : 'bg-primary/35',
              )}
              style={{ width: `${Math.min(100, trend.this_week_avg)}%` }}
            />
          </div>

          <div className="mt-1.5 flex justify-between">
            <span className="text-[11px] text-muted-foreground/90">
              Last week: {trend.last_week_avg.toFixed(0)}
            </span>
            <span className="text-[11px] font-medium text-muted-foreground">
              This week: {trend.this_week_avg.toFixed(0)}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

function TimingTab({
  timePattern,
  sessions }: {
  timePattern: TimePatternInsight
  sessions: SessionSummary[]
}) {
  const hourBuckets = Array.from({ length: 24 }, (_, i) => ({
    hour: i,
    label:
      i === 0
        ? '12am'
        : i < 12
          ? `${i}am`
          : i === 12
            ? '12pm'
            : `${i - 12}pm`,
    sessions: sessions.filter((s) => s.hour_of_day === i).length,
    avgScore: (() => {
      const hourSessions = sessions.filter((s) => s.hour_of_day === i)
      if (!hourSessions.length) return 0
      return hourSessions.reduce((a, b) => a + b.overall_score, 0) / hourSessions.length
    })() })).filter((b) => b.hour >= 6 && b.hour <= 22)

  const maxSessions = Math.max(...hourBuckets.map((b) => b.sessions), 1)
  const m = timePattern.avg_score_morning
  const a = timePattern.avg_score_afternoon
  const e = timePattern.avg_score_evening
  const maxSeg = Math.max(m, a, e)

  return (
    <div className="mt-5 space-y-4">
      <div className="rounded-2xl border border-blue-500/20 bg-blue-900/20 p-5">
        <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-400">
          Your peak performance window
        </div>
        <p className="text-base font-semibold text-foreground">{humanizeDisplayText(timePattern.best_hour_range)}</p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{humanizeDisplayText(timePattern.pattern_note)}</p>
      </div>

      <div className="rounded-2xl bg-muted/50 p-5">
        <h4 className="mb-4 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Avg score by time of day
        </h4>
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Morning', sub: '6am , 12pm', score: m },
            { label: 'Afternoon', sub: '12pm , 5pm', score: a },
            { label: 'Evening', sub: '5pm , 9pm', score: e },
          ].map(({ label, sub, score }) => (
            <div
              key={label}
              className={cn(
                'rounded-xl p-3 text-center',
                score > 0 && score === maxSeg
                  ? 'bg-primary/15 ring-1 ring-primary/40'
                  : 'bg-muted/50',
              )}
            >
              <div
                className={cn(
                  'text-2xl font-bold',
                  score >= 70 ? 'text-emerald-400' : score >= 50 ? 'text-amber-400' : 'text-red-400',
                )}
              >
                {score > 0 ? score.toFixed(0) : '·'}
              </div>
              <div className="mt-1 text-xs font-medium text-muted-foreground">{label}</div>
              <div className="text-[10px] text-muted-foreground/90">{sub}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-muted/50 p-5">
        <h4 className="mb-4 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          When you practiced
        </h4>
        <div className="flex h-20 items-end gap-1.5">
          {hourBuckets.map((bucket) => (
            <div key={bucket.hour} className="flex flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-t-sm bg-primary/70 transition-all"
                style={{
                  height: bucket.sessions ? `${(bucket.sessions / maxSessions) * 100}%` : '2px',
                  opacity: bucket.sessions ? 1 : 0.2 }}
                title={`${bucket.label}: ${bucket.sessions} session(s)`}
              />
              {[6, 9, 12, 15, 18, 21].includes(bucket.hour) && (
                <span className="text-[9px] text-muted-foreground/90">{bucket.label}</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-4 rounded-2xl bg-muted/50 p-4">
        <div className="text-3xl font-bold text-primary">
          {timePattern.best_day && timePattern.best_day !== ', '
            ? timePattern.best_day.slice(0, 3)
            : '·'}
        </div>
        <div>
          <div className="text-sm font-medium text-foreground">
            {timePattern.best_day && timePattern.best_day !== ', '
              ? `${timePattern.best_day} is your best practice day`
              : 'Complete more sessions to find your best day'}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">Schedule your toughest scenarios then</div>
        </div>
      </div>
    </div>
  )
}

function HeatmapStrip({
  heatmap }: {
  heatmap: Array<{ date: string; minutes: number; sessions: number }>
}) {
  return (
    <div className="rounded-2xl bg-muted/50 p-5">
      <h4 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        30-day practice calendar
      </h4>
      <div className="flex flex-wrap gap-1">
        {heatmap.map((day) => {
          const intensity =
            day.minutes === 0
              ? 'bg-muted/50'
              : day.minutes < 10
                ? 'bg-primary/25'
                : day.minutes < 20
                  ? 'bg-primary/45'
                  : day.minutes < 40
                    ? 'bg-primary/70'
                    : 'bg-primary'

          return (
            <div
              key={day.date}
              className={cn(
                'h-5 w-5 cursor-default rounded-sm transition-all hover:ring-1 hover:ring-primary/30',
                intensity,
              )}
              title={`${new Date(day.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}: ${day.minutes}m, ${day.sessions} session(s)`}
            />
          )
        })}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5">
        <span className="text-[10px] text-muted-foreground/90">Less</span>
        {['bg-muted/50', 'bg-primary/25', 'bg-primary/45', 'bg-primary/70', 'bg-primary'].map((c, i) => (
          <div key={i} className={cn('h-3 w-3 rounded-sm', c)} />
        ))}
        <span className="text-[10px] text-muted-foreground/90">More</span>
      </div>
    </div>
  )
}

function WeeklyPanelSkeleton() {
  return (
    <div className="animate-pulse space-y-4 px-6 pt-5">
      <div className="h-28 rounded-2xl bg-muted/50" />
      <div className="grid grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-muted/50" />
        ))}
      </div>
      <div className="h-10 rounded-xl bg-muted/50" />
      <div className="h-32 rounded-2xl bg-muted/50" />
      <div className="h-24 rounded-2xl bg-muted/50" />
      <div className="h-20 rounded-2xl bg-muted/50" />
    </div>
  )
}

function EmptyWeekState({
  narrative,
  onStart }: {
  narrative: WeeklyNarrative | null
  onStart: () => void
}) {
  return (
    <div className="px-2 pt-12 text-center">
      <div className="mb-4 text-5xl">📞</div>
      <h3 className="text-lg font-semibold text-foreground">No sessions this week yet</h3>
      <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
        {humanizeDisplayText(
          narrative?.summary ?? 'Start your first call this week to unlock your performance analysis.',
        )}
      </p>
      <button
        type="button"
        onClick={onStart}
        className="mt-6 rounded-xl bg-primary px-6 py-3 font-medium text-primary-foreground shadow-btn-3d transition-colors hover:bg-primary/90"
      >
        Start a call now →
      </button>
    </div>
  )
}
