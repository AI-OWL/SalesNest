'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { Input } from '@/components/ui/input'
import { Search, Clock, User, ChevronRight, Trophy, Zap, Calendar, ClipboardList } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { motion } from 'framer-motion'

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
  type?: 'AI' | 'Lead' | 'Playground'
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

const TYPE_BADGE: Record<string, { label: string; bg: string; text: string }> = {
  AI:         { label: 'AI',          bg: 'rgba(59,130,246,0.12)', text: '#3B82F6' },
  Lead:       { label: 'Lead',        bg: 'rgba(245,158,11,0.12)', text: '#F59E0B' },
  Playground: { label: 'Playground',  bg: 'rgba(139,92,246,0.12)', text: '#8B5CF6' },
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function SessionsPage() {
  const router = useRouter()
  const { user, getToken } = useAuthStore()
  const { summary } = useGamificationStore()

  const [searchQuery, setSearchQuery] = useState('')
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeFilter, setActiveFilter] = useState('All Sessions')

  useEffect(() => {
    if (!user) return
    const fetchSessions = async () => {
      try {
        setLoading(true); setError(null)
        const token = await getToken()
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

        const response = await fetch(`${apiUrl}/api/training/sessions`, {
          headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        })
        if (!response.ok) throw new Error('Failed to fetch sessions')
        const backendSessions: any[] = await response.json()

        // Batch-fetch leads
        const leadIds = [...new Set(backendSessions.filter(s => s.lead_id).map(s => s.lead_id!))]
        const leadsMap = new Map<string, any>()
        if (leadIds.length > 0) {
          try {
            const batchRes = await fetch(`${apiUrl}/api/intelligence/leads/batch?ids=${leadIds.join(',')}`,
              { headers: { 'Authorization': `Bearer ${token}` } })
            if (batchRes.ok) {
              const bd = await batchRes.json()
              Object.entries(bd.leads || {}).forEach(([id, lead]: [string, any]) => leadsMap.set(id, lead))
            }
          } catch { /* silent */ }
        }

        const filtered = backendSessions.filter(s => {
          if (!s.lead_id) return true
          const lead = leadsMap.get(s.lead_id)
          return lead && lead.user_id && lead.user_id === user?.id
        })

        const transformed: Session[] = filtered.map((s, idx) => {
          const lead = s.lead_id ? leadsMap.get(s.lead_id) : null
          const rawScore = s.overall_score ?? s.score

          // Fix: null/0 score → null (display as Unscored)
          const score = rawScore != null && rawScore > 0 ? Math.round(rawScore) : null

          const isPlayground = s.metadata?.mode === 'playground'
          const isAI = !s.lead_id || lead?.source === 'ai_practice'

          let title: string
          let company: string
          let type: 'AI' | 'Lead' | 'Playground'

          if (isPlayground) {
            title = s.metadata?.scenario_title || 'Playground Session'
            company = 'Playground'; type = 'Playground'
          } else if (lead?.full_name) {
            title = lead.full_name
            company = lead.company_name || 'Company'; type = 'Lead'
          } else if (lead?.first_name) {
            title = `${lead.first_name} ${lead.last_name || ''}`.trim()
            company = lead.company_name || 'Company'; type = 'Lead'
          } else if (isAI) {
            // Fix: don't call it "AI Persona" — use meaningful name
            title = s.metadata?.scenario_title || 'AI Practice Session'
            company = 'AI Practice'; type = 'AI'
          } else {
            // Fallback for sessions with lead_id but lead not found
            title = `Session ${idx + 1}`
            company = '—'; type = 'Lead'
          }

          return {
            id: s.id || s.session_id,
            title, company, type,
            description: s.feedback || s.description || s.strengths?.[0] || '',
            durationSeconds: s.duration_seconds || 0,
            date: s.created_at || s.started_at,
            score,
            xp: calculateXP(score),
          }
        })

        setSessions(transformed)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load sessions')
        setSessions([])
      } finally {
        setLoading(false)
      }
    }
    fetchSessions()
  }, [user, getToken])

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
    if (activeFilter === 'All Sessions') return true
    if (activeFilter === 'Playground') return s.type === 'Playground'
    if (activeFilter === 'AI Training') return s.type === 'AI'
    if (activeFilter === 'Lead Training') return s.type === 'Lead'
    return true
  })

  const FILTERS = ['All Sessions', 'AI Training', 'Lead Training', 'Playground']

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

          {/* Session list */}
          <div className="space-y-2">
            {loading ? (
              [1, 2, 3, 4, 5].map(i => (
                <div key={i} className="rounded-xl border p-4 flex items-center gap-4"
                  style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
                  <div className="w-10 h-10 rounded-xl sn-skeleton flex-shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-40 rounded sn-skeleton" />
                    <div className="h-3 w-56 rounded sn-skeleton" />
                  </div>
                  <div className="h-8 w-12 rounded sn-skeleton" />
                </div>
              ))
            ) : error ? (
              <div className="rounded-xl border p-12 text-center"
                style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
                <p className="text-sm mb-4" style={{ color: 'var(--sn-red)' }}>{error}</p>
                <button onClick={() => window.location.reload()}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
                  style={{ background: 'var(--sn-red)' }}>Retry</button>
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="rounded-xl border"
                style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
                <EmptyState
                  emoji="📋"
                  title={searchQuery ? `No results for "${searchQuery}"` : 'No sessions yet'}
                  subtitle={searchQuery ? 'Try a different search term.' : 'Start your first training call to see your history here.'}
                  action={
                    !searchQuery ? (
                      <button onClick={() => router.push('/training')}
                        className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
                        style={{ background: 'var(--sn-red)' }}>
                        Start Training
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              filteredSessions.map((session, i) => {
                const badge = TYPE_BADGE[session.type ?? 'AI']
                const initials = session.title.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
                return (
                  <motion.div
                    key={`s-${session.id}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className="rounded-xl border p-4 flex items-center gap-4 cursor-pointer group transition-all duration-150"
                    style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
                    onClick={() => router.push(`/sessions/${session.id}`)}
                    onMouseOver={e => {
                      e.currentTarget.style.borderColor = 'var(--sn-border-md)'
                      e.currentTarget.style.transform = 'translateY(-1px)'
                    }}
                    onMouseOut={e => {
                      e.currentTarget.style.borderColor = 'var(--sn-border)'
                      e.currentTarget.style.transform = ''
                    }}
                  >
                    {/* Avatar */}
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                      style={{ background: badge ? badge.bg.replace('0.12', '0.2') : 'var(--sn-bg-elevated)' }}>
                      <span style={{ color: badge?.text }}>{initials || <User className="w-4 h-4" />}</span>
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <h3 className="font-semibold text-sm text-foreground truncate">{session.title}</h3>
                        {badge && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0"
                            style={{ background: badge.bg, color: badge.text }}>
                            {badge.label}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--sn-text-3)' }}>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />{formatDate(session.date)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />{formatDuration(session.durationSeconds)}
                        </span>
                        {session.company && (
                          <span className="hidden md:inline truncate">{session.company}</span>
                        )}
                      </div>
                    </div>

                    {/* Score + XP */}
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <div className="text-right">
                        <ScoreDisplay score={session.score} />
                        {session.xp != null && session.xp > 0 && (
                          <p className="text-[10px] font-semibold mt-0.5" style={{ color: 'var(--sn-gold)' }}>+{session.xp} XP</p>
                        )}
                      </div>
                      <div className="w-7 h-7 rounded-full flex items-center justify-center transition-colors"
                        style={{ background: 'var(--sn-bg-elevated)' }}>
                        <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground" />
                      </div>
                    </div>
                  </motion.div>
                )
              })
            )}
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
