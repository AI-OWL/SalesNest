'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  getLeadPipeline,
  getLeadPipelineStats,
  type PipelineLeadRow,
} from '@/features/leads/api'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'
import {
  Flame,
  Link2,
  Loader2,
  Phone,
  Plus,
  Snowflake,
  Sparkles,
  Sun,
  Target,
} from 'lucide-react'

type PriorityFilter = 'all' | 'hot' | 'warm' | 'cold'
type SourceFilter = 'all' | 'facebook' | 'instagram' | 'tiktok' | 'google_ads' | 'manual'

function relativeTime(iso: string | null): string {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  const m = Math.max(0, Math.floor((Date.now() - t) / 60000))
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

function priorityFromRow(row: PipelineLeadRow): 'hot' | 'warm' | 'cold' {
  const p = (row.priority || '').toLowerCase()
  if (p === 'hot' || p === 'warm' || p === 'cold') return p
  const s = row.ai_score
  if (typeof s === 'number') {
    if (s >= 75) return 'hot'
    if (s >= 45) return 'warm'
  }
  return 'cold'
}

export default function LeadsIntelligencePage() {
  const router = useRouter()
  const { getToken } = useAuthStore()
  const [rows, setRows] = useState<PipelineLeadRow[]>([])
  const [stats, setStats] = useState({
    today_leads: 0,
    hot_leads: 0,
    avg_score: 0,
    response_minutes: 3,
    total_in_view: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all')
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all')

  const load = useCallback(async () => {
    try {
      setError(null)
      const token = await getToken()
      if (!token) {
        setError('Not authenticated')
        return
      }
      const [pipe, st] = await Promise.all([
        getLeadPipeline({ token, limit: 200 }),
        getLeadPipelineStats({ token }),
      ])
      setRows(pipe.leads || [])
      setStats(st)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [getToken])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const id = setInterval(() => {
      void load()
    }, 60_000)
    return () => clearInterval(id)
  }, [load])

  useEffect(() => {
    const pending = rows.filter(
      r => r.enrichment_status === 'pending' || r.enrichment_status === 'in_progress'
    )
    if (pending.length === 0) return
    const id = setInterval(() => void load(), 5000)
    return () => clearInterval(id)
  }, [rows, load])

  const filtered = useMemo(() => {
    let list = [...rows]
    if (priorityFilter !== 'all') {
      list = list.filter(r => priorityFromRow(r) === priorityFilter)
    }
    if (sourceFilter !== 'all') {
      list = list.filter(r => (r.source || '').toLowerCase() === sourceFilter)
    }
    list.sort((a, b) => {
      const sa = typeof a.ai_score === 'number' ? a.ai_score : -1
      const sb = typeof b.ai_score === 'number' ? b.ai_score : -1
      return sb - sa
    })
    return list
  }, [rows, priorityFilter, sourceFilter])

  const borderFor = (row: PipelineLeadRow) => {
    const p = priorityFromRow(row)
    if (p === 'hot') return 'border-l-red-500'
    if (p === 'warm') return 'border-l-amber-500'
    return 'border-l-sky-500'
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
                Lead Intelligence
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Premium buyer signals — not a spreadsheet.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href="/leads/import">
                  <Plus className="mr-2 h-4 w-4" />
                  Add
                </Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/leads/connect">
                  <Link2 className="mr-2 h-4 w-4" />
                  Connect
                </Link>
              </Button>
            </div>
          </div>

          <Card className="border-border/60 bg-gradient-to-br from-zinc-950/40 to-zinc-900/20">
            <CardContent className="flex flex-wrap gap-6 py-4 text-sm">
              <div>
                <div className="text-muted-foreground">Today</div>
                <div className="text-xl font-semibold tabular-nums">{stats.today_leads}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Hot</div>
                <div className="text-xl font-semibold tabular-nums text-red-400">{stats.hot_leads}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Avg score</div>
                <div className="text-xl font-semibold tabular-nums">{stats.avg_score}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Response</div>
                <div className="text-xl font-semibold tabular-nums">{stats.response_minutes}m</div>
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', 'All'],
                  ['hot', 'Hot'],
                  ['warm', 'Warm'],
                  ['cold', 'Cold'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPriorityFilter(k)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition',
                    priorityFilter === k
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border/60 text-muted-foreground hover:bg-muted/40'
                  )}
                >
                  {k === 'hot' && <Flame className="mr-1 inline h-3.5 w-3.5 text-red-400" />}
                  {k === 'warm' && <Sun className="mr-1 inline h-3.5 w-3.5 text-amber-400" />}
                  {k === 'cold' && <Snowflake className="mr-1 inline h-3.5 w-3.5 text-sky-400" />}
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', 'All sources'],
                  ['facebook', 'Facebook'],
                  ['instagram', 'Instagram'],
                  ['tiktok', 'TikTok'],
                  ['google_ads', 'Google'],
                  ['manual', 'Manual'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSourceFilter(k)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs transition',
                    sourceFilter === k
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-border/50 text-muted-foreground hover:bg-muted/30'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {loading && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading intelligence…
            </div>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}

          {!loading && filtered.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center">
                <p className="text-muted-foreground">No leads match these filters.</p>
                <Button className="mt-4" variant="secondary" asChild>
                  <Link href="/leads/connect">Connect lead sources</Link>
                </Button>
              </CardContent>
            </Card>
          )}

          <div className="space-y-4">
            {filtered.map(row => {
              const name =
                [row.first_name, row.last_name].filter(Boolean).join(' ') || 'Lead'
              const analyzing =
                row.enrichment_status === 'pending' || row.enrichment_status === 'in_progress'
              const score =
                typeof row.ai_score === 'number' ? Math.min(100, Math.max(0, row.ai_score)) : null
              return (
                <Card
                  key={row.id}
                  className={cn(
                    'overflow-hidden border-l-4 border-border/50 bg-card/80 backdrop-blur',
                    borderFor(row)
                  )}
                >
                  <CardContent className="space-y-4 p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-lg">{row.persona_emoji || '🚗'}</span>
                          <span className="font-medium">
                            {row.persona_name || 'Analysis in progress…'}
                          </span>
                          {score !== null && (
                            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">
                              Score {score}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {name}
                          {row.created_at && (
                            <>
                              {' '}
                              · {relativeTime(row.created_at)} · {row.source}
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="text-sm text-foreground/90">
                      {row.top_vehicle_match && (
                        <span className="font-medium">{row.top_vehicle_match}</span>
                      )}
                      {row.estimated_credit_tier && (
                        <span className="text-muted-foreground">
                          {' '}
                          · {row.estimated_credit_tier}
                        </span>
                      )}
                      {row.max_vehicle_price != null && row.max_vehicle_price > 0 && (
                        <span className="text-muted-foreground">
                          {' '}
                          · ~${Math.round(row.max_vehicle_price).toLocaleString()} affordability
                        </span>
                      )}
                    </div>

                    <div className="rounded-lg border border-border/60 bg-muted/20 p-3 text-sm">
                      {analyzing ? (
                        <p className="text-amber-200/90">Analysis in progress…</p>
                      ) : (
                        <p className="text-foreground/90">
                          {row.one_line_summary || 'Intelligence preview will appear here.'}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                        {row.estimated_annual_income && (
                          <span>Income est: {row.estimated_annual_income}</span>
                        )}
                        {row.estimated_credit_tier && (
                          <span>Credit: {row.estimated_credit_tier}</span>
                        )}
                        {row.max_vehicle_price != null && row.max_vehicle_price > 0 && (
                          <span>
                            Afford: $
                            {Math.round(row.max_vehicle_price).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => router.push(`/leads/${row.id}`)}
                      >
                        <Sparkles className="mr-2 h-4 w-4" />
                        Full Profile
                      </Button>
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/training/preparation?mode=lead&leadId=${row.id}`}>
                          <Target className="mr-2 h-4 w-4" />
                          Practice Call
                        </Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => router.push(`/leads/${row.id}`)}
                      >
                        <Phone className="mr-2 h-4 w-4" />
                        Call Script
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
