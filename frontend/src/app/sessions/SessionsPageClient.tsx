'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/store/authStore'
import { authFetch } from '@/lib/api/authFetch'
import {
  trainingSessionsListQueryKey,
  TRAINING_SESSIONS_LIST_STALE_MS,
} from '@/features/training/dashboardQuery'
import { fetchTrainingSessionsList } from '@/features/training/fetchTrainingSessionsList'
import { useGamificationStore } from '@/store/gamificationStore'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Search,
  Clock,
  User,
  ChevronRight,
  Trophy,
  Zap,
  Calendar,
  ClipboardList,
  FileText,
  MessagesSquare,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { motion } from 'framer-motion'
import { DataTablePagination } from '@/components/ui/data-table-pagination'

// ── Types ────────────────────────────────────────────────────────────────────

interface Session {
  id: string
  title: string
  description: string
  durationSeconds: number
  date: string
  score: number | null   // null = not scored
  company?: string
  xp?: number
  type?: 'AI' | 'Lead'
  /** From API `status` (e.g. completed) */
  status?: string
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Fix: never show "0m 0s". If < 60s, show "< 1m", else show "Nm"
 */
function formatDuration(seconds: number): string {
  if (!seconds || seconds < 60) return '< 1m'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return s > 0 ? `${m}m ${s}s` : `${m}m`
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function calculateXP(score: number | null): number {
  if (!score) return 0
  if (score >= 90) return 150; if (score >= 80) return 120
  if (score >= 70) return 90; if (score >= 60) return 60; return 40
}

function mapBackendSessionsToRows(
  backendSessions: Record<string, unknown>[],
  leadsMap: Map<string, Record<string, unknown>>,
): Session[] {
  return backendSessions.map((s, idx) => {
    const raw = s as Record<string, unknown>
    const leadIdRaw = raw.lead_id ?? raw.leadId
    const leadId = leadIdRaw != null && String(leadIdRaw).trim() !== '' ? String(leadIdRaw) : ''
    const lead = leadId ? leadsMap.get(leadId) : undefined
    const leadSource =
      (typeof raw.lead_source === 'string' ? raw.lead_source : '') ||
      (lead && typeof lead.source === 'string' ? (lead.source as string) : '')
    const rawScore =
      (typeof s.overall_score === 'number' ? s.overall_score : null) ??
      (typeof s.score === 'number' ? s.score : null)
    const score = rawScore != null && rawScore > 0 ? Math.round(rawScore) : null
    const meta = (raw.metadata ?? s.metadata) as Record<string, unknown> | null | undefined
    /**
     * Playground / library scenarios must not override real lead sessions. If `lead_id`
     * is set, the row is a lead-backed session (or AI-practice synthetic lead, handled below).
     */
    const isPlayground = meta?.mode === 'playground' && !leadId
    /**
     * Only synthetic AI-practice leads use source `ai_practice`. Do not use
     * metadata.flow — it can be wrong and hides real “Lead” training sessions.
     */
    const isAiPracticeLead = leadId && leadSource === 'ai_practice'
    const apiName = typeof s.lead_display_name === 'string' ? s.lead_display_name.trim() : ''
    const apiCompany = typeof s.lead_company_name === 'string' ? s.lead_company_name.trim() : ''

    let title: string
    let company: string
    let type: 'AI' | 'Lead'

    /** Playground scenarios are the same product surface as AI practice — one type + badge. */
    if (isPlayground) {
      title = typeof meta?.scenario_title === 'string' ? meta.scenario_title : 'AI Practice Session'
      company = 'AI Practice'
      type = 'AI'
    } else if (isAiPracticeLead) {
      type = 'AI'
      title =
        meta && typeof meta.scenario_title === 'string'
          ? meta.scenario_title
          : apiName || 'AI Practice Session'
      company = 'AI Practice'
    } else if (leadId) {
      type = 'Lead'
      if (apiName) {
        title = apiName
        company = apiCompany || (typeof lead?.company_name === 'string' ? lead.company_name : '') || '—'
      } else if (lead && typeof lead.full_name === 'string' && lead.full_name.trim()) {
        title = lead.full_name.trim()
        company = (typeof lead.company_name === 'string' && lead.company_name) || 'Company'
      } else if (lead && typeof lead.first_name === 'string') {
        title = `${lead.first_name} ${typeof lead.last_name === 'string' ? lead.last_name : ''}`.trim()
        company = (typeof lead.company_name === 'string' && lead.company_name) || 'Company'
      } else {
        title = 'Lead session'
        company = apiCompany || '—'
      }
    } else {
      title =
        meta && typeof meta.scenario_title === 'string'
          ? meta.scenario_title
          : 'AI Practice Session'
      company = 'AI Practice'
      type = 'AI'
    }

    const strengths = s.strengths as string[] | undefined
    const feedback = s.feedback as string | undefined
    const description = s.description as string | undefined

    return {
      id: String(s.id ?? s.session_id ?? idx),
      title,
      company,
      type,
      description: feedback || description || strengths?.[0] || '',
      durationSeconds: Number(s.duration_seconds ?? s.duration ?? 0) || 0,
      date: String(s.created_at ?? s.started_at ?? new Date().toISOString()),
      score,
      xp: calculateXP(score),
      status: typeof raw.status === 'string' ? raw.status : '',
    }
  })
}

/**
 * Score display: null → neutral chip; scored → tiered pill (readable in light + dark).
 */
function ScoreDisplay({ score }: { score: number | null }) {
  if (score === null) {
    return (
      <span
        className={cn(
          'inline-flex items-center rounded-md border border-border bg-muted/40 px-2 py-1',
          'text-[11px] font-semibold tabular-nums text-muted-foreground',
        )}
      >
        Unscored
      </span>
    )
  }
  const tier =
    score >= 75
      ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
      : score >= 50
        ? 'border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300'
        : 'border-red-500/20 bg-red-500/10 text-red-700 dark:text-red-400'
  return (
    <span
      className={cn(
        'inline-flex min-w-[3.25rem] items-center justify-center rounded-md border px-2 py-1',
        'text-sm font-bold tabular-nums',
        tier,
      )}
    >
      {score}%
    </span>
  )
}

const TYPE_STYLES: Record<
  'AI' | 'Lead',
  { label: string; badgeClass: string; avatarClass: string }
> = {
  AI: {
    label: 'AI',
    badgeClass:
      'bg-sky-500/12 text-sky-700 ring-1 ring-inset ring-sky-500/20 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/25',
    avatarClass: 'bg-sky-500/15 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200',
  },
  Lead: {
    label: 'Lead',
    badgeClass:
      'bg-amber-500/12 text-amber-900 ring-1 ring-inset ring-amber-500/20 dark:bg-amber-500/15 dark:text-amber-200 dark:ring-amber-500/30',
    avatarClass: 'bg-amber-500/15 text-amber-950 dark:bg-amber-500/20 dark:text-amber-100',
  },
}

/** Stable empty list so React Query's `data ?? []` does not allocate a new [] every render (fixes infinite useEffect). */
const EMPTY_SESSIONS: Record<string, unknown>[] = []

// ── Page ─────────────────────────────────────────────────────────────────────

export default function SessionsPage() {
  const router = useRouter()
  const { user } = useAuthStore()
  const { summary } = useGamificationStore()

  const [searchQuery, setSearchQuery] = useState('')
  const [leadsMap, setLeadsMap] = useState<Map<string, Record<string, unknown>>>(() => new Map())
  const [activeFilter, setActiveFilter] = useState('All')
  const [sessionsPage, setSessionsPage] = useState(1)
  const SESSIONS_PER_PAGE = 10

  const {
    data: sessionsQueryData,
    isPending: sessionsQueryPending,
    isError: sessionsQueryError,
    error: sessionsQueryErr,
  } = useQuery({
    queryKey: trainingSessionsListQueryKey(user?.id),
    queryFn: ({ signal }) => fetchTrainingSessionsList(signal),
    enabled: Boolean(user?.id),
    staleTime: TRAINING_SESSIONS_LIST_STALE_MS,
    gcTime: 15 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  })

  const backendSessions = sessionsQueryData ?? EMPTY_SESSIONS

  useEffect(() => {
    if (!backendSessions.length) {
      setLeadsMap(new Map())
      return
    }
    const leadIds = [
      ...new Set(
        backendSessions
          .map((s) => {
            const r = s as Record<string, unknown>
            const id = r.lead_id ?? r.leadId
            return id != null && String(id).trim() !== '' ? String(id) : ''
          })
          .filter(Boolean),
      ),
    ]
    if (leadIds.length === 0) {
      setLeadsMap(new Map())
      return
    }

    let cancelled = false
    const ac = new AbortController()
    const batchSignal =
      typeof AbortSignal !== 'undefined' && 'any' in AbortSignal
        ? AbortSignal.any([AbortSignal.timeout(30_000), ac.signal])
        : ac.signal

    void (async () => {
      try {
        const chunkSize = 50
        const next = new Map<string, Record<string, unknown>>()
        for (let i = 0; i < leadIds.length; i += chunkSize) {
          if (cancelled) return
          const chunk = leadIds.slice(i, i + chunkSize)
          const batchRes = await authFetch<{ leads?: Record<string, Record<string, unknown>> }>(
            `/api/intelligence/leads/batch?ids=${chunk.join(',')}`,
            { signal: batchSignal },
          )
          if (cancelled) return
          if (batchRes.data?.leads) {
            Object.entries(batchRes.data.leads).forEach(([id, lead]) => next.set(id, lead))
          }
        }
        if (!cancelled) setLeadsMap(next)
      } catch {
        /* batch is optional enrichment */
      }
    })()

    return () => {
      cancelled = true
      ac.abort()
    }
  }, [backendSessions])

  const sessions = useMemo(
    () => mapBackendSessionsToRows(backendSessions, leadsMap),
    [backendSessions, leadsMap],
  )

  const loading = sessionsQueryPending
  const error =
    sessionsQueryError && sessionsQueryErr instanceof Error
      ? sessionsQueryErr.message
      : sessionsQueryError
        ? 'Failed to load sessions'
        : null

  // ── Derived ──
  const scoredSessions = sessions.filter(s => s.score !== null)
  const avgScore = scoredSessions.length > 0
    ? Math.round(scoredSessions.reduce((sum, s) => sum + (s.score ?? 0), 0) / scoredSessions.length)
    : 0
  const totalAvgSecs = sessions.length > 0
    ? Math.round(sessions.reduce((sum, s) => sum + s.durationSeconds, 0) / sessions.length)
    : 0

  const stats = {
    totalSessions: summary?.total_sessions ?? sessions.length,
    avgScore: avgScore > 0 ? `${avgScore}%` : '—',
    avgDuration: totalAvgSecs > 0 ? formatDuration(totalAvgSecs) : '—',
    totalXp: (summary?.xp_total ?? 0).toLocaleString(),
  }

  const filteredSessions = sessions.filter(s => {
    const q = searchQuery.toLowerCase()
    const matchSearch = s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)
    if (!matchSearch) return false
    if (activeFilter === 'All') return true
    if (activeFilter === 'AI') return s.type === 'AI'
    if (activeFilter === 'Lead') return s.type === 'Lead'
    return true
  })

  const sessionsTotalPages = Math.max(1, Math.ceil(filteredSessions.length / SESSIONS_PER_PAGE))
  const paginatedSessions = useMemo(() => {
    const start = (sessionsPage - 1) * SESSIONS_PER_PAGE
    return filteredSessions.slice(start, start + SESSIONS_PER_PAGE)
  }, [filteredSessions, sessionsPage])

  useEffect(() => {
    setSessionsPage(1)
  }, [searchQuery, activeFilter])

  useEffect(() => {
    if (sessionsPage > sessionsTotalPages) setSessionsPage(sessionsTotalPages)
  }, [sessionsPage, sessionsTotalPages])

  const FILTERS = ['All', 'AI', 'Lead'] as const

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="mx-auto w-full max-w-[1380px] space-y-6 p-6 pb-10">

          {/* Header */}
          <PageHeader
            title="Sessions"
            subtitle="Review your training history and performance"
            icon={<ClipboardList className="w-5 h-5" style={{ color: 'var(--sn-red)' }} />}
          />

          {/* Stats row */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="rounded-xl border p-4 grid grid-cols-2 md:grid-cols-4 gap-4"
            style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
          >
            {[
              { label: 'Total Sessions', value: stats.totalSessions, icon: <User className="w-3.5 h-3.5" /> },
              { label: 'Avg Score', value: stats.avgScore, icon: <Trophy className="w-3.5 h-3.5" /> },
              { label: 'Avg Duration', value: stats.avgDuration, icon: <Clock className="w-3.5 h-3.5" /> },
              { label: 'Total XP', value: stats.totalXp, icon: <Zap className="w-3.5 h-3.5" /> },
            ].map(({ label, value, icon }) => (
              <div key={label} className="text-center">
                <div className="flex items-center justify-center gap-1 mb-1" style={{ color: 'var(--sn-text-2)' }}>
                  {icon}
                  <span className="text-[10px] font-semibold uppercase tracking-wide">{label}</span>
                </div>
                <p className="text-xl font-bold text-foreground">{value}</p>
              </div>
            ))}
          </motion.div>

          {/* Filters + search */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex gap-1.5 flex-wrap">
              {FILTERS.map(f => (
                <button
                  key={f}
                  onClick={() => setActiveFilter(f)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all"
                  style={{
                    borderColor: activeFilter === f ? 'var(--sn-red)' : 'var(--sn-border)',
                    background: activeFilter === f ? 'var(--sn-red-soft)' : 'transparent',
                    color: activeFilter === f ? 'var(--sn-red)' : 'var(--sn-text-2)',
                  }}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Search sessions..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-9 h-9 text-sm rounded-full"
                style={{ background: 'var(--sn-bg-elevated)', borderColor: 'var(--sn-border)' }}
              />
            </div>
          </div>

          {/* Session table */}
          <div
            className={cn(
              'overflow-hidden rounded-2xl border border-border bg-card',
              'shadow-[0_1px_2px_hsl(var(--foreground)/0.04),0_8px_24px_hsl(var(--foreground)/0.06)]',
              'dark:shadow-[0_1px_2px_hsl(0_0%_0%/0.2),0_8px_28px_hsl(0_0%_0%/0.35)]',
            )}
            style={{ borderColor: 'var(--sn-border)' }}
          >
            {loading ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border bg-muted/70 dark:bg-muted/40">
                      {['Type', 'Session', 'Company', 'Date', 'Duration', 'Score', 'Report', ''].map(h => (
                        <th
                          key={h || 'go'}
                          className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[1, 2, 3, 4, 5, 6].map(i => (
                      <tr key={i} className="border-b border-border/80">
                        <td className="px-4 py-3.5"><div className="h-6 w-14 rounded-md sn-skeleton" /></td>
                        <td className="px-4 py-3.5"><div className="h-4 w-40 rounded sn-skeleton" /></td>
                        <td className="px-4 py-3.5"><div className="h-4 w-28 rounded sn-skeleton" /></td>
                        <td className="px-4 py-3.5"><div className="h-4 w-24 rounded sn-skeleton" /></td>
                        <td className="px-4 py-3.5"><div className="h-4 w-12 rounded sn-skeleton" /></td>
                        <td className="px-4 py-3.5"><div className="h-8 w-14 rounded-md sn-skeleton ml-auto" /></td>
                        <td className="px-2 py-3.5"><div className="h-8 w-24 rounded-md sn-skeleton ml-auto" /></td>
                        <td className="px-2 py-3.5"><div className="h-4 w-4 rounded sn-skeleton ml-auto" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : error ? (
              <div className="p-12 text-center">
                <p className="text-sm mb-4 text-destructive">{error}</p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                >
                  Retry
                </button>
              </div>
            ) : filteredSessions.length === 0 ? (
              <EmptyState
                emoji="📋"
                title={searchQuery ? `No results for "${searchQuery}"` : 'No sessions yet'}
                subtitle={
                  searchQuery
                    ? 'Try a different search term.'
                    : 'Start your first training call to see your history here.'
                }
                action={
                  !searchQuery ? (
                    <button
                      type="button"
                      onClick={() => router.push('/training')}
                      className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                    >
                      Start Training
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto overflow-y-visible">
                  <table className="w-full min-w-0 table-auto border-collapse text-left">
                    <thead>
                      <tr className="border-b border-border bg-muted/70 dark:bg-muted/40">
                        <th className="w-[88px] whitespace-nowrap px-4 py-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                          Type
                        </th>
                        <th className="min-w-[min(200px,28vw)] max-w-[320px] px-4 py-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                          Session
                        </th>
                        <th className="min-w-[100px] max-w-[200px] px-4 py-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                          Company
                        </th>
                        <th className="whitespace-nowrap px-4 py-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                          Date
                        </th>
                        <th className="whitespace-nowrap px-4 py-3.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                          Duration
                        </th>
                        <th className="whitespace-nowrap px-4 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                          Score
                        </th>
                        <th className="whitespace-nowrap px-3 py-3.5 text-right text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                          Actions
                        </th>
                        <th className="w-12 px-2 py-3.5">
                          <span className="sr-only">Open detail</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {paginatedSessions.map((session, i) => {
                        const styles = TYPE_STYLES[session.type ?? 'AI']
                        const initials = session.title
                          .split(' ')
                          .map(w => w[0])
                          .join('')
                          .toUpperCase()
                          .slice(0, 2)
                        const goDetail = () => router.push(`/sessions/${session.id}`)
                        return (
                          <motion.tr
                            key={`s-${session.id}`}
                            role="link"
                            tabIndex={0}
                            aria-label={`Open session: ${session.title}`}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.02 }}
                            className={cn(
                              'group cursor-pointer border-0 transition-colors duration-150',
                              'hover:bg-muted/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                              'dark:hover:bg-muted/25',
                            )}
                            onClick={goDetail}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                goDetail()
                              }
                            }}
                          >
                            <td className="px-4 py-3.5 align-middle">
                              <span
                                className={cn(
                                  'inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                                  styles.badgeClass,
                                )}
                              >
                                {styles.label}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 align-middle">
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={cn(
                                    'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-[11px] font-bold ring-1 ring-border/60',
                                    styles.avatarClass,
                                  )}
                                >
                                  {initials || <User className="h-4 w-4 opacity-70" />}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold leading-snug text-foreground">
                                    {session.title}
                                  </p>
                                  {session.xp != null && session.xp > 0 && (
                                    <span className="mt-0.5 inline-flex items-center rounded-md bg-xp/10 px-1.5 py-0.5 text-[10px] font-bold text-xp ring-1 ring-xp/20">
                                      +{session.xp} XP
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 align-middle">
                              <span className="line-clamp-2 text-sm leading-snug text-muted-foreground">
                                {session.company ?? '—'}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 text-sm tabular-nums text-muted-foreground">
                                <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground/80" />
                                {formatDate(session.date)}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 text-sm tabular-nums text-muted-foreground">
                                <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground/80" />
                                {formatDuration(session.durationSeconds)}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 align-middle text-right">
                              <div className="flex justify-end">
                                <ScoreDisplay score={session.score} />
                              </div>
                            </td>
                            <td
                              className="whitespace-nowrap px-3 py-3.5 align-middle text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {session.status === 'completed' && (
                                <div className="flex flex-nowrap justify-end gap-2">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 shrink-0 gap-1 border-2 px-2.5 text-xs font-semibold shadow-sm transition-colors hover:opacity-95"
                                    style={{
                                      borderColor: 'var(--sn-streak-border)',
                                      background: 'var(--sn-streak-bg)',
                                      color: 'var(--sn-streak)',
                                    }}
                                    onClick={() => router.push(`/training/${session.id}/report`)}
                                  >
                                    <FileText className="h-3.5 w-3.5 opacity-80" aria-hidden />
                                    Report
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 shrink-0 gap-1 border-2 px-2.5 text-xs font-semibold shadow-sm transition-colors hover:opacity-95"
                                    style={{
                                      borderColor: 'var(--sn-red-border)',
                                      background: 'var(--sn-red-soft)',
                                      color: 'var(--sn-red)',
                                    }}
                                    onClick={() =>
                                      router.push(`/deals/debrief?session_id=${session.id}`)
                                    }
                                  >
                                    <MessagesSquare className="h-3.5 w-3.5 opacity-80" aria-hidden />
                                    Debrief
                                  </Button>
                                </div>
                              )}
                            </td>
                            <td className="px-2 py-3.5 align-middle text-muted-foreground">
                              <ChevronRight className="mx-auto h-4 w-4 opacity-35 transition-opacity group-hover:opacity-90" />
                            </td>
                          </motion.tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <DataTablePagination
                  currentPage={sessionsPage}
                  totalPages={sessionsTotalPages}
                  totalItems={filteredSessions.length}
                  itemsPerPage={SESSIONS_PER_PAGE}
                  onPageChange={setSessionsPage}
                />
              </>
            )}
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
