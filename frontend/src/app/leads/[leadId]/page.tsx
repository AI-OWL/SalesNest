'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { getLeadIntelligence } from '@/features/leads/api'
import { useAuthStore } from '@/store/authStore'
import {
  ArrowLeft,
  Loader2,
  Sparkles,
  Target,
  TrendingUp,
  AlertTriangle,
  Globe2,
} from 'lucide-react'

export default function LeadIntelligenceDetailPage() {
  const params = useParams()
  const leadId = typeof params.leadId === 'string' ? params.leadId : ''
  const router = useRouter()
  const { getToken } = useAuthStore()
  const [data, setData] = useState<Record<string, unknown> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!leadId) return
    setLoading(true)
    setError(null)
    try {
      const token = await getToken()
      if (!token) {
        setError('Not authenticated')
        return
      }
      const json = await getLeadIntelligence(leadId, { token })
      setData(json)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [getToken, leadId])

  useEffect(() => {
    void load()
  }, [load])

  const bp = (data?.buyer_persona as Record<string, unknown>) || {}
  const ep = (data?.enriched_profile as Record<string, unknown>) || {}
  const timeline = Array.isArray(data?.intelligence_timeline)
    ? (data?.intelligence_timeline as { at: string; message: string }[])
    : []
  const first = (data?.first_name as string) || ''
  const last = (data?.last_name as string) || ''
  const name = [first, last].filter(Boolean).join(' ') || 'Lead'
  const score =
    typeof data?.ai_score === 'number'
      ? Math.min(100, Math.max(0, data.ai_score as number))
      : typeof bp.buying_probability_score === 'number'
        ? Math.min(100, Math.max(0, bp.buying_probability_score as number))
        : null
  const pending =
    data?.enrichment_status === 'pending' || data?.enrichment_status === 'in_progress'

  const ringStyle =
    score !== null
      ? {
          background: `conic-gradient(var(--primary) ${score * 3.6}deg, rgba(255,255,255,0.08) 0)`,
        }
      : {}

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="mx-auto max-w-5xl space-y-8 px-4 py-8">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/leads">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>
          </div>

          {loading && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading intelligence…
            </div>
          )}
          {error && <p className="text-destructive">{error}</p>}

          {!loading && data && (
            <>
              <div className="persona-header flex flex-col gap-6 border-b border-border/60 pb-8 md:flex-row md:items-center md:justify-between">
                <div className="flex items-start gap-4">
                  <span className="persona-emoji text-5xl" aria-hidden>
                    {(bp.emoji as string) || '🚗'}
                  </span>
                  <div>
                    <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{name}</h1>
                    <p className="persona-name text-lg text-primary">{String(bp.name || '')}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {String(data.source || '')} · {String(data.enrichment_status || '')}
                    </p>
                  </div>
                </div>
                <div className="score-ring relative flex h-28 w-28 shrink-0 items-center justify-center rounded-full p-1">
                  <div
                    className="absolute inset-0 rounded-full"
                    style={ringStyle}
                    aria-hidden
                  />
                  <div className="relative flex h-full w-full flex-col items-center justify-center rounded-full bg-background">
                    <span className="score text-2xl font-bold tabular-nums">
                      {score !== null ? score : '—'}
                    </span>
                    <span className="score-label text-xs text-muted-foreground">score</span>
                  </div>
                </div>
              </div>

              {pending && (
                <Card className="border-amber-500/40 bg-amber-500/5">
                  <CardContent className="py-4 text-sm text-amber-100/90">
                    Analysis in progress… Refresh in a few seconds.
                  </CardContent>
                </Card>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Financial profile</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <Row label="Annual income" value={String(bp.estimated_income || '')} />
                    <Row label="Credit tier" value={String(bp.credit_tier || '')} />
                    <Row label="Credit score" value={String(bp.credit_score_range || '')} />
                    <Row
                      label="Max payment"
                      value={
                        bp.max_payment != null
                          ? `$${Number(bp.max_payment).toLocaleString()}/mo`
                          : ''
                      }
                    />
                    <Row
                      label="Max vehicle"
                      value={
                        bp.max_vehicle_price != null
                          ? `$${Number(bp.max_vehicle_price).toLocaleString()}`
                          : ''
                      }
                    />
                    <Row label="Down payment" value={String(bp.down_payment_rec || '')} />
                    <Row label="Term rec" value={String(bp.finance_term_rec || '')} />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Vehicle match</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <Row label="Best match" value={String(bp.top_vehicle_match || '')} />
                    <p className="text-muted-foreground">{String(bp.why_vehicle || '')}</p>
                    <div>
                      <div className="text-xs font-medium text-muted-foreground">Alternatives</div>
                      <ul className="mt-1 list-inside list-disc text-foreground/90">
                        {(Array.isArray(bp.alternatives) ? bp.alternatives : []).map((a, i) => (
                          <li key={i}>{String(a)}</li>
                        ))}
                      </ul>
                    </div>
                    <Row label="Trim rec" value={String(bp.trim_rec || '')} />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Buyer psychology</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <Row label="Personality" value={String(bp.personality_type || '')} />
                    <Row label="Communication" value={String(bp.communication_pref || '')} />
                    <Row label="Decision style" value={String(bp.decision_style || '')} />
                    <div>
                      <div className="text-xs font-medium text-muted-foreground">Objections</div>
                      <ol className="mt-1 list-decimal space-y-1 pl-4">
                        {(Array.isArray(bp.likely_objections) ? bp.likely_objections : []).map(
                          (o, i) => (
                            <li key={i}>{String(o)}</li>
                          )
                        )}
                      </ol>
                    </div>
                    <Row
                      label="Competing"
                      value={(Array.isArray(bp.competing_brands) ? bp.competing_brands : []).join(
                        ', '
                      )}
                    />
                    <Row label="Risk" value={String(bp.competitor_risk || '')} />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Rep coaching</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div>
                      <div className="text-xs font-medium text-muted-foreground">Opening line</div>
                      <p className="mt-1 rounded-md bg-muted/30 p-2 text-foreground/95">
                        {String(bp.opening_line || '')}
                      </p>
                    </div>
                    <Row label="Key question" value={String(bp.key_question || '')} />
                    <Row label="Rapport" value={String(bp.rapport_topic || '')} />
                    <Row label="Avoid" value={String(bp.avoid || '')} />
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <TrendingUp className="h-4 w-4" />
                    Deal intelligence
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div className="flex flex-wrap gap-6">
                    <div>
                      <span className="text-muted-foreground">Close probability</span>
                      <div className="text-lg font-semibold">
                        {score !== null ? `${score}%` : '—'}
                      </div>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Days to close (est.)</span>
                      <div className="text-lg font-semibold">
                        {bp.days_to_close_est != null ? `~${bp.days_to_close_est}` : '—'}
                      </div>
                    </div>
                  </div>
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
                    <div className="flex items-center gap-2 text-emerald-200">
                      <Sparkles className="h-4 w-4" />
                      Deal maker
                    </div>
                    <p className="mt-2 text-foreground/90">{String(bp.deal_maker || '')}</p>
                  </div>
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                    <div className="flex items-center gap-2 text-amber-200">
                      <AlertTriangle className="h-4 w-4" />
                      Deal breaker
                    </div>
                    <p className="mt-2 text-foreground/90">{String(bp.deal_breaker || '')}</p>
                  </div>
                  <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3">
                    <div className="flex items-center gap-2 text-sky-200">
                      <Globe2 className="h-4 w-4" />
                      Local context
                    </div>
                    <p className="mt-2 text-foreground/90">{String(bp.local_context || '')}</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Next action</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  <Button asChild>
                    <Link href={`/training/preparation?mode=lead&leadId=${leadId}`}>
                      <Target className="mr-2 h-4 w-4" />
                      Practice this call first
                    </Link>
                  </Button>
                  <Button variant="outline" onClick={() => router.push('/leads')}>
                    Log contact (CRM)
                  </Button>
                </CardContent>
                <CardContent className="pt-0 text-xs text-muted-foreground">
                  Recommended: call within two hours when score is high.
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Activity timeline</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {timeline.length === 0 && (
                    <p className="text-muted-foreground">No events yet.</p>
                  )}
                  {timeline.map((t, i) => (
                    <div key={i} className="flex gap-2 border-l-2 border-primary/40 pl-3">
                      <span className="text-xs text-muted-foreground">{t.at}</span>
                      <span>{t.message}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {(ep.job_title || ep.employer || ep.age_range) && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Enrichment signals</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
                    {ep.job_title && <Row label="Job title" value={String(ep.job_title)} />}
                    {ep.employer && <Row label="Employer" value={String(ep.employer)} />}
                    {ep.age_range && <Row label="Age range" value={String(ep.age_range)} />}
                    {ep.estimated_income_range && (
                      <Row label="Income (est.)" value={String(ep.estimated_income_range)} />
                    )}
                    {ep.enrichment_confidence != null && (
                      <Row
                        label="Confidence"
                        value={`${Math.round(Number(ep.enrichment_confidence) * 100)}%`}
                      />
                    )}
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium text-foreground">{value}</span>
    </div>
  )
}
