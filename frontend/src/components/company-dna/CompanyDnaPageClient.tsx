'use client'

import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'
import { useCallback, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { ChevronLeft, FileText, Link2, Plug, Upload } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { defaultAppHomeForRole } from '@/lib/defaultAppHome'
import { fetchCompanyDna, fetchModuleSuggestions, postRegenerateDna, fetchDnaJob } from '@/lib/api/companyDna'
import type { HealthScores, ModuleSuggestion, ObjectionItem, SourceFileType } from '@/types/companyDna'
import { AddContentModal } from '@/components/company-dna/AddContentModal'
import { EditSectionModal, type DnaSectionKey } from '@/components/company-dna/EditSectionModal'
import { cn } from '@/lib/utils'

type DnaSourceTab = 'url' | 'file' | 'crm'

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

function formatSourceDate(iso: string | null | undefined): string {
  if (!iso) return 'Recently added'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Recently added'
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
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
  const role = useAuthStore((s) => s.role)
  const workspaceBackHref = defaultAppHomeForRole(role)
  const qc = useQueryClient()
  const [addOpen, setAddOpen] = useState(false)
  const [addTab, setAddTab] = useState<DnaSourceTab>('url')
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

  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['company-dna'] })
  }, [qc])

  const openEdit = (s: DnaSectionKey) => {
    setEditSection(s)
    setEditOpen(true)
  }

  const openSourceModal = (tab: DnaSourceTab = 'url') => {
    setAddTab(tab)
    setAddOpen(true)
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
    <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)]">
      <div className="mx-auto w-full max-w-[1400px] px-6 pb-8 pt-3 sm:px-8">
        <header className="mb-6">
          <div className="mb-4 flex items-center gap-2">
            <button
              type="button"
              aria-label="Back to workspace"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-transparent text-[color:var(--t2)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)]"
              onClick={() => router.push(workspaceBackHref)}
            >
              <ChevronLeft className="size-[15px]" strokeWidth={2} aria-hidden />
            </button>
            <span className="text-[12px] font-medium text-[color:var(--t2)]">Workspace</span>
          </div>

          <div className="border-b border-[color:var(--line)] pb-7">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-end">
              <div className="min-w-0">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">Company DNA</span>
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold',
                      badgeToneClass,
                    )}
                  >
                    {healthStripBadge.t}
                  </span>
                </div>

                <h1 className="text-[32px] font-semibold leading-none tracking-[-0.045em] text-[color:var(--t1)] sm:text-[38px]">
                  {dna.company_name}
                </h1>

                <p className="mt-4 max-w-[62ch] text-[14px] leading-relaxed text-[color:var(--t2)]">
                  {heroSummary}
                </p>

                <div className="mt-6 max-w-[640px]">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Readiness</p>
                      <p className="mt-1 text-[28px] font-semibold tabular-nums leading-none tracking-[-0.04em] text-[color:var(--t1)]">
                        {overallHealth}%
                      </p>
                    </div>
                    <p className="pb-1 text-right text-[12px] text-[color:var(--t3)]">{formatUpdatedDays(dna.last_updated_at)}</p>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-[color:var(--s4)]">
                    <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${overallHealth}%` }} />
                  </div>
                  <p className="mt-2 text-[12px] text-[color:var(--t3)]">{readinessLine}</p>
                </div>
              </div>

              <aside className="min-w-0">
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">Next action</p>
                <div className="space-y-2.5">
                  <button
                    type="button"
                    className="flex w-full items-center justify-center rounded-xl bg-[color:var(--blue)] px-4 py-3 text-[13px] font-semibold text-white transition-opacity hover:opacity-95"
                    onClick={() => openSourceModal('url')}
                  >
                    Add source
                  </button>
                  <button
                    type="button"
                    className="flex w-full items-center justify-center rounded-xl border border-[color:var(--line2)] bg-transparent px-4 py-3 text-[13px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)]"
                    onClick={() => setRegenOpen(true)}
                  >
                    Regenerate from sources
                  </button>
                </div>
              </aside>
            </div>
          </div>
        </header>

        {regenMsg ? (
          <div className="mb-3 rounded-[8px] border border-[color:var(--line)] bg-[color:var(--s2)] px-[14px] py-3 text-[12px] leading-[1.4] text-[color:var(--t2)]">
            {regenMsg}
          </div>
        ) : null}

        <section
          aria-label="DNA health scores"
          className="mb-7 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]"
        >
          <div className="grid min-w-0 grid-cols-2 divide-y divide-[color:var(--line)] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
            {HEALTH_STRIP.map(({ key, label }) => {
              const n = (hs[key] as number) ?? 0
              const b = healthBadge(n)
              const numColor = n === 0 ? 'var(--t3)' : healthScoreColor(n)
              return (
                <div
                  key={key}
                  className="min-w-0 px-4 py-4 sm:px-5"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">{label}</p>
                  <span
                    className="mt-2 block text-[22px] font-semibold tabular-nums leading-none tracking-[-0.04em]"
                    style={{ color: numColor }}
                  >
                    {n}%
                  </span>
                  <span
                    className="mt-2 inline-flex w-fit rounded-md px-2 py-0.5 text-[10px] font-semibold leading-tight"
                    style={{ color: b.c, background: b.bg }}
                  >
                    {b.t}
                  </span>
                  <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[color:var(--s4)]">
                    {n > 0 ? (
                      <div className="h-full rounded-full" style={{ width: `${n}%`, background: healthScoreColor(n) }} />
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <SourceFilesSection
          files={files}
          onAddUrl={() => openSourceModal('url')}
          onAddFile={() => openSourceModal('file')}
          onConnectCrm={() => router.push('/settings/integrations')}
        />

        <div className="mb-7 grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
          <section className="min-w-0 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-5 sm:px-6 sm:py-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">What AI knows</p>
                <p className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Your company profile</p>
              </div>
              <button type="button" className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)]" onClick={() => openEdit('icp')}>
                Edit all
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
            {recs.length ? (
              <div className="mt-2 border-t border-[color:var(--line)] pt-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Suggested next steps</p>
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
                        <p className="mt-0.5 text-[11px] leading-[1.4] text-[color:var(--t2)]">{r.sub}</p>
                        <button
                          type="button"
                          className="mt-1 cursor-pointer border-0 bg-transparent p-0 text-left text-xs font-semibold text-[color:var(--blue)] hover:underline"
                          onClick={() => {
                            if (r.section) openEdit(r.section)
                            else openSourceModal('file')
                          }}
                        >
                          {r.action}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section className="min-w-0 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-5 sm:px-6 sm:py-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t2)]">From your call data</p>
                <p className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Top objections your reps face</p>
              </div>
              <button type="button" className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)]" onClick={() => openEdit('objections')}>
                Add more
              </button>
            </div>
            {objections.length ? (
              <ul className="max-h-[220px] divide-y divide-[color:var(--line)] overflow-y-auto sm:max-h-[280px]">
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
              <div className="rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-8 text-center">
                <p className="mx-auto max-w-[46ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
                No objections captured yet — add call recordings or paste examples to populate this.
                </p>
              </div>
            )}
          </section>
        </div>

        <section className="mb-7 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-5 sm:px-6 sm:py-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Based on your DNA</p>
              <p className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Modules AI can build right now</p>
            </div>
            <Link
              href="/library/create"
              className="inline-flex items-center justify-center rounded-lg bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white hover:opacity-95"
            >
              Build all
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
                      onClick={() => openSourceModal('url')}
                    >
                      {s.blocker?.trim() ? `Add ${s.blocker.trim()} first` : 'Add content first'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

      </div>

      <AddContentModal open={addOpen} initialTab={addTab} onClose={() => setAddOpen(false)} onUpdated={() => void refresh()} />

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

function SourceFilesSection({
  files,
  onAddUrl,
  onAddFile,
  onConnectCrm,
}: {
  files: Record<string, unknown>[]
  onAddUrl: () => void
  onAddFile: () => void
  onConnectCrm: () => void
}) {
  const visibleFiles = files.slice(0, 6)
  const hiddenCount = Math.max(0, files.length - visibleFiles.length)
  const documentCount = files.filter((f) => {
    const type = String((f as { type?: string }).type || '').toLowerCase()
    return type === 'pdf' || type === 'doc' || type === 'docx'
  }).length
  const urlCount = files.filter((f) => {
    const item = f as { type?: string; source?: string; url?: string; source_url?: string }
    const type = String(item.type || '').toLowerCase()
    const source = String(item.source || '').toLowerCase()
    return type === 'url' || source === 'web' || Boolean(item.url || item.source_url)
  }).length
  const crmCount = files.filter((f) => {
    const item = f as { type?: string; source?: string }
    const source = String(item.source || '').toLowerCase()
    const type = String(item.type || '').toLowerCase()
    return source === 'hubspot' || source === 'salesforce' || type === 'call'
  }).length

  return (
    <section className="mb-7 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-5 sm:px-6 sm:py-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">Knowledge sources</p>
          <h2 className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Teach Company DNA from three places</h2>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
            {files.length > 0
              ? `${files.length} source${files.length === 1 ? '' : 's'} are grounding the report card and future hire modules.`
              : 'Add a website, upload documents, or connect CRM so modules are built from real company context.'}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
          onClick={onAddUrl}
        >
          Add source
        </button>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        <SourcePathCard
          icon={<Link2 className="size-4" aria-hidden />}
          title="Website URL"
          description="Scrape positioning, product language, ICP, and public proof."
          count={urlCount}
          countLabel="URLs"
          actionLabel="Add URL"
          onClick={onAddUrl}
        />
        <SourcePathCard
          icon={<FileText className="size-4" aria-hidden />}
          title="Documents"
          description="Upload decks, playbooks, talk tracks, pricing, and objection docs."
          count={documentCount}
          countLabel="Files"
          actionLabel="Upload"
          onClick={onAddFile}
        />
        <SourcePathCard
          icon={<Plug className="size-4" aria-hidden />}
          title="CRM integrations"
          description="Connect HubSpot or Salesforce for pipeline and call context."
          count={crmCount}
          countLabel="Synced"
          actionLabel="Connect CRM"
          onClick={onConnectCrm}
        />
      </div>

      {files.length > 0 ? (
        <div className="border-t border-[color:var(--line)] pt-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-[12px] font-semibold text-[color:var(--t1)]">Recently added</p>
            <p className="text-[11px] text-[color:var(--t3)]">{files.length} total</p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {visibleFiles.map((f, i) => {
              const fi = f as { name?: string; type?: SourceFileType | string; page_count?: number; added_at?: string | null; source?: string }
              const meta = fileTypeMeta(fi.type)
              const type = String(fi.type || '').toLowerCase()
              const defaultDetail = type === 'call' ? 'CRM recording' : type === 'text' ? 'Text note' : 'Document'
              return (
                <div
                  key={`${fi.name || 'source'}-${i}`}
                  className="flex min-w-0 items-start gap-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] px-3.5 py-3 transition-colors hover:border-[color:var(--line2)]"
                >
                  <span
                    className="mt-0.5 inline-flex w-11 shrink-0 items-center justify-center rounded-md px-2 py-1 text-[10px] font-semibold leading-none"
                    style={meta.badgeStyle}
                  >
                    {meta.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">{fi.name || 'Untitled source'}</p>
                    <p className="mt-1 text-[11px] text-[color:var(--t3)]">
                      {fi.page_count ? `${fi.page_count} page${fi.page_count === 1 ? '' : 's'}` : defaultDetail}
                      {' · '}
                      {formatSourceDate(fi.added_at)}
                    </p>
                  </div>
                </div>
              )
            })}
            {hiddenCount > 0 ? (
              <div className="flex min-h-[70px] items-center justify-center rounded-xl border border-dashed border-[color:var(--line2)] text-[12px] font-medium text-[color:var(--t2)]">
                +{hiddenCount} more source{hiddenCount === 1 ? '' : 's'}
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={onAddUrl}
          className="flex min-h-[112px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-5 text-center transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]"
        >
          <Upload className="size-5 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
          <span className="text-[13px] font-semibold text-[color:var(--t1)]">Start with your website</span>
          <span className="max-w-[44ch] text-[12px] leading-relaxed text-[color:var(--t2)]">
            Add your company URL first, then layer in documents and CRM data as the team grows.
          </span>
        </button>
      )}
    </section>
  )
}

function SourcePathCard({
  icon,
  title,
  description,
  count,
  countLabel,
  actionLabel,
  onClick,
}: {
  icon: ReactNode
  title: string
  description: string
  count: number
  countLabel: string
  actionLabel: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group min-w-0 rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] p-4 text-left transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--blue)]">
          {icon}
        </span>
        <span className="rounded-md bg-[color:var(--s2)] px-2 py-1 text-[10px] font-semibold text-[color:var(--t2)]">
          <span className="tabular-nums text-[color:var(--t1)]">{count}</span> {countLabel}
        </span>
      </div>
      <p className="text-[13px] font-semibold text-[color:var(--t1)]">{title}</p>
      <p className="mt-1.5 min-h-[36px] text-[11px] leading-relaxed text-[color:var(--t2)]">{description}</p>
      <span className="mt-3 inline-flex text-[11px] font-semibold text-[color:var(--blue)] group-hover:underline">
        {actionLabel}
      </span>
    </button>
  )
}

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
