'use client'

import type { CSSProperties } from 'react'
import Link from 'next/link'
import { useCallback, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { usePathname, useRouter } from 'next/navigation'
import { ChevronLeft, Upload } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { defaultAppHomeForRole } from '@/lib/defaultAppHome'
import { fetchCompanyDna, fetchModuleSuggestions, postRegenerateDna, fetchDnaJob } from '@/lib/api/companyDna'
import type { HealthScores, ModuleSuggestion, ObjectionItem, SourceFileType } from '@/types/companyDna'
import { AddContentModal } from '@/components/company-dna/AddContentModal'
import { EditSectionModal, type DnaSectionKey } from '@/components/company-dna/EditSectionModal'
import { CompanyDnaGuideCard } from '@/components/ui/referral-card'
import { cn } from '@/lib/utils'

/** Muted bar + number colour — avoids loud traffic-light UI while staying readable. */
function healthScoreColor(n: number): string {
  if (n >= 80) return 'color-mix(in oklab, var(--blue) 55%, var(--t2))'
  if (n >= 40) return 'var(--t2)'
  if (n > 0) return 'color-mix(in oklab, var(--t2) 75%, var(--t3))'
  return 'var(--t3)'
}

function healthBadge(n: number): { t: string; c: string; bg: string } {
  if (n >= 80) return { t: 'Strong', c: 'var(--t1)', bg: 'color-mix(in oklab, var(--blue) 12%, var(--s4))' }
  if (n >= 60) return { t: 'Needs more', c: 'var(--t2)', bg: 'var(--at)' }
  if (n >= 40) return { t: 'Gap', c: 'var(--t2)', bg: 'var(--at)' }
  return { t: 'Missing', c: 'var(--t2)', bg: 'color-mix(in oklab, var(--r) 10%, var(--s4))' }
}

/** Single-row health strip — short labels for dense layout (matches workspace DNA tone). */
const HEALTH_STRIP: { key: keyof HealthScores; label: string }[] = [
  { key: 'overall', label: 'Overall' },
  { key: 'product', label: 'Product' },
  { key: 'objections', label: 'Objections' },
  { key: 'competitors', label: 'Competitors' },
  { key: 'icp', label: 'Buyers' },
]

function freqStyle(f: ObjectionItem['frequency']) {
  if (f === 'very_common') return { bg: 'var(--rt)', c: 'var(--r)', l: 'Very common' }
  if (f === 'common') return { bg: 'var(--at)', c: 'var(--a)', l: 'Common' }
  return { bg: 'var(--gt)', c: 'var(--g)', l: 'Occasional' }
}

function formatUpdatedDays(iso: string): string {
  const d = new Date(iso)
  const days = Math.floor((Date.now() - d.getTime()) / 86400000)
  if (days <= 0) return 'Updated today'
  if (days === 1) return 'Updated 1 day ago'
  return `Updated ${days} days ago`
}

function fileTypeMeta(t: string | undefined): { label: string; badgeStyle: CSSProperties } {
  const u = (t || 'text').toLowerCase()
  if (u === 'pdf' || u === 'doc')
    return {
      label: u === 'pdf' ? 'PDF' : 'Doc',
      badgeStyle: { background: 'rgba(48,209,88,0.10)', color: '#30D158' },
    }
  if (u === 'call')
    return {
      label: 'Calls',
      badgeStyle: { background: 'rgba(79,142,247,0.09)', color: '#4F8EF7' },
    }
  return {
    label: 'Text',
    badgeStyle: { background: 'rgba(255,255,255,0.06)', color: '#8E8E9A' },
  }
}

export function CompanyDnaPageClient() {
  const router = useRouter()
  const pathname = usePathname()
  const role = useAuthStore((s) => s.role)
  const workspaceBackHref = defaultAppHomeForRole(role)
  const qc = useQueryClient()
  const [addOpen, setAddOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editSection, setEditSection] = useState<DnaSectionKey>('icp')
  const [regenOpen, setRegenOpen] = useState(false)
  const [regenBusy, setRegenBusy] = useState(false)
  const [regenMsg, setRegenMsg] = useState<string | null>(null)

  const { data: dna, isPending } = useQuery({
    queryKey: ['company-dna', 'page'],
    queryFn: async () => {
      const r = await fetchCompanyDna()
      if (r.error || !r.data) throw new Error(r.error || 'Could not load DNA')
      return r.data
    },
    staleTime: 0,
    refetchOnMount: 'always',
  })

  const { data: suggestions = [] } = useQuery({
    queryKey: ['company-dna', 'suggestions'],
    queryFn: async () => {
      const r = await fetchModuleSuggestions()
      if (r.error || !r.data) return [] as ModuleSuggestion[]
      return r.data
    },
    enabled: Boolean(dna),
  })

  const shareUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
    const path = pathname || '/company-dna'
    if (!origin) return path
    return `${origin}${path.startsWith('/') ? path : `/${path}`}`
  }, [pathname])

  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['company-dna'] })
  }, [qc])

  const openEdit = (s: DnaSectionKey) => {
    setEditSection(s)
    setEditOpen(true)
  }

  const recs = useMemo(() => {
    if (!dna) return []
    const hs = dna.health_scores
    const out: { pri: 'high' | 'medium' | 'low'; title: string; sub: string; action: string; section?: DnaSectionKey }[] = []
    if ((hs.competitors ?? 0) < 60) {
      out.push({
        pri: 'high',
        title: 'Add competitor battle cards',
        sub: 'Upload or paste competitive positioning to make objection modules sharper.',
        action: 'Add competitor intel →',
        section: 'competitors',
      })
    }
    if (!(dna.pricing_context || '').trim()) {
      out.push({
        pri: 'high',
        title: 'Define your pricing talk track',
        sub: 'Without pricing context, AI cannot build strong price objection scenarios.',
        action: 'Add pricing context →',
        section: 'pricing',
      })
    }
    if (!(dna.icp.pain_points || []).length) {
      out.push({
        pri: 'medium',
        title: 'Add buyer pain points',
        sub: 'Discovery modules need realistic pain signals.',
        action: 'Expand ICP →',
        section: 'icp',
      })
    }
    const calls = (dna.source_files || []).filter((f) => (f as { type?: string }).type === 'call').length
    if (calls < 1) {
      out.push({
        pri: 'low',
        title: 'Upload call recordings',
        sub: 'Several recordings teach AI the tone that works in your market.',
        action: 'Upload calls →',
      })
    }
    return out
  }, [dna])

  const onRegenerate = useCallback(async () => {
    setRegenBusy(true)
    setRegenMsg(null)
    try {
      const r = await postRegenerateDna()
      if (r.error || !r.data?.job_id) {
        setRegenMsg(r.error || 'Could not start')
        return
      }
      const id = r.data.job_id
      setRegenMsg('Re-reading all source files…')
      for (let i = 0; i < 10; i++) {
        await new Promise((res) => setTimeout(res, 800))
        const j = await fetchDnaJob(id)
        const st = String(j.data?.status ?? '')
        setRegenMsg(String(j.data?.step_label ?? 'Working…'))
        if (st === 'complete') {
          setRegenMsg(`DNA ready — ${Number(j.data?.improvements ?? 0)} improvements`)
          break
        }
        if (st === 'failed') {
          setRegenMsg('Regeneration failed')
          break
        }
      }
      refresh()
    } finally {
      setRegenBusy(false)
      setRegenOpen(false)
    }
  }, [refresh])

  if (isPending || !dna) {
    return (
      <div className="flex flex-1 items-center justify-center py-24">
        <div className="size-9 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]" />
      </div>
    )
  }

  const hs = dna.health_scores
  const objections = (dna.objections || []).slice(0, 5)
  const files = dna.source_files || []
  const emptySlots = Math.max(0, 4 - files.length)

  const overallHealth = Math.min(100, Math.max(0, Math.round(Number(hs.overall) || 0)))
  const healthStripBadge = healthBadge(Number(hs.overall) || 0)
  const heroTone =
    overallHealth >= 80 ? ('strong' as const) : overallHealth >= 50 ? ('progress' as const) : ('attention' as const)
  const suggestionReady = suggestions.filter((s) => s.ready).length
  const suggestionTotal = suggestions.length
  const readinessLine =
    suggestionTotal > 0
      ? `${suggestionReady}/${suggestionTotal} suggestions ready to build`
      : 'Flesh out DNA to unlock module ideas'
  const heroSummary =
    (dna.product_description || '').trim() ||
    (dna.value_propositions?.[0] || '').trim() ||
    'Your company profile powers every AI-generated module. Add product narrative, buyers, and proof so training stays on-brand.'
  const badgeToneClass =
    heroTone === 'strong'
      ? 'border-[color:color-mix(in_oklab\,var(--blue)_32%\,var(--line2))] bg-[color:color-mix(in_oklab\,var(--blue)_10%\,var(--s4))] text-[color:var(--t1)]'
      : heroTone === 'progress'
        ? 'border-[color:color-mix(in_oklab\,var(--a)_35%\,var(--line2))] bg-[color:var(--at)] text-[color:var(--t1)]'
        : 'border-[color:color-mix(in_oklab\,var(--r)_35%\,var(--line2))] bg-[color:color-mix(in_oklab\,var(--r)_12%\,var(--s4))] text-[color:var(--t1)]'

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
      <header className="mx-auto mb-8 w-full max-w-[1400px] px-6 pt-2 sm:px-8">
        <div className="overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_2px_24px_rgba(0,0,0,0.18)]">
          <div className="grid min-h-0 lg:min-h-[22rem] lg:grid-cols-2 lg:items-stretch">
            <div className="flex flex-col gap-5 border-b border-[color:var(--line)] p-6 sm:gap-6 sm:p-8 lg:border-b-0 lg:border-r lg:border-[color:var(--line)]">
              <div className="mb-0 flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Back to workspace"
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)] transition-colors hover:border-[color:var(--line)]"
                  onClick={() => router.push(workspaceBackHref)}
                >
                  <ChevronLeft className="size-[15px]" strokeWidth={2} aria-hidden />
                </button>
                <span className="text-[11px] font-medium text-[color:var(--t3)]">Workspace</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">Company DNA</p>
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold',
                      badgeToneClass,
                    )}
                  >
                    {healthStripBadge.t}
                  </span>
                </div>
                <h1 className="mb-2 text-2xl font-bold leading-[1.15] tracking-[-0.035em] text-[color:var(--t1)] sm:text-[1.65rem]">
                  {dna.company_name}
                </h1>
                <p className="max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t3)] sm:text-[14px] sm:leading-[1.55]">
                  {heroSummary}
                </p>
              </div>
              <div className="mt-auto grid grid-cols-3 gap-2 sm:gap-3">
                <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]/60 px-3 py-2.5 sm:px-3.5">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Strength</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-[color:var(--t1)]">{overallHealth}%</p>
                </div>
                <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]/60 px-3 py-2.5 sm:px-3.5">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Updated</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-[color:var(--t2)]">
                    {formatUpdatedDays(dna.last_updated_at)}
                  </p>
                </div>
                <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)]/60 px-3 py-2.5 sm:px-3.5">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Modules</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-[color:var(--t2)]">{readinessLine}</p>
                </div>
              </div>
            </div>
            <div className="flex min-h-0 min-w-0 flex-col border-t border-[color:var(--line)] bg-[color:var(--s3)]/35 lg:border-t-0">
              <CompanyDnaGuideCard
                embedded
                className="h-full min-h-0 w-full max-w-none flex-1"
                badgeText={healthStripBadge.t}
                badgeTone={heroTone}
                companyName={dna.company_name}
                description={heroSummary}
                overallPercent={overallHealth}
                lastUpdatedLabel={formatUpdatedDays(dna.last_updated_at)}
                readinessLine={readinessLine}
                shareUrl={shareUrl}
                onAddContent={() => setAddOpen(true)}
                onRegenerate={() => setRegenOpen(true)}
              />
            </div>
          </div>
        </div>
      </header>

      <div className="sn-scrollbar-none mx-auto w-full max-w-[1400px] flex-1 overflow-y-auto px-6 pb-8 sm:px-8">
        {regenMsg ? (
          <div className="mb-3 rounded-[8px] border border-[color:var(--line)] bg-[color:var(--s2)] px-[14px] py-3 text-[12px] leading-[1.4] text-[color:var(--t2)]">
            {regenMsg}
          </div>
        ) : null}

        <section
          aria-label="DNA health scores"
          className="mb-8 overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] shadow-sm"
        >
          <div className="flex w-full min-w-0 divide-x divide-[color:var(--line)] overflow-x-auto overscroll-x-contain sm:overflow-visible">
            {HEALTH_STRIP.map(({ key, label }) => {
              const n = (hs[key] as number) ?? 0
              const b = healthBadge(n)
              const numColor = n === 0 ? 'var(--t3)' : healthScoreColor(n)
              return (
                <div
                  key={key}
                  className="flex min-w-[100px] flex-1 basis-0 flex-col justify-center gap-1.5 px-3 py-3 sm:min-w-0 sm:px-3.5 sm:py-3.5"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">{label}</p>
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className="text-[15px] font-bold tabular-nums leading-none tracking-[-0.03em]"
                      style={{ color: numColor }}
                    >
                      {n}%
                    </span>
                    <span
                      className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold leading-none"
                      style={{ color: b.c, background: b.bg }}
                    >
                      {b.t}
                    </span>
                  </div>
                  <div className="h-0.5 w-full overflow-hidden rounded-full bg-[color:var(--s4)]">
                    {n > 0 ? (
                      <div className="h-full rounded-full" style={{ width: `${n}%`, background: healthScoreColor(n) }} />
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <div className="mb-8 grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-4 sm:px-5 sm:py-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">What AI knows</p>
                <p className="mt-1 text-sm font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-[15px]">Your company profile</p>
              </div>
              <button type="button" className="text-xs font-semibold text-[color:var(--blue)] hover:underline" onClick={() => openEdit('icp')}>
                Edit all →
              </button>
            </div>
            <ProfileRow
              icon="🏢"
              label="Company"
              value={`${dna.company_name}${dna.industry ? ` · ${dna.industry}` : ''}`}
              emptyTone="neutral"
              neutralHint="Not set — add your company name and industry so modules stay on-brand."
            />
            <ProfileRow
              icon="🎯"
              label="Buyers"
              value={dna.icp.description || ''}
              emptyTone="neutral"
              neutralHint="Not set — buyer clarity helps AI tailor discovery scenarios."
            />
            <ProfileRow
              icon="✨"
              label="Value prop"
              value={(dna.value_propositions || []).join(' · ')}
              emptyTone="incomplete"
              incompleteHint="Not set — modules stay generic without a clear differentiator."
            />
            <ProfileRow
              icon="⚔️"
              label="Competitors"
              value={dna.competitors[0]?.name || ''}
              emptyTone="critical"
              criticalHint="Not set — competitor context sharpens objection handling in generated modules."
            />
            <ProfileRow
              icon="💰"
              label="Pricing"
              value={dna.pricing_context || ''}
              emptyTone="critical"
              criticalHint="Not set — add pricing context for stronger price-objection scenarios."
            />
            <ProfileRow
              icon="📊"
              label="Deal size"
              value={
                dna.deal_size_avg || dna.sales_cycle_days
                  ? `$${dna.deal_size_avg?.toLocaleString() ?? '—'} ARR · ${dna.sales_cycle_days ?? '—'}d cycle`
                  : ''
              }
              emptyTone="incomplete"
              incompleteHint="Not set — deal size helps AI calibrate negotiation examples."
            />
          </div>

          <div className="flex flex-col gap-5">
            <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-4 sm:px-5 sm:py-5">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">From your call data</p>
                  <p className="mt-1 text-sm font-semibold text-[color:var(--t1)] sm:text-[15px]">Top objections your reps face</p>
                </div>
                <button type="button" className="text-xs font-semibold text-[color:var(--blue)] hover:underline" onClick={() => openEdit('objections')}>
                  Add more →
                </button>
              </div>
              {objections.length ? (
                <ul className="max-h-[180px] divide-y divide-[color:var(--line)] overflow-y-auto">
                  {objections.map((o, i) => {
                    const f = freqStyle(o.frequency)
                    return (
                      <li key={i} className="flex items-start gap-[9px] py-2 first:pt-0 last:pb-0">
                        <span className="min-w-[14px] shrink-0 text-[10px] font-semibold text-[color:var(--t3)]">{i + 1}</span>
                        <span className="min-w-0 flex-1 text-[12px] leading-[1.35] text-[color:var(--t1)]">{o.text}</span>
                        <span
                          className="shrink-0 rounded px-1 py-0.5 text-[9px] font-semibold leading-none"
                          style={{ background: f.bg, color: f.c }}
                        >
                          {f.l}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="px-1 py-2.5 text-center text-[12px] leading-[1.4] text-[color:var(--t3)]">
                  No objections captured yet — add call recordings or paste examples to populate this.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-4 sm:px-5 sm:py-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">AI recommendations</p>
              <p className="mt-1 text-sm font-semibold text-[color:var(--t1)] sm:text-[15px]">Improve your DNA</p>
              <ul className="mt-2.5 space-y-2.5">
                {recs.map((r, i) => (
                  <li key={i} className="flex gap-2">
                    <span
                      className="mt-[5px] size-[5px] shrink-0 rounded-full"
                      style={{
                        background: r.pri === 'high' ? 'var(--r)' : r.pri === 'medium' ? 'var(--a)' : 'var(--blue)',
                      }}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-medium leading-tight text-[color:var(--t1)]">{r.title}</p>
                      <p className="mt-0.5 text-[11px] leading-[1.4] text-[color:var(--t3)]">{r.sub}</p>
                      <button
                        type="button"
                        className="mt-1 cursor-pointer border-0 bg-transparent p-0 text-left text-xs font-semibold text-[color:var(--blue)] hover:underline"
                        onClick={() => {
                          if (r.section) openEdit(r.section)
                          else setAddOpen(true)
                        }}
                      >
                        {r.action}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <section className="mb-8 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-4 sm:px-5 sm:py-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Based on your DNA</p>
              <p className="mt-1 text-sm font-semibold text-[color:var(--t1)] sm:text-[15px]">Modules AI can build right now</p>
            </div>
            <Link
              href="/library/create"
              className="inline-flex items-center justify-center rounded-[6px] bg-[#4f8ef7] px-2.5 py-1 text-[10px] font-semibold text-white hover:opacity-95"
            >
              Build all →
            </Link>
          </div>
          {suggestions.length === 0 ? (
            <p className="py-2.5 text-center text-[12px] leading-[1.4] text-[color:var(--t3)]">
              Complete your company DNA to unlock AI module suggestions.
            </p>
          ) : (
            <ul>
              {suggestions.map((s, i) => (
                <li
                  key={i}
                  className="flex items-center gap-[9px] border-b border-[color:var(--line)] py-2 first:pt-0 last:border-0 last:pb-0"
                >
                  <span className="flex size-[26px] shrink-0 items-center justify-center rounded-[6px] border border-[color:var(--line)] bg-[color:var(--s3)] text-[color:var(--t2)]">
                    <span className="text-[12px] leading-none">◇</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">{s.title}</p>
                    <p className="mt-px text-[11px] text-[color:var(--t3)]">{s.reason}</p>
                  </div>
                  {s.ready ? (
                    <Link
                      href="/library/create"
                      className="shrink-0 rounded px-2 py-[3px] text-[10px] font-semibold leading-none text-[color:var(--blue)]"
                      style={{ background: 'var(--bt)' }}
                    >
                      Build now
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="shrink-0 rounded px-2 py-[3px] text-left text-[10px] font-semibold leading-none text-[color:var(--a)]"
                      style={{ background: 'var(--at)' }}
                      title={s.blocker || ''}
                      onClick={() => setAddOpen(true)}
                    >
                      {s.blocker?.trim() ? `Add ${s.blocker.trim()} first` : 'Add content first'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-4 sm:px-5 sm:py-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">What trained your DNA</p>
              <p className="mt-1 text-sm font-semibold text-[color:var(--t1)] sm:text-[15px]">Source files & recordings</p>
            </div>
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-lg bg-[#4f8ef7] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95"
              onClick={() => setAddOpen(true)}
            >
              Add files
            </button>
          </div>
          <div className="grid grid-cols-2 gap-[7px] sm:grid-cols-4">
            {files.map((f, i) => {
              const fi = f as { name?: string; type?: SourceFileType | string; page_count?: number; added_at?: string }
              const meta = fileTypeMeta(fi.type)
              return (
                <div
                  key={i}
                  className="flex min-h-[64px] flex-col rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] px-2.5 py-2"
                >
                  <span
                    className="mb-[5px] inline-block w-fit rounded px-1 py-0.5 text-[9px] font-semibold leading-none"
                    style={meta.badgeStyle}
                  >
                    {meta.label}
                  </span>
                  <p className="truncate text-[11px] font-medium leading-tight text-[color:var(--t1)]">{fi.name || 'Untitled'}</p>
                  <p className="mt-0.5 text-[10px] text-[color:var(--t3)]">
                    {fi.page_count ?? 0} pages · {fi.added_at ? new Date(fi.added_at).toLocaleDateString() : '—'}
                  </p>
                </div>
              )
            })}
            {Array.from({ length: emptySlots }).map((_, i) => (
              <button
                key={`slot-${i}`}
                type="button"
                onClick={() => setAddOpen(true)}
                className="flex min-h-[64px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[7px] border border-dashed border-[rgba(255,255,255,0.11)] bg-transparent text-[color:var(--t3)] transition-colors hover:border-[color:var(--blue)] hover:bg-[rgba(79,142,247,0.09)] hover:text-[color:var(--blue)]"
              >
                <Upload className="size-[14px] shrink-0" strokeWidth={2} aria-hidden />
                <span className="text-[10px]">Add file</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <AddContentModal open={addOpen} onClose={() => setAddOpen(false)} onUpdated={() => void refresh()} />

      <EditSectionModal open={editOpen} section={editSection} dna={dna} onClose={() => setEditOpen(false)} onSaved={() => void refresh()} />

      {regenOpen ? (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-[color:var(--line)] bg-[color:var(--s1)] p-5 shadow-xl">
            <p className="text-[15px] font-semibold text-[color:var(--t1)]">Regenerate company DNA?</p>
            <p className="mt-2 text-[13px] text-[color:var(--t2)]">
              This re-analyses your source files and rebuilds the DNA profile. Existing modules are not affected — only future ones improve.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn-ghost text-[12px]" onClick={() => setRegenOpen(false)} disabled={regenBusy}>
                Cancel
              </button>
              <button type="button" className="btn-primary text-[12px]" disabled={regenBusy} onClick={() => void onRegenerate()}>
                {regenBusy ? 'Running…' : 'Regenerate'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

type ProfileTone = 'critical' | 'incomplete' | 'neutral'

function ProfileRow({
  icon,
  label,
  value,
  emptyTone,
  criticalHint,
  incompleteHint,
  neutralHint,
}: {
  icon: string
  label: string
  value: string
  emptyTone: ProfileTone
  criticalHint?: string
  incompleteHint?: string
  neutralHint?: string
}) {
  const missing = !value.trim()
  const hint =
    emptyTone === 'critical' ? criticalHint : emptyTone === 'incomplete' ? incompleteHint : neutralHint
  return (
    <div className="flex gap-2.5 border-b border-[color:var(--line)] py-2.5 first:pt-0 last:border-b-0 last:pb-0">
      <span className="flex size-[22px] shrink-0 items-center justify-center rounded-md bg-[color:var(--s2)] text-[11px] leading-none text-[color:var(--t3)]">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-[11px] font-medium text-[color:var(--t3)]">{label}</p>
        {missing && hint ? (
          <p
            className={cn(
              'text-[12px] leading-[1.45]',
              emptyTone === 'critical' && 'italic text-[color:var(--r)]',
              emptyTone === 'incomplete' && 'text-[color:var(--a)]',
              emptyTone === 'neutral' && 'text-[color:var(--t3)]',
            )}
          >
            {hint}
          </p>
        ) : (
          <p className="text-[13px] font-normal leading-[1.45] tracking-[-0.01em] text-[color:var(--t1)]">{value || '—'}</p>
        )}
      </div>
    </div>
  )
}
