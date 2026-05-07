'use client'

import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'
import { useCallback, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { usePathname, useRouter } from 'next/navigation'
import {
  Boxes,
  Check,
  ChevronLeft,
  FileText,
  Layers,
  LayoutList,
  Link2,
  Lock,
  Plug,
  Plus,
  Upload,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { defaultAppHomeForRole } from '@/lib/defaultAppHome'
import { fetchCompanyDna, fetchModuleSuggestions, postRegenerateDna, fetchDnaJob } from '@/lib/api/companyDna'
import type { HealthScores, ModuleSuggestion, SourceFileType } from '@/types/companyDna'
import { AddContentModal, extractSavedWebSources } from '@/components/company-dna/AddContentModal'
import { CompanyDnaHowItWorks } from '@/components/company-dna/CompanyDnaHowItWorks'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

type DnaSourceTab = 'url' | 'file' | 'crm'

/** Frosted overlay: light tint + strong blur (not an opaque black scrim). */
const DNA_PAGE_MODAL_OVERLAY =
  'bg-black/20 backdrop-blur-2xl backdrop-saturate-150 supports-backdrop-filter:backdrop-blur-2xl'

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

/** API blockers are already full sentences (e.g. "Raise overall DNA health above 40%") — never prefix "Add ". */
function moduleSuggestionGateLabel(blocker: string | undefined | null): string {
  const t = (blocker ?? '').trim()
  if (t) return t.endsWith('.') ? t : `${t}.`
  return 'Improve DNA coverage to unlock builds.'
}

/** Profile pillars — full-width first row on large screens; each cell opens a detail popover. */
const HEALTH_STRIP: { key: keyof HealthScores; label: string; help: string; tip: string }[] = [
  {
    key: 'overall',
    label: 'Overall',
    help: 'Blends every area below into one score so you see progress at a glance.',
    tip: 'Raising any weak pillar here lifts this number.',
  },
  {
    key: 'product',
    label: 'Offer & narrative',
    help: 'How clear your company story and product positioning are.',
    tip: 'Add your website or a deck with how you describe the product.',
  },
  {
    key: 'icp',
    label: 'ICP & buyers',
    help: 'How well we understand who you sell to and what they care about.',
    tip: 'Enrich with buyer notes, CRM fields, or call snippets.',
  },
  {
    key: 'objections',
    label: 'Objections',
    help: 'Coverage of objections your team hears — fuller detail means sharper practice.',
    tip: 'Upload objection lists or call recordings where buyers push back.',
  },
  {
    key: 'competitors',
    label: 'Competitors',
    help: 'What we know about who you compete with and how you win.',
    tip: 'Link a battlecard URL or doc that names competitors and your angle.',
  },
  {
    key: 'pricing',
    label: 'Pricing context',
    help: 'Whether we have enough context for realistic pricing conversations.',
    tip: 'Add a public pricing page or internal talk-track document.',
  },
]

/** Short, jargon-free hint under the main profile score bar. */
function moduleReadinessHint(ready: number, total: number): string {
  if (total <= 0) {
    return 'Suggested practice modules will appear here as your profile fills in.'
  }
  if (ready >= total) {
    return `${ready} suggested module${total === 1 ? '' : 's'} ready to create.`
  }
  if (ready === 0) {
    return `${total} module idea${total === 1 ? '' : 's'} waiting — raise your score to unlock builds.`
  }
  return `${ready} of ${total} suggested modules ready to create.`
}

/** URL / document / CRM counts for Action Hub checklist (mirrors SourceFilesSection heuristics). */
function countSourceKinds(files: Record<string, unknown>[]) {
  let urls = 0
  let docs = 0
  let crm = 0
  for (const raw of files) {
    const f = raw as { type?: string; source?: string; url?: string; source_url?: string }
    const type = String(f.type ?? '').toLowerCase()
    const source = String(f.source ?? '').toLowerCase()
    if (type === 'url' || source === 'web' || Boolean(f.url || f.source_url)) urls += 1
    else if (type === 'pdf' || type === 'doc' || type === 'docx') docs += 1
    else if (source === 'hubspot' || source === 'salesforce' || type === 'call') crm += 1
  }
  return { urls, docs, crm, total: files.length }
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

/** Stable order for “library”: newest additions first when dates parse. */
function sortSourcesNewestFirst(files: Record<string, unknown>[]): Record<string, unknown>[] {
  return [...files].sort((a, b) => {
    const ae = String((a as { added_at?: string | null }).added_at || '')
    const be = String((b as { added_at?: string | null }).added_at || '')
    if (ae === be) return 0
    if (!ae) return 1
    if (!be) return -1
    return ae < be ? 1 : -1
  })
}

function humanSourcePipeline(source: string | undefined): string | null {
  const s = String(source ?? '').toLowerCase()
  if (!s || s === 'upload' || s === 'manual') return 'Upload'
  if (s === 'web') return 'Website'
  if (s === 'hubspot') return 'HubSpot'
  if (s === 'salesforce') return 'Salesforce'
  return s ? s.slice(0, 1).toUpperCase() + s.slice(1, 24) : null
}

type LibraryDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  files: Record<string, unknown>[]
  onAddSource: () => void
}

/** Full scrollable catalogue of uploaded / linked DNA sources — theme-aligned, no staged client files. */
function SourceFilesLibraryDialog({ open, onOpenChange, files, onAddSource }: LibraryDialogProps) {
  const rows = useMemo(() => sortSourcesNewestFirst(files), [files])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName={DNA_PAGE_MODAL_OVERLAY}
        className={cn(
          'gap-0 overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-2xl',
          'max-h-[min(92vh,760px)] w-[min(calc(100vw-2rem),48rem)] sm:max-w-3xl',
        )}
      >
        <DialogHeader className="space-y-1 border-b border-[color:var(--line)] px-5 pb-4 pt-5 text-left">
          <DialogTitle className="text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] [font-family:var(--font-inter),system-ui,sans-serif]">
            Documents & links
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed text-[color:var(--t2)] [font-family:var(--font-inter),system-ui,sans-serif]">
            Browse every saved file, URL note, or CRM-connected item SalesNest keeps for your profile refreshes ({rows.length} total).
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[min(52vh,480px)] overflow-auto border-b border-[color:var(--line)] sm:max-h-[min(58vh,520px)]">
          <table className="w-full min-w-[320px] border-collapse text-left text-[13px]">
            <thead className="sticky top-0 z-[1] border-b border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t3)] shadow-[inset_0_-1px_0_0_var(--line)]">
              <tr className="uppercase tracking-wide">
                <th className="hidden w-[92px] px-4 py-2.5 text-[10px] font-semibold sm:table-cell">Kind</th>
                <th className="min-w-[40%] px-4 py-2.5 text-[10px] font-semibold">Name</th>
                <th className="hidden min-w-[20%] px-4 py-2.5 text-[10px] font-semibold md:table-cell">From</th>
                <th className="hidden w-[112px] px-4 py-2.5 text-[10px] font-semibold lg:table-cell">Added</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f, index) => {
                const fi = f as {
                  name?: string
                  type?: SourceFileType | string
                  source?: string
                  page_count?: number
                  added_at?: string | null
                }
                const meta = fileTypeMeta(fi.type)
                const t = String(fi.type ?? '').toLowerCase()
                const defaultDetail =
                  t === 'call' ? 'CRM recording' : t === 'text' ? 'Note' : (t === 'url' ? 'Website link' : 'Document')
                const origin = humanSourcePipeline(fi.source ?? undefined)

                const detailParts: string[] = []
                if (fi.page_count) detailParts.push(`${fi.page_count} page${fi.page_count === 1 ? '' : 's'}`)
                else detailParts.push(defaultDetail)

                const rowKey = `${fi.name ?? 'source'}-${String(fi.added_at ?? '')}-${index}`

                return (
                  <tr
                    key={rowKey}
                    className="border-b border-[color:var(--line)] bg-[color:var(--s1)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--t1)_4%,var(--s2))] last:border-b-0"
                  >
                    <td className="hidden align-top px-4 py-3 sm:table-cell">
                      <span
                        className="inline-flex shrink-0 items-center justify-center rounded-md px-2 py-1 text-[10px] font-semibold leading-none"
                        style={meta.badgeStyle}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="min-w-0 align-top px-4 py-3">
                      <p className="break-words font-medium text-[color:var(--t1)]" title={fi.name || 'Untitled'}>
                        {fi.name || 'Untitled source'}
                      </p>
                      <p className="mt-1 text-[11px] text-[color:var(--t2)] md:hidden">{detailParts.join(' · ')}</p>
                      <p className="mt-1 text-[11px] text-[color:var(--t3)] lg:hidden">
                        {origin ? `${origin} · ` : ''}
                        Added {formatSourceDate(fi.added_at)}
                      </p>
                    </td>
                    <td className="hidden align-top px-4 py-3 text-[color:var(--t2)] md:table-cell">
                      <span>{origin ?? '—'}</span>
                      <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">{detailParts.join(' · ')}</p>
                    </td>
                    <td className="hidden align-top px-4 py-3 tabular-nums text-[color:var(--t2)] lg:table-cell">{formatSourceDate(fi.added_at)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <p className="text-[11px] text-[color:var(--t3)]">
            Showing all {rows.length} source{rows.length === 1 ? '' : 's'} · Scroll to browse
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <DialogClose asChild>
              <button
                type="button"
                className="rounded-xl border border-[color:var(--line2)] bg-transparent px-3.5 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)]"
              >
                Close
              </button>
            </DialogClose>
            <button
              type="button"
              className="rounded-xl bg-[color:var(--blue)] px-3.5 py-2 text-[12px] font-semibold text-white transition-[transform,box-shadow] hover:-translate-y-px hover:shadow-[0_8px_20px_-8px_color-mix(in_oklab,var(--blue)_45%,transparent)] active:translate-y-0"
              onClick={() => {
                onOpenChange(false)
                onAddSource()
              }}
            >
              Add source
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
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

/** Centered modal for a single checklist pillar — dim + blur behind via `Dialog` overlay. */
function PillarScoreDetailDialog({
  pillarKey,
  hs,
  onAddSource,
}: {
  pillarKey: keyof HealthScores
  hs: HealthScores
  onAddSource: (tab: DnaSourceTab) => void
}) {
  const meta = HEALTH_STRIP.find((x) => x.key === pillarKey)
  if (!meta) return null

  const n = typeof hs[pillarKey] === 'number' ? Math.min(100, Math.max(0, hs[pillarKey])) : 0
  const b = healthBadge(n)
  const accent = n >= 80
  const sourceTabForPillar: DnaSourceTab =
    pillarKey === 'objections' || pillarKey === 'pricing' ? 'file' : 'url'

  return (
    <DialogContent
      key={pillarKey}
      overlayClassName={DNA_PAGE_MODAL_OVERLAY}
      className={cn(
        'z-[220] w-full max-w-[min(calc(100vw-2rem),40rem)] gap-0 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-7 text-left text-[color:var(--t1)] shadow-none ring-1 ring-[color:var(--line2)] sm:max-w-[40rem] md:max-w-[44rem] md:p-8',
      )}
    >
      <DialogHeader className="space-y-0 text-left">
        <DialogTitle className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
          {meta.label}
        </DialogTitle>
      </DialogHeader>
      <p className="mt-1 text-[34px] font-semibold tabular-nums leading-none tracking-[-0.04em] text-[color:var(--t1)]">
        {n}%
      </p>
      <span
        className={cn(
          'mt-2 inline-flex w-fit rounded-full border border-transparent px-2.5 py-0.5 text-[10px] font-semibold leading-tight',
          accent && 'border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))]',
        )}
        style={{ color: b.c, background: b.bg }}
      >
        {b.t}
      </span>
      <DialogDescription className="mt-4 text-[13px] leading-relaxed text-[color:var(--t2)]">
        {meta.help}
      </DialogDescription>
      <p className="mt-2 text-[12px] leading-snug text-[color:var(--t3)]">{meta.tip}</p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <DialogClose asChild>
          <button
            type="button"
            className="rounded-lg border border-[color:var(--line2)] bg-transparent px-4 py-2.5 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
          >
            Close
          </button>
        </DialogClose>
        <button
          type="button"
          className="rounded-lg bg-[color:var(--blue)] px-4 py-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
          onClick={() => onAddSource(sourceTabForPillar)}
        >
          {sourceTabForPillar === 'file' ? 'Upload document' : 'Add website link'}
        </button>
      </div>
    </DialogContent>
  )
}

export function CompanyDnaPageClient() {
  const router = useRouter()
  const pathname = usePathname() ?? ''
  const role = useAuthStore((s) => s.role)
  const workspaceBackHref = defaultAppHomeForRole(role)
  const qc = useQueryClient()
  const [addOpen, setAddOpen] = useState(false)
  const [addTab, setAddTab] = useState<DnaSourceTab>('url')
  const [regenOpen, setRegenOpen] = useState(false)
  const [regenBusy, setRegenBusy] = useState(false)
  const [regenMsg, setRegenMsg] = useState<string | null>(null)
  const [pillarModalKey, setPillarModalKey] = useState<keyof HealthScores | null>(null)

  const {
    data: dna,
    isPending,
    isError,
    error,
  } = useQuery({
    queryKey: ['company-dna', 'page'],
    queryFn: async () => {
      const r = await fetchCompanyDna()
      if (r.error || !r.data) throw new Error(r.error || 'Could not load DNA')
      return r.data
    },
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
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

  const files = useMemo(() => {
    const raw = dna?.source_files
    return Array.isArray(raw) ? raw : []
  }, [dna?.source_files])

  const savedWebSources = useMemo(() => extractSavedWebSources(files), [files])
  const sourceKinds = useMemo(() => countSourceKinds(files), [files])

  const openSourceModal = (tab: DnaSourceTab = 'url') => {
    setAddTab(tab)
    setAddOpen(true)
  }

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

  if (isPending) {
    return (
      <div className="flex flex-1 items-center justify-center py-24">
        <div className="size-9 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]" />
      </div>
    )
  }

  if (isError || !dna) {
    const msg = error instanceof Error && error.message ? error.message : 'Could not load Company DNA.'
    return (
      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
        <div className="mx-auto w-full max-w-[1100px] px-6 pb-8 pt-8 sm:px-8">
          <section className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] p-6 shadow-[0_10px_28px_-18px_rgba(0,0,0,0.65)] sm:p-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">Company DNA</p>
            <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-[-0.04em] text-[color:var(--t1)] sm:text-[34px]">
              Start your company profile
            </h1>
            <p className="mt-3 max-w-[66ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
              No generated Company DNA yet. Add a website, upload one product or ICP document, then regenerate to build a live
              profile from backend data.
            </p>
            <div className="mt-5 rounded-xl border border-[color:color-mix(in_oklab,var(--line2)_32%,transparent)] bg-[color:var(--s1)]/65 p-4">
              <p className="text-[12px] font-medium text-[color:var(--t1)]">What to do next</p>
              <ol className="mt-2 list-decimal space-y-1 pl-4 text-[12px] text-[color:var(--t2)]">
                <li>Add your primary website URL.</li>
                <li>Upload at least one source file (pitch deck, ICP notes, objections, or call transcript).</li>
                <li>Run regenerate and wait for the profile score to appear.</li>
              </ol>
            </div>
            <p className="mt-4 text-[12px] text-[color:var(--t3)]">{msg}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-lg bg-[color:var(--blue)] px-4 py-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
                onClick={() => setAddOpen(true)}
              >
                Add sources
              </button>
              <button
                type="button"
                className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-2.5 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)]"
                onClick={() => void qc.invalidateQueries({ queryKey: ['company-dna'] })}
              >
                Retry sync
              </button>
            </div>
          </section>
        </div>
        <AddContentModal
          open={addOpen}
          onClose={() => setAddOpen(false)}
          onUpdated={() => {
            setAddOpen(false)
            refresh()
          }}
          initialTab={addTab}
          savedWebSources={[]}
        />
      </div>
    )
  }

  const hs = dna.health_scores

  const overallHealth = Math.min(100, Math.max(0, Math.round(Number(hs.overall) || 0)))
  const healthStripBadge = healthBadge(Number(hs.overall) || 0)
  const suggestionReady = suggestions.filter((s) => s.ready).length
  const suggestionTotal = suggestions.length
  const readinessLine = moduleReadinessHint(suggestionReady, suggestionTotal)
  const heroSummary =
    (dna.product_description || '').trim() ||
    (dna.value_propositions?.[0] || '').trim() ||
    'Your company profile powers every AI-generated module. Add product narrative, buyers, and proof so training stays on-brand.'

  const heroStatusLabel =
    healthStripBadge.t === 'Strong' ? 'Strong' : healthStripBadge.t === 'Missing' ? 'Missing' : 'Incomplete'
  const heroStatusAmber = healthStripBadge.t !== 'Strong'

  const needMoreSourcesForHint = Math.max(0, 2 - sourceKinds.total)
  const scoreMicroCopy =
    suggestionReady > 0
      ? `${suggestionReady} module idea(s) ready — use the library below to create.`
      : needMoreSourcesForHint > 0
        ? `Add ${needMoreSourcesForHint} more source${needMoreSourcesForHint === 1 ? '' : 's'} to unlock your first module idea.`
        : overallHealth < 40
          ? 'Raise your company profile score above 40% to unlock module builds.'
          : readinessLine

  const firstLockedSuggestion = suggestions.find((s) => !s.ready)
  const lockedPreviewTitle = firstLockedSuggestion?.title ?? 'Module idea (locked)'
  const lockedPreviewSub =
    firstLockedSuggestion?.reason ??
    (suggestions.length === 0 ? 'Add sources so we can propose tailored practice modules.' : 'Complete the gates above to enable this build.')

  const statusBadgeExplanation =
    healthStripBadge.t === 'Strong'
      ? 'Most areas look solid for realistic practice.'
      : healthStripBadge.t === 'Needs more'
        ? 'Your profile works, but filling gaps will sharpen modules.'
        : healthStripBadge.t === 'Gap'
          ? 'Several areas still need detail before practice feels tailored.'
          : 'Key areas still need information — see the checklist below.'

  const anySuggestionReady = suggestions.some((s) => s.ready)

  const showHeaderBack = pathname !== '/companydna' && pathname !== '/company-dna'

  return (
    <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="mx-auto w-full max-w-[1400px] px-6 pb-8 pt-6 sm:px-8 sm:pt-8">
        <header className="mb-7 border-b border-[color:var(--line)] pb-6 sm:mb-8 sm:pb-7">
          {showHeaderBack ? (
            <div className="mb-5 flex flex-wrap items-center gap-3 sm:mb-6">
              <button
                type="button"
                aria-label="Back to home"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-transparent text-[color:var(--t2)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)]"
                onClick={() => router.push(workspaceBackHref)}
              >
                <ChevronLeft className="size-[15px]" strokeWidth={2} aria-hidden />
              </button>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-6 xl:gap-10">
              {/* Column 1 — Identity */}
              <div className="min-w-0 lg:col-span-4">
                <div className="flex flex-wrap items-center gap-2 sm:pt-1">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">Company DNA</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.04em] text-[color:var(--t1)] sm:text-[34px]">
                    {dna.company_name}
                  </h1>
                  <span
                    className={cn(
                      'inline-flex cursor-default items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                      heroStatusAmber
                        ? 'border-[color:var(--ab)] bg-[color:var(--at)] text-[color:var(--t1)]'
                        : 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]',
                    )}
                    title={statusBadgeExplanation}
                  >
                    {heroStatusLabel}
                  </span>
                </div>
                <p className="mt-3 max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">{heroSummary}</p>
              </div>

              {/* Column 2 — Company profile score + locked preview */}
              <div className="flex min-w-0 flex-col lg:col-span-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)] sm:pt-1">Company profile score</p>
                <div className="mt-1 flex items-end justify-between gap-3">
                  <p className="text-[40px] font-semibold tabular-nums leading-none tracking-[-0.05em] text-[color:var(--t1)] sm:text-[44px]">
                    {overallHealth}
                    <span className="text-[22px] font-semibold text-[color:var(--t2)] sm:text-[24px]">%</span>
                  </p>
                  <p className="pb-1 text-right text-[11px] tabular-nums text-[color:var(--t3)]">{formatUpdatedDays(dna.last_updated_at)}</p>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-[color:var(--s4)]">
                  <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${overallHealth}%` }} />
                </div>
                <p className="mt-2.5 text-[12px] leading-snug text-[color:var(--t2)]">{scoreMicroCopy}</p>

                <div
                  className="mt-6 flex flex-col rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-3.5"
                  role="region"
                  aria-label="Locked module preview"
                >
                  <div className="flex items-start gap-2">
                    <Lock className="mt-0.5 size-4 shrink-0 text-[color:var(--t3)]" strokeWidth={2} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Locked preview</p>
                      <p className="mt-1 text-[13px] font-medium leading-snug text-[color:var(--t2)]">{lockedPreviewTitle}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[color:var(--t3)]">{lockedPreviewSub}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Column 3 — Action hub */}
              <aside className="flex min-w-0 flex-col lg:col-span-4">
                <div className="mt-6 space-y-2">
                  <button
                    type="button"
                    className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
                    onClick={() => openSourceModal('url')}
                  >
                    <Plus className="size-4" strokeWidth={2.5} aria-hidden />
                    Add source
                  </button>
                  <p className="text-center text-[10px] leading-relaxed text-[color:var(--t3)]">Website · PDF · CRM sync</p>
                  <button
                    type="button"
                    className="flex w-full min-h-[40px] items-center justify-center rounded-xl border border-[color:var(--line2)] bg-transparent px-4 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]"
                    onClick={() => setRegenOpen(true)}
                  >
                    Refresh
                  </button>
                </div>
              </aside>
          </div>
        </header>

        <section
          id="company-dna-profile-checklist"
          aria-labelledby="company-dna-checklist-heading"
          className="mb-7 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-none sm:mb-8"
        >
          <h2 id="company-dna-checklist-heading" className="sr-only">
            Training profile checklist by area
          </h2>
          <div className="grid min-w-0 grid-cols-2 divide-y divide-[color:var(--line)] sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:grid-cols-6">
            {HEALTH_STRIP.map(({ key, label }) => {
              const n = typeof hs[key] === 'number' ? Math.min(100, Math.max(0, hs[key])) : 0
              const b = healthBadge(n)
              const numColor = n === 0 ? 'var(--t3)' : healthScoreColor(n)
              const isStrong = n >= 80
              const isSelected = pillarModalKey === key

              return (
                <button
                  key={key}
                  type="button"
                  aria-label={`${label}: ${n}%. Open details.`}
                  aria-pressed={isSelected}
                  onClick={() => setPillarModalKey(key)}
                  className={cn(
                    'group min-w-0 w-full px-3 py-4 text-left transition-[background-color,color,box-shadow] duration-150 sm:px-4 sm:py-5 lg:px-3 lg:py-5',
                    'outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]',
                    isSelected &&
                      'bg-[color:var(--bt)] text-[color:var(--t1)] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--blue)_22%,transparent)]',
                    !isSelected && 'text-[color:var(--t2)] hover:bg-[color:var(--s2)]',
                  )}
                >
                  <p
                    className={cn(
                      'text-[10px] font-semibold uppercase tracking-[0.12em]',
                      isSelected ? 'text-[color:var(--t1)]' : 'text-[color:var(--t3)]',
                    )}
                  >
                    {label}
                  </p>
                  <span
                    className={cn(
                      'mt-2 block text-[18px] font-semibold tabular-nums leading-none tracking-[-0.04em] sm:text-[22px]',
                      (isStrong || isSelected) && 'text-[color:var(--blue)]',
                    )}
                    style={isStrong || isSelected ? undefined : { color: numColor }}
                  >
                    {n}%
                  </span>
                  <span
                    className={cn(
                      'mt-2 inline-flex max-w-full w-fit truncate rounded-full border border-transparent px-2 py-0.5 text-[9px] font-semibold leading-tight sm:text-[10px]',
                      isStrong && 'border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))]',
                    )}
                    style={{ color: b.c, background: b.bg }}
                  >
                    {b.t}
                  </span>
                  <div className="mt-2.5 h-[3px] w-full overflow-hidden rounded-full bg-[color:var(--s4)] ring-1 ring-inset ring-black/5 dark:ring-white/5 sm:mt-3.5">
                    <div
                      className="h-full rounded-full transition-[width] duration-500 ease-out"
                      style={{
                        width: `${n}%`,
                        background: n === 0 ? 'transparent' : n >= 80 ? 'var(--blue)' : healthScoreColor(n),
                      }}
                    />
                  </div>
                </button>
              )
            })}
          </div>

          <Dialog
            open={pillarModalKey !== null}
            onOpenChange={(next) => {
              if (!next) setPillarModalKey(null)
            }}
          >
            {pillarModalKey ? (
              <PillarScoreDetailDialog
                pillarKey={pillarModalKey}
                hs={hs}
                onAddSource={(tab) => {
                  setPillarModalKey(null)
                  openSourceModal(tab)
                }}
              />
            ) : null}
          </Dialog>
        </section>

        <div className="flex flex-col gap-8">
          {regenMsg ? (
            <div className="rounded-[8px] border border-[color:var(--line)] bg-[color:var(--s2)] px-[14px] py-3 text-[12px] leading-[1.4] text-[color:var(--t2)]">
              {regenMsg}
            </div>
          ) : null}

          <div className="flex flex-col gap-8 lg:flex-row lg:items-stretch lg:gap-10 xl:gap-12">
            <div className="flex min-h-0 w-full flex-1 flex-col">
              <SourceFilesSection
                files={files}
                onAddUrl={() => openSourceModal('url')}
                onAddFile={() => openSourceModal('file')}
                onConnectCrm={() => router.push('/settings/integrations')}
                stretchWithSiblingColumn
              />
            </div>

            <aside className="flex min-h-0 w-full shrink-0 flex-col lg:w-[min(100%,20rem)] xl:w-[22rem]">
              <div className="flex h-full min-h-0 w-full flex-1 flex-col items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-8 sm:px-7 sm:py-10">
                <CompanyDnaHowItWorks />
              </div>
            </aside>
          </div>

          <section
            className="mb-7 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-none"
            aria-label="Module suggestions"
          >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[color:var(--line)] px-5 py-4 sm:px-6 sm:py-5">
            <div className="flex min-w-0 gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]">
                <Boxes className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
                  Module library
                </p>
                <h2 className="mt-1 text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-lg">
                  Suggested practice modules
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
                  {suggestionTotal > 0
                    ? suggestionReady > 0
                      ? `${suggestionReady} ready to create · ${suggestionTotal} idea${suggestionTotal === 1 ? '' : 's'} in total`
                      : `${suggestionTotal} idea${suggestionTotal === 1 ? '' : 's'} — complete the steps on each row to turn them on`
                    : 'Ideas for tailored drills will show up here as your profile improves.'}
                </p>
              </div>
            </div>
            {anySuggestionReady ? (
              <Link
                href="/library/create"
                className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[color:var(--blue)] px-4 py-2.5 text-[12px] font-semibold text-white transition-[transform,box-shadow,opacity] duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_22px_-8px_color-mix(in_oklab,var(--blue)_50%,transparent)] hover:opacity-[0.98] active:translate-y-0"
              >
                Create in library
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openSourceModal('url')}
                className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-2.5 text-[12px] font-semibold text-[color:var(--t1)] transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] active:translate-y-0"
                title="Add sources to improve your profile"
              >
                Add sources
              </button>
            )}
          </div>

          <div className="px-3 py-3 sm:px-5 sm:py-4">
            {suggestions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-10 text-center">
                <Layers className="mx-auto size-8 text-[color:var(--t3)] opacity-80" aria-hidden />
                <p className="mt-3 text-[13px] font-medium text-[color:var(--t1)]">No suggestions yet</p>
                <p className="mx-auto mt-1 max-w-[40ch] text-[12px] leading-relaxed text-[color:var(--t2)]">
                  Add sources and core story fields so we can propose modules matched to your playbook.
                </p>
                <button
                  type="button"
                  onClick={() => openSourceModal('url')}
                  className="mt-4 inline-flex items-center justify-center rounded-xl bg-[color:var(--blue)] px-4 py-2 text-[12px] font-semibold text-white hover:opacity-95"
                >
                  Add your first source
                </button>
              </div>
            ) : (
              <ul className="space-y-2">
                {suggestions.map((s, i) => (
                  <li
                    key={`${s.category}-${s.title}-${i}`}
                    className="flex flex-col gap-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)]/80 p-4 transition-colors hover:border-[color:var(--line2)] sm:flex-row sm:items-center sm:gap-4"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--blue)]">
                      <Layers className="size-[18px]" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[13px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">{s.title}</p>
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                            s.ready
                              ? 'border border-[color:var(--gb)] bg-[color:var(--gt)] text-[color:var(--g)]'
                              : 'border border-[color:var(--ab)] bg-[color:var(--at)] text-[color:var(--a)]',
                          )}
                        >
                          {s.ready ? 'Ready' : 'Gated'}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] leading-snug text-[color:var(--t2)]">{s.reason}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                      {s.ready ? (
                        <Link
                          href="/library/create"
                          className="inline-flex items-center justify-center rounded-lg bg-[color:var(--blue)] px-3 py-2 text-[11px] font-semibold text-white hover:opacity-95"
                        >
                          Create module
                        </Link>
                      ) : (
                        <>
                          <span
                            className="max-w-[min(100%,240px)] rounded-lg border border-[color:var(--ab)] bg-[color:var(--at)] px-2.5 py-1.5 text-left text-[11px] font-medium leading-snug text-[color:var(--a)] sm:text-right"
                            title={moduleSuggestionGateLabel(s.blocker)}
                          >
                            {moduleSuggestionGateLabel(s.blocker)}
                          </span>
                          <button
                            type="button"
                            className="text-[11px] font-semibold text-[color:var(--blue)] underline decoration-[color:var(--blue)]/40 underline-offset-2 hover:decoration-[color:var(--blue)]"
                            onClick={() => openSourceModal('url')}
                          >
                            Add evidence
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
        </div>

      </div>

      <AddContentModal
        open={addOpen}
        initialTab={addTab}
        onClose={() => setAddOpen(false)}
        savedWebSources={savedWebSources}
        onUpdated={() => void refresh()}
      />

      {regenOpen ? (
        <div className={cn('fixed inset-0 z-[210] flex items-center justify-center p-4', DNA_PAGE_MODAL_OVERLAY)}>
          <div className="w-full max-w-md rounded-xl border border-[color:var(--line)] bg-[color:var(--s1)] p-5 shadow-xl">
            <p className="text-[15px] font-semibold text-[color:var(--t1)]">Refresh your company profile?</p>
            <p className="mt-2 text-[13px] text-[color:var(--t2)]">
              We&apos;ll read your saved sources again and update this page. Lessons you already created stay as they are — new ones benefit from fresher detail.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn-ghost text-[12px]" onClick={() => setRegenOpen(false)} disabled={regenBusy}>
                Cancel
              </button>
              <button type="button" className="btn-primary text-[12px]" disabled={regenBusy} onClick={() => void onRegenerate()}>
                {regenBusy ? 'Working…' : 'Refresh profile'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function SourceFilesSection({
  files,
  onAddUrl,
  onAddFile,
  onConnectCrm,
  stretchWithSiblingColumn,
}: {
  files: Record<string, unknown>[]
  onAddUrl: () => void
  onAddFile: () => void
  onConnectCrm: () => void
  /** When paired beside “How it works”, stretch to match sibling column height. */
  stretchWithSiblingColumn?: boolean
}) {
  const [libraryOpen, setLibraryOpen] = useState(false)
  const previewLimit = 6
  const sortedForPreview = useMemo(() => sortSourcesNewestFirst(files), [files])
  const visibleFiles = sortedForPreview.slice(0, previewLimit)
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
    <section
      className={cn(
        'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-5 sm:px-6 sm:py-6',
        stretchWithSiblingColumn ? 'mb-0 flex h-full min-h-0 flex-col' : 'mb-7',
      )}
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">Your sources</p>
          <h2 className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">What we use to update your profile</h2>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
            {files.length > 0
              ? `${files.length} saved source${files.length === 1 ? '' : 's'}. Adding more detail usually lifts your scores and objections.`
              : 'Start with your website, add documents next, then connect your CRM when you want call context.'}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[color:var(--blue)] px-4 py-2 text-xs font-semibold text-white transition-[transform,opacity] hover:-translate-y-px hover:opacity-95 active:translate-y-0"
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

      <div className={cn(stretchWithSiblingColumn && 'flex min-h-0 flex-1 flex-col')}>
      {files.length > 0 ? (
        <>
          <SourceFilesLibraryDialog
            open={libraryOpen}
            onOpenChange={setLibraryOpen}
            files={files}
            onAddSource={onAddUrl}
          />

          <div
            className={cn(
              'border-t border-[color:var(--line)] pt-5',
              stretchWithSiblingColumn && 'flex min-h-0 flex-1 flex-col',
            )}
          >
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-[12px] font-semibold text-[color:var(--t1)]">Latest uploads</p>
                <p className="text-[11px] text-[color:var(--t3)]">
                  Showing newest {Math.min(previewLimit, files.length)} of {files.length}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLibraryOpen(true)}
                  title="Opens a full catalogue of every saved document and link."
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-3.5 py-2 text-[12px] font-semibold text-[color:var(--t1)] shadow-none transition-[transform,border-color,background-color,color] duration-200 hover:-translate-y-px hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)] active:translate-y-0"
                >
                  <LayoutList className="size-[15px] opacity-80" strokeWidth={2} aria-hidden />
                  View complete library
                  <span className="tabular-nums text-[color:var(--t3)]">{files.length}</span>
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {visibleFiles.map((f, i) => {
              const fi = f as {
                name?: string
                type?: SourceFileType | string
                page_count?: number
                added_at?: string | null
                source?: string
              }
              const meta = fileTypeMeta(fi.type)
              const type = String(fi.type || '').toLowerCase()
              const defaultDetail = type === 'call' ? 'CRM recording' : type === 'text' ? 'Text note' : type === 'url' ? 'Website link' : 'Document'
              const origin = humanSourcePipeline(fi.source ?? undefined)

              const rowKey = `${fi.name || 'source'}-${String(fi.added_at ?? '')}-${i}`
              return (
                <button
                  key={rowKey}
                  type="button"
                  onClick={() => setLibraryOpen(true)}
                  className="flex min-w-0 items-start gap-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] px-3.5 py-3 text-left transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] hover:shadow-[0_12px_32px_-20px_rgba(0,0,0,0.5)] active:translate-y-0"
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
                      {origin ? `${origin} · ` : ''}
                      {fi.page_count ? `${fi.page_count} page${fi.page_count === 1 ? '' : 's'}` : defaultDetail}
                      {' · '}
                      {formatSourceDate(fi.added_at)}
                    </p>
                  </div>
                </button>
              )
            })}
              {hiddenCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setLibraryOpen(true)}
                  className="flex min-h-[92px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)]/80 px-3 py-4 text-center text-[color:var(--t2)] transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] hover:bg-[color:var(--bt)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s2)]"
                  aria-label={`View all ${hiddenCount} more saved sources`}
                >
                  <span className="text-[12px] font-semibold text-[color:var(--blue)]">+{hiddenCount} more</span>
                  <span className="text-[11px] leading-snug">Open full catalogue</span>
                  <LayoutList className="mt-0.5 size-4 opacity-60" aria-hidden />
                </button>
              ) : null}
            </div>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={onAddUrl}
          className={cn(
            'flex min-h-[112px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-5 text-center transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]',
            stretchWithSiblingColumn && 'min-h-[10rem] flex-1 sm:min-h-[12rem]',
          )}
        >
          <Upload className="size-5 text-[color:var(--blue)]" strokeWidth={2} aria-hidden />
          <span className="text-[13px] font-semibold text-[color:var(--t1)]">Start with your website</span>
          <span className="max-w-[44ch] text-[12px] leading-relaxed text-[color:var(--t2)]">
            Add your company URL first, then layer in documents and CRM data as the team grows.
          </span>
        </button>
      )}
      </div>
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
