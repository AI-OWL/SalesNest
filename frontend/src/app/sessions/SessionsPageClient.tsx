'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/store/authStore'
import { authFetch } from '@/lib/api/authFetch'
import { trainingSessionsListQueryKey } from '@/features/training/dashboardQuery'
import { useGamificationStore } from '@/store/gamificationStore'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Search, Clock, User, ChevronRight, Trophy, Zap, Calendar, ClipboardList } from 'lucide-react'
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

/** Normalize list payload whether the API returns a raw array or a wrapped object. */
function normalizeSessionsPayload(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return raw as Record<string, unknown>[]
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>
    if (Array.isArray(o.sessions)) return o.sessions as Record<string, unknown>[]
    if (Array.isArray(o.items)) return o.items as Record<string, unknown>[]
    if (Array.isArray(o.data)) return o.data as Record<string, unknown>[]
  }
  return []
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
 * Score display: null/0 → "—" badge instead of "0%"
 */
function ScoreDisplay({ score }: { score: number | null }) {
  if (score === null) {
    return <span className="text-xs font-medium px-1.5 py-0.5 rounded"
      style={{ background: 'var(--sn-bg-elevated)', color: 'var(--sn-text-3)' }}>Unscored</span>
  }
  const color = score >= 75 ? 'var(--sn-green)' : score >= 50 ? 'var(--sn-gold)' : 'var(--sn-red)'
  return <span className="text-lg font-bold" style={{ color }}>{score}%</span>
}

const TYPE_BADGE: Record<'AI' | 'Lead', { label: string; bg: string; text: string }> = {
  AI:   { label: 'AI',   bg: 'rgba(59,130,246,0.12)', text: '#3B82F6' },
  Lead: { label: 'Lead', bg: 'rgba(245,158,11,0.12)', text: '#F59E0B' },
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

  const SESSIONS_LIST_STALE_MS = 30_000

  const {
    data: sessionsQueryData,
    isPending: sessionsQueryPending,
    isError: sessionsQueryError,
    error: sessionsQueryErr,
  } = useQuery({
    queryKey: trainingSessionsListQueryKey(user?.id),
    queryFn: async ({ signal }) => {
      const listRes = await authFetch<unknown>('/api/training/sessions', {
        signal:
          typeof AbortSignal !== 'undefined' && 'any' in AbortSignal
            ? AbortSignal.any([signal, AbortSignal.timeout(60_000)])
            : signal,
      })
      if (listRes.error || listRes.data == null) {
        throw new Error(listRes.error || 'Failed to fetch sessions')
      }
      return normalizeSessionsPayload(listRes.data)
    },
    enabled: Boolean(user?.id),
    staleTime: SESSIONS_LIST_STALE_MS,
    gcTime: 5 * 60_000,
    refetchOnMount: 'always',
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
        <div className="p-6 max-w-5xl mx-auto space-y-6 pb-10">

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
            className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
            style={{ borderColor: 'var(--sn-border)' }}
          >
            {loading ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left">
                  <thead>
                    <tr className="border-b border-border bg-muted/60">
                      {['Type', 'Session', 'Company', 'Date', 'Duration', 'Score', 'Report', ''].map(h => (
                        <th
                          key={h || 'go'}
                          className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[1, 2, 3, 4, 5, 6].map(i => (
                      <tr key={i} className="border-b border-border/60">
                        <td className="px-4 py-3"><div className="h-6 w-14 rounded-md sn-skeleton" /></td>
                        <td className="px-4 py-3"><div className="h-4 w-40 rounded sn-skeleton" /></td>
                        <td className="px-4 py-3"><div className="h-4 w-28 rounded sn-skeleton" /></td>
                        <td className="px-4 py-3"><div className="h-4 w-24 rounded sn-skeleton" /></td>
                        <td className="px-4 py-3"><div className="h-4 w-12 rounded sn-skeleton" /></td>
                        <td className="px-4 py-3"><div className="h-6 w-10 rounded sn-skeleton" /></td>
                        <td className="px-2 py-3"><div className="h-8 w-20 rounded-md sn-skeleton ml-auto" /></td>
                        <td className="px-4 py-3"><div className="h-4 w-4 rounded sn-skeleton ml-auto" /></td>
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
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] text-left">
                    <thead>
                      <tr className="border-b border-border bg-muted/60">
                        <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Type
                        </th>
                        <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Session
                        </th>
                        <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Company
                        </th>
                        <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Date
                        </th>
                        <th className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Duration
                        </th>
                        <th className="px-4 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Score
                        </th>
                        <th className="px-2 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Report
                        </th>
                        <th className="w-10 px-2 py-3.5" aria-hidden />
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedSessions.map((session, i) => {
                        const badge = TYPE_BADGE[session.type ?? 'AI']
                        const initials = session.title
                          .split(' ')
                          .map(w => w[0])
                          .join('')
                          .toUpperCase()
                          .slice(0, 2)
                        return (
                          <motion.tr
                            key={`s-${session.id}`}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.02 }}
                            className="cursor-pointer border-b border-border/50 transition-colors last:border-0 hover:bg-muted/50"
                            onClick={() => router.push(`/sessions/${session.id}`)}
                          >
                            <td className="px-4 py-3 align-middle">
                              {badge && (
                                <span
                                  className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                  style={{ background: badge.bg, color: badge.text }}
                                >
                                  {badge.label}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 align-middle">
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-[10px] font-bold"
                                  style={{
                                    background: badge ? badge.bg.replace('0.12', '0.22') : 'var(--sn-bg-elevated)',
                                    color: badge?.text,
                                  }}
                                >
                                  {initials || <User className="h-4 w-4 opacity-70" />}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-foreground">{session.title}</p>
                                  {session.xp != null && session.xp > 0 && (
                                    <p className="text-[10px] font-semibold text-xp">+{session.xp} XP</p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 align-middle">
                              <span className="line-clamp-2 text-sm text-muted-foreground">
                                {session.company ?? '—'}
                              </span>
                            </td>
                            <td className="px-4 py-3 align-middle whitespace-nowrap">
                              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                                <Calendar className="h-3.5 w-3.5 shrink-0 opacity-70" />
                                {formatDate(session.date)}
                              </span>
                            </td>
                            <td className="px-4 py-3 align-middle whitespace-nowrap">
                              <span className="flex items-center gap-1.5 text-sm tabular-nums text-muted-foreground">
                                <Clock className="h-3.5 w-3.5 shrink-0 opacity-70" />
                                {formatDuration(session.durationSeconds)}
                              </span>
                            </td>
                            <td className="px-4 py-3 align-middle text-right">
                              <ScoreDisplay score={session.score} />
                            </td>
                            <td
                              className="px-2 py-3 align-middle text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {session.status === 'completed' && (
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 text-xs"
                                    onClick={() => router.push(`/training/${session.id}/report`)}
                                  >
                                    View report
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 text-xs"
                                    onClick={() =>
                                      router.push(`/deals/debrief?session_id=${session.id}`)
                                    }
                                  >
                                    Debrief
                                  </Button>
                                </div>
                              )}
                            </td>
                            <td className="px-2 py-3 align-middle text-muted-foreground">
                              <ChevronRight className="mx-auto h-4 w-4 opacity-40" />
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
