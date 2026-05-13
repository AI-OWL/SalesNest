'use client'

import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  Boxes,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  Layers,
  LayoutList,
  Link2,
  Plug,
  Upload,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { defaultAppHomeForRole } from '@/lib/defaultAppHome'
import { postRegenerateDna, fetchDnaJob } from '@/lib/api/companyDna'
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
  loadModuleSuggestions,
} from '@/lib/companyDnaQuery'
import type { HealthScores, ModuleSuggestion, SourceFileType } from '@/types/companyDna'
import { AddContentModal, extractSavedWebSources } from '@/components/company-dna/AddContentModal'
import { DnaProfileReviewModal } from '@/components/company-dna/DnaProfileReviewModal'
import { CompanyDnaHowItWorks } from '@/components/company-dna/CompanyDnaHowItWorks'
import { CompanyDnaPlaybookPanel } from '@/components/company-dna/CompanyDnaPlaybookPanel'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import {
  CompanyDnaDashboardShell,
  type ModuleProgressInfo,
} from '@/components/company-dna/dashboard/CompanyDnaDashboardShell'
import { GlobalChromeActions } from '@/components/layout/GlobalChromeActions'

type DnaSourceTab = 'url' | 'file' | 'crm'

type DnaPageToastKind = 'success' | 'info' | 'error'

function CompanyDnaToastStack({
  items,
  onDismiss,
}: {
  items: { id: string; kind: DnaPageToastKind; text: string }[]
  onDismiss: (id: string) => void
}) {
  return (
    <div className="pointer-events-none fixed bottom-[max(1.5rem,env(safe-area-inset-bottom,0px))] right-[max(1.5rem,env(safe-area-inset-right,0px))] z-[120] flex flex-col gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          role="status"
          className="pointer-events-auto flex max-w-[min(380px,calc(100vw-2rem))] items-start gap-2.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[13px] leading-snug text-[color:var(--t1)] shadow-[0_12px_40px_-12px_rgba(0,0,0,0.75)]"
        >
          <span
            className={
              t.kind === 'success'
                ? 'mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#30D158]'
                : t.kind === 'error'
                  ? 'mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FF453A]'
                  : 'mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--blue)]'
            }
            aria-hidden
          />
          <p className="min-w-0 flex-1">{t.text}</p>
          <button
            type="button"
            className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[color:var(--t3)] transition hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            onClick={() => onDismiss(t.id)}
          >
            Dismiss
          </button>
        </div>
      ))}
    </div>
  )
}

function CompanyDnaSourcesSectionSkeleton() {
  return (
    <div
      className="flex flex-col gap-8 lg:flex-row lg:items-stretch lg:gap-10 xl:gap-12"
      aria-hidden
    >
      <div className="flex min-h-0 w-full flex-1 flex-col gap-4">
        <div className="h-5 w-44 animate-pulse rounded-md bg-[color:color-mix(in_oklab,var(--t1)_8%,var(--s2))]" />
        <div className="h-12 animate-pulse rounded-xl bg-[color:color-mix(in_oklab,var(--t1)_6%,var(--s2))]" />
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[4.5rem] animate-pulse rounded-xl border border-[color:color-mix(in_oklab,var(--line)_35%,transparent)] bg-[color:color-mix(in_oklab,var(--t1)_4%,var(--s2))]"
          />
        ))}
      </div>
      <aside className="flex w-full shrink-0 flex-col lg:w-[min(100%,20rem)] xl:w-[22rem]">
        <div className="min-h-[14rem] flex-1 animate-pulse rounded-2xl border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--t1)_5%,var(--s2))]" />
      </aside>
    </div>
  )
}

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

export type SourceLibraryFilter = 'all' | 'url' | 'document' | 'crm'

/** Split DNA `source_files` the same way as checklist counts / Add modal heuristics. */
export function filterSourcesByKind(
  files: Record<string, unknown>[],
  kind: Exclude<SourceLibraryFilter, 'all'>,
): Record<string, unknown>[] {
  return files.filter((raw) => {
    const f = raw as { type?: string; source?: string; url?: string; source_url?: string }
    const type = String(f.type ?? '').toLowerCase()
    const source = String(f.source ?? '').toLowerCase()
    const isUrl = type === 'url' || source === 'web' || Boolean(f.url || f.source_url)
    const isDoc = type === 'pdf' || type === 'doc' || type === 'docx'
    const isCrm = source === 'hubspot' || source === 'salesforce' || type === 'call'
    if (kind === 'url') return isUrl
    if (kind === 'document') return isDoc
    return isCrm
  })
}

function humanSourcePipeline(source: string | undefined): string | null {
  const s = String(source ?? '').toLowerCase()
  if (!s || s === 'upload' || s === 'manual') return 'Upload'
  if (s === 'web') return 'Website scrape'
  if (s === 'hubspot') return 'HubSpot'
  if (s === 'salesforce') return 'Salesforce'
  return s ? s.slice(0, 1).toUpperCase() + s.slice(1, 24) : null
}

type LibraryDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  files: Record<string, unknown>[]
  onAddSource: () => void
  /** When set, only rows for that datasource kind (counts match Action Hub cards). */
  filter?: SourceLibraryFilter
  /** Footer primary — depends on which catalogue is open */
  addSourceLabel?: string
}

const LIBRARY_HEADINGS: Record<
  SourceLibraryFilter,
  { title: string; empty: string; suffix: (n: number, total: number) => string }
> = {
  all: {
    title: 'Documents & links',
    empty: 'No sources saved yet — add a website, upload a file, or connect CRM.',
    suffix: (n, total) =>
      `Browse every saved file, URL, or CRM-connected item (${n}${total !== n ? ` of ${total}` : ''} shown).`,
  },
  url: {
    title: 'Website URLs',
    empty: 'No website URLs yet — use Add source → Websites to scrape a public page.',
    suffix: (n, total) =>
      `Pages we’ve scraped for positioning and language (${n}${total !== n ? ` of ${total} sources` : ''}).`,
  },
  document: {
    title: 'Uploaded documents',
    empty: 'No documents yet — upload PDF or Word files from Add source.',
    suffix: (n, total) =>
      `Files used for objections, pricing notes, and talk tracks (${n}${total !== n ? ` of ${total}` : ''}).`,
  },
  crm: {
    title: 'CRM & integrations',
    empty: 'Nothing synced yet — connect HubSpot or Salesforce under Settings → Integrations.',
    suffix: (n, total) =>
      `Connected CRM rows and call-derived context (${n}${total !== n ? ` of ${total}` : ''}).`,
  },
}

/** Full scrollable catalogue of uploaded / linked DNA sources — theme-aligned, no staged client files. */
function SourceFilesLibraryDialog({
  open,
  onOpenChange,
  files,
  onAddSource,
  filter = 'all',
  addSourceLabel = 'Add source',
}: LibraryDialogProps) {
  const totalAll = files.length
  const filtered = filter === 'all' ? files : filterSourcesByKind(files, filter)
  const rows = useMemo(() => sortSourcesNewestFirst(filtered), [filtered])
  const headingMeta = LIBRARY_HEADINGS[filter]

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
            {headingMeta.title}
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed text-slate-400 [font-family:var(--font-inter),system-ui,sans-serif]">
            {headingMeta.suffix(rows.length, totalAll)}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[min(52vh,480px)] overflow-auto border-b border-[color:var(--line)] sm:max-h-[min(58vh,520px)]">
          {rows.length === 0 ? (
            <p className="px-5 py-10 text-center text-[13px] leading-relaxed text-slate-400">{headingMeta.empty}</p>
          ) : (
          <table className="w-full min-w-[320px] border-collapse text-left text-[13px]">
            <thead className="sticky top-0 z-[1] border-b border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--s3)_85%,var(--s2)_15%)] shadow-[inset_0_-1px_0_0_var(--line)]">
              <tr className="uppercase tracking-[0.06em]">
                <th className="hidden w-[92px] px-4 py-3 text-[11px] font-semibold text-slate-300 sm:table-cell">
                  Kind
                </th>
                <th className="min-w-[40%] px-4 py-3 text-[11px] font-semibold text-slate-300">Name</th>
                <th className="hidden min-w-[20%] px-4 py-3 text-[11px] font-semibold text-slate-300 md:table-cell">
                  From
                </th>
                <th className="hidden w-[112px] px-4 py-3 text-[11px] font-semibold text-slate-300 lg:table-cell">
                  Added
                </th>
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
                const rowBadge = fileTypeMeta(fi.type)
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
                        style={rowBadge.badgeStyle}
                      >
                        {rowBadge.label}
                      </span>
                    </td>
                    <td className="min-w-0 align-top px-4 py-3">
                      <p className="break-words font-medium text-[color:var(--t1)]" title={fi.name || 'Untitled'}>
                        {fi.name || 'Untitled source'}
                      </p>
                      <p className="mt-1 text-[12px] text-slate-400 md:hidden">{detailParts.join(' · ')}</p>
                      <p className="mt-1 text-[12px] text-slate-400 lg:hidden">
                        {origin ? `${origin} · ` : ''}
                        Added {formatSourceDate(fi.added_at)}
                      </p>
                    </td>
                    <td className="hidden align-top px-4 py-3 text-slate-300 md:table-cell">
                      <span className="font-medium">{origin ?? '—'}</span>
                      <p className="mt-1 text-[12px] text-slate-400">{detailParts.join(' · ')}</p>
                    </td>
                    <td className="hidden align-top px-4 py-3 tabular-nums text-slate-400 lg:table-cell">
                      {formatSourceDate(fi.added_at)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:color-mix(in_oklab,var(--line)_50%,transparent)] bg-[color:color-mix(in_oklab,var(--t1)_2%,var(--s1))] px-5 py-4">
          <p className="text-[12px] font-medium text-slate-400">
            {rows.length === 0
              ? 'Nothing to show for this filter.'
              : `Showing ${rows.length} row${rows.length === 1 ? '' : 's'} · scroll the list above if needed`}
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
              {addSourceLabel}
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
  if (u === 'url')
    return {
      label: 'URL',
      badgeStyle: { background: 'rgba(79,142,247,0.12)', color: '#4F8EF7' },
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
          {sourceTabForPillar === 'file' ? 'Upload or paste' : 'Add website link'}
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
  const [addFileSubview, setAddFileSubview] = useState<'upload' | 'paste'>('upload')
  const [regenOpen, setRegenOpen] = useState(false)
  const [regenBusy, setRegenBusy] = useState(false)
  const [profileReviewOpen, setProfileReviewOpen] = useState(false)
  const [regenMsg, setRegenMsg] = useState<string | null>(null)
  const [pillarModalKey, setPillarModalKey] = useState<keyof HealthScores | null>(null)
  const healthChecklistRef = useRef<HTMLDetailsElement>(null)
  const searchParams = useSearchParams()
  const [dnaToasts, setDnaToasts] = useState<{ id: string; kind: DnaPageToastKind; text: string }[]>([])

  const pushDnaToast = useCallback((text: string, kind: DnaPageToastKind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    setDnaToasts((prev) => [...prev, { id, kind, text }])
    window.setTimeout(() => {
      setDnaToasts((prev) => prev.filter((t) => t.id !== id))
    }, 6500)
  }, [])

  const dismissDnaToast = useCallback((id: string) => {
    setDnaToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const {
    data: dna,
    isPending,
    isError,
    error,
  } = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
    placeholderData: (prev) => prev,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  })

  const { data: suggestions = [] } = useQuery({
    queryKey: companyDnaQueryKeys.suggestions,
    queryFn: async () => {
      try {
        return await loadModuleSuggestions()
      } catch {
        return [] as ModuleSuggestion[]
      }
    },
    enabled: Boolean(dna),
    staleTime: companyDnaStaleMs,
    refetchOnWindowFocus: true,
  })

  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: companyDnaQueryKeys.all })
  }, [qc])

  const files = useMemo(() => {
    const raw = dna?.source_files
    return Array.isArray(raw) ? raw : []
  }, [dna?.source_files])

  const savedWebSources = useMemo(() => extractSavedWebSources(files), [files])
  const sourceKinds = useMemo(() => countSourceKinds(files), [files])

  const openSourceModal = (tab: DnaSourceTab = 'url', opts?: { fileSubview?: 'upload' | 'paste' }) => {
    setAddTab(tab)
    setAddFileSubview(opts?.fileSubview ?? 'upload')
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

  useEffect(() => {
    if (searchParams.get('dna_ready') !== '1') return
    if (!dna) return
    const ts = searchParams.get('dna_ts') || '0'
    const ackKey = `sn_dna_ready_ack_${ts}`
    let showToast = true
    try {
      if (sessionStorage.getItem(ackKey) === '1') showToast = false
      else sessionStorage.setItem(ackKey, '1')
    } catch {
      /* ignore */
    }
    if (showToast) {
      pushDnaToast('DNA is ready—open Company DNA to refine.', 'success')
    }
    const qs = new URLSearchParams(searchParams.toString())
    qs.delete('dna_ready')
    qs.delete('dna_ts')
    const nextQs = qs.toString()
    const hash = typeof window !== 'undefined' ? window.location.hash : ''
    router.replace(`${pathname}${nextQs ? `?${nextQs}` : ''}${hash}`, { scroll: false })
  }, [dna, pathname, pushDnaToast, router, searchParams])

  useEffect(() => {
    if (!dna) return
    const scrollToId = (id: string) => {
      queueMicrotask(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
    const syncHash = () => {
      if (typeof window === 'undefined') return
      const h = window.location.hash
      if (h === '#company-dna-profile-checklist') {
        const el = healthChecklistRef.current
        if (el) {
          el.open = true
          queueMicrotask(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }))
        }
        return
      }
      if (h === '#company-dna-sources') {
        scrollToId('company-dna-sources')
        return
      }
      if (h === '#company-dna-suggested-modules') {
        scrollToId('company-dna-suggested-modules')
      }
    }
    syncHash()
    window.addEventListener('hashchange', syncHash)
    return () => window.removeEventListener('hashchange', syncHash)
  }, [dna])

  if (isPending && !dna) {
    const fromOnboarding = searchParams.get('dna_ready') === '1'
    return (
      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
        <div className="mx-auto w-full max-w-[1400px] px-6 pb-8 pt-6 sm:px-8 sm:pt-8">
          {fromOnboarding ? (
            <p className="mb-4 text-[13px] leading-snug text-[color:var(--t2)]" role="status" aria-live="polite">
              Loading your Company DNA…
            </p>
          ) : null}
          <CompanyDnaDashboardShell
            dna={null}
            isLoading
            showBack={pathname !== '/companydna' && pathname !== '/company-dna'}
            onBack={() => router.push(workspaceBackHref)}
            moduleProgress={null}
            onRefresh={refresh}
            openSourceModal={openSourceModal}
            onOpenRegenerate={() => setRegenOpen(true)}
            onOpenProfileReview={() => setProfileReviewOpen(true)}
          />
          <div className="mt-8 flex flex-col gap-8" aria-busy="true" aria-label="Loading Company DNA content">
            <CompanyDnaSourcesSectionSkeleton />
            <div className="h-40 animate-pulse rounded-2xl bg-[color:color-mix(in_oklab,var(--t1)_5%,var(--s2))]" />
          </div>
        </div>
        <AddContentModal
          open={addOpen}
          onClose={() => setAddOpen(false)}
          onUpdated={() => {
            setAddOpen(false)
            refresh()
          }}
          initialTab={addTab}
          initialFileSubview={addFileSubview}
          savedWebSources={[]}
        />
        <CompanyDnaToastStack items={dnaToasts} onDismiss={dismissDnaToast} />
      </div>
    )
  }

  if (isError || !dna) {
    const msg = error instanceof Error && error.message ? error.message : 'Could not load Company DNA.'
    return (
      <div className="relative sn-scrollbar-none min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
        <div className="pointer-events-none fixed right-[max(12px,env(safe-area-inset-right,0px))] z-[65] sm:right-[max(16px,env(safe-area-inset-right,0px))] md:right-[max(20px,env(safe-area-inset-right,0px))] top-[calc(env(safe-area-inset-top,0px)+4px)] md:top-[max(10px,calc(6px+env(safe-area-inset-top,0px)))]">
          <div className="pointer-events-auto">
            <GlobalChromeActions />
          </div>
        </div>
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
                onClick={() => void qc.invalidateQueries({ queryKey: companyDnaQueryKeys.all })}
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
          initialFileSubview={addFileSubview}
          savedWebSources={[]}
        />
        <CompanyDnaToastStack items={dnaToasts} onDismiss={dismissDnaToast} />
      </div>
    )
  }

  const hs = dna.health_scores

  const overallHealth = Math.min(100, Math.max(0, Math.round(Number(hs.overall) || 0)))
  const suggestionReady = suggestions.filter((s) => s.ready).length
  const suggestionTotal = suggestions.length
  const adminHighlights = Array.isArray(dna.admin_highlights) ? dna.admin_highlights.filter(Boolean) : []
  const adminGaps = Array.isArray(dna.admin_gaps) ? dna.admin_gaps.filter(Boolean) : []

  const needMoreSourcesForHint = Math.max(0, 2 - sourceKinds.total)

  const moduleProgress: ModuleProgressInfo = {
    overallScore: overallHealth,
    threshold: 40,
    sourceTotal: sourceKinds.total,
    needSourcesForIdeas: needMoreSourcesForHint,
    suggestionReady,
    suggestionTotal,
  }

  const anySuggestionReady = suggestions.some((s) => s.ready)

  const showHeaderBack = pathname !== '/companydna' && pathname !== '/company-dna'

  return (
    <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="mx-auto w-full max-w-[1400px] px-6 pb-8 pt-6 sm:px-8 sm:pt-8">
        <div className="mb-7 sm:mb-8">
          <CompanyDnaDashboardShell
            dna={dna}
            isLoading={false}
            showBack={showHeaderBack}
            onBack={() => router.push(workspaceBackHref)}
            moduleProgress={moduleProgress}
            onRefresh={refresh}
            openSourceModal={openSourceModal}
            onOpenRegenerate={() => setRegenOpen(true)}
            onOpenProfileReview={() => setProfileReviewOpen(true)}
            playbookReady={Boolean(dna.company_playbook?.trim())}
          />
        </div>

        <CompanyDnaPlaybookPanel
          playbook={dna.company_playbook}
          salesMethodology={dna.sales_methodology}
          onAddUrl={() => openSourceModal('url')}
          onAddFile={() => openSourceModal('file', { fileSubview: 'upload' })}
        />

        {(adminHighlights.length > 0 || adminGaps.length > 0) && (
          <details className="mb-7 rounded-lg bg-[color:color-mix(in_oklab,var(--t1)_4%,var(--s2))] sm:mb-8 [&_summary::-webkit-details-marker]:hidden">
            <summary className="cursor-pointer list-none px-4 py-3 text-[13px] font-semibold text-[color:var(--t2)] marker:content-none">
              Optional detail — highlights from your sources
            </summary>
            <div className="border-t border-[color:var(--line)] px-4 pb-4 pt-3" aria-label="Admin insights from your sources">
              {adminHighlights.length > 0 ? (
                <ul className="list-disc space-y-1.5 pl-4 text-[12px] leading-snug text-[color:var(--t2)] marker:text-[color:var(--blue)]">
                  {adminHighlights.slice(0, 6).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-[12px] text-[color:var(--t3)]">Add or refresh sources to generate bullet highlights.</p>
              )}
              {adminGaps.length > 0 ? (
                <div className="mt-3 border-t border-[color:var(--line)] pt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Suggested next steps</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-snug text-[color:var(--t3)]">
                    {adminGaps.slice(0, 3).map((g) => (
                      <li key={g}>{g}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </details>
        )}

        <div className="flex flex-col gap-8">
          {regenMsg ? (
            <div className="rounded-[8px] border border-[color:var(--line)] bg-[color:var(--s2)] px-[14px] py-3 text-[12px] leading-[1.4] text-[color:var(--t2)]">
              {regenMsg}
            </div>
          ) : null}

          <div
            id="company-dna-sources"
            className="scroll-mt-6 flex flex-col gap-8 lg:flex-row lg:items-stretch lg:gap-10 xl:gap-12"
          >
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
            id="company-dna-suggested-modules"
            className="scroll-mt-6 mb-7 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-none"
            aria-label="Suggested course modules from Company DNA"
          >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[color:var(--line)] px-5 py-4 sm:px-6 sm:py-5">
            <div className="flex min-w-0 gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]">
                <Boxes className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
                  Course builder
                </p>
                <h2 className="mt-1 text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-lg">
                  Suggested modules for your courses
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
                  Courses bundle multiple modules; each row below is one module idea. Finish the gated steps so ideas turn
                  into “Ready”, then create them in the library.
                </p>
                <p className="mt-2 text-[12px] font-medium leading-relaxed text-[color:var(--t2)]">
                  {suggestionTotal > 0
                    ? suggestionReady > 0
                      ? `${suggestionReady} ready to add to a course · ${suggestionTotal} idea${suggestionTotal === 1 ? '' : 's'} total`
                      : `${suggestionTotal} idea${suggestionTotal === 1 ? '' : 's'} — complete the blocker on each row to unlock it`
                    : 'Add sources and fill your profile so we can suggest modules matched to your playbook.'}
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
                          href="/library/create?method=upload"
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

        <details
          ref={healthChecklistRef}
          id="company-dna-profile-checklist"
          className="group overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-none [&_summary::-webkit-details-marker]:hidden"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 sm:px-5 marker:content-none">
            <div className="min-w-0 text-left">
              <p className="text-[13px] font-semibold text-[color:var(--t1)]">Health scores by area</p>
              <p className="mt-0.5 text-[12px] leading-snug text-[color:var(--t2)]">
                Overall {overallHealth}% — expand for pillar breakdown and quick adds
              </p>
            </div>
            <ChevronDown
              className="size-5 shrink-0 text-[color:var(--t3)] transition group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <div className="border-t border-[color:var(--line)] pb-3">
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
          </div>
        </details>
        </div>

      </div>

      <AddContentModal
        open={addOpen}
        initialTab={addTab}
        initialFileSubview={addFileSubview}
        onClose={() => setAddOpen(false)}
        savedWebSources={savedWebSources}
        onUpdated={() => void refresh()}
      />

      <DnaProfileReviewModal
        open={profileReviewOpen}
        onOpenChange={setProfileReviewOpen}
        dna={dna}
        onAddSources={() => {
          setProfileReviewOpen(false)
          openSourceModal('url')
        }}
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
      <CompanyDnaToastStack items={dnaToasts} onDismiss={dismissDnaToast} />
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
  const [libraryFilter, setLibraryFilter] = useState<SourceLibraryFilter>('all')

  const openLibrary = (filter: SourceLibraryFilter) => {
    setLibraryFilter(filter)
    setLibraryOpen(true)
  }
  const UPLOADS_PAGE_SIZE = 6
  const [uploadsPage, setUploadsPage] = useState(0)
  const [uploadsOpen, setUploadsOpen] = useState(true)
  const sortedForPreview = useMemo(() => sortSourcesNewestFirst(files), [files])
  const uploadsTotalPages = Math.max(1, Math.ceil(sortedForPreview.length / UPLOADS_PAGE_SIZE))
  const uploadsSafePage = Math.min(uploadsPage, uploadsTotalPages - 1)
  const uploadsStart = uploadsSafePage * UPLOADS_PAGE_SIZE
  const visibleFiles = sortedForPreview.slice(uploadsStart, uploadsStart + UPLOADS_PAGE_SIZE)

  useEffect(() => {
    setUploadsPage((p) => Math.min(p, Math.max(0, uploadsTotalPages - 1)))
  }, [files.length, uploadsTotalPages])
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
          onOpenList={() => openLibrary('url')}
          onPrimaryAction={onAddUrl}
        />
        <SourcePathCard
          icon={<FileText className="size-4" aria-hidden />}
          title="Documents"
          description="Upload decks, playbooks, talk tracks, pricing, and objection docs."
          count={documentCount}
          countLabel="Files"
          actionLabel="Upload"
          onOpenList={() => openLibrary('document')}
          onPrimaryAction={onAddFile}
        />
        <SourcePathCard
          icon={<Plug className="size-4" aria-hidden />}
          title="CRM integrations"
          description="Connect HubSpot or Salesforce for pipeline and call context."
          count={crmCount}
          countLabel="Synced"
          actionLabel="Connect CRM"
          onOpenList={() => openLibrary('crm')}
          onPrimaryAction={onConnectCrm}
        />
      </div>

      <div className={cn(stretchWithSiblingColumn && 'flex min-h-0 flex-1 flex-col')}>
      {files.length > 0 ? (
        <>
          <SourceFilesLibraryDialog
            open={libraryOpen}
            onOpenChange={setLibraryOpen}
            files={files}
            filter={libraryFilter}
            onAddSource={() => {
              if (libraryFilter === 'document') onAddFile()
              else if (libraryFilter === 'crm') onConnectCrm()
              else onAddUrl()
            }}
            addSourceLabel={
              libraryFilter === 'document'
                ? 'Upload document'
                : libraryFilter === 'crm'
                  ? 'Open integrations'
                  : 'Add source'
            }
          />

          <details
            open={uploadsOpen}
            onToggle={(e) => setUploadsOpen(e.currentTarget.open)}
            className={cn(
              'group border-t border-[color:var(--line)] pt-5 [&_summary::-webkit-details-marker]:hidden',
              stretchWithSiblingColumn && 'flex min-h-0 flex-1 flex-col',
            )}
          >
            <summary className="flex cursor-pointer list-none items-start justify-between gap-3 marker:content-none">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-[color:var(--t1)]">Latest uploads</p>
                <p className="mt-1 text-[12px] text-slate-400">
                  {files.length === 0
                    ? 'No files yet'
                    : uploadsTotalPages > 1
                      ? `Newest first · Page ${uploadsSafePage + 1} of ${uploadsTotalPages} · ${files.length} total`
                      : `${files.length} saved source${files.length === 1 ? '' : 's'} · newest first`}
                </p>
              </div>
              <ChevronDown
                className="mt-0.5 size-5 shrink-0 text-slate-500 transition group-open:rotate-180"
                aria-hidden
              />
            </summary>

            <div className={cn('mt-4', stretchWithSiblingColumn && 'flex min-h-0 flex-1 flex-col')}>
              <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => openLibrary('all')}
                  title="Opens a full catalogue of every saved document and link."
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-3.5 py-2 text-[12px] font-semibold text-[color:var(--t1)] shadow-none transition-[transform,border-color,background-color,color] duration-200 hover:-translate-y-px hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)] active:translate-y-0"
                >
                  <LayoutList className="size-[15px] opacity-80" strokeWidth={2} aria-hidden />
                  View complete library
                  <span className="tabular-nums text-slate-400">{files.length}</span>
                </button>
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
                  const defaultDetail =
                    type === 'call' ? 'CRM recording' : type === 'text' ? 'Text note' : type === 'url' ? 'Website link' : 'Document'
                  const origin = humanSourcePipeline(fi.source ?? undefined)

                  const rowKey = `${fi.name || 'source'}-${String(fi.added_at ?? '')}-${uploadsStart + i}`
                  return (
                    <button
                      key={rowKey}
                      type="button"
                      onClick={() => openLibrary('all')}
                      className="flex min-w-0 items-start gap-3 rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] px-3.5 py-3 text-left transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] hover:shadow-[0_12px_32px_-20px_rgba(0,0,0,0.5)] active:translate-y-0"
                    >
                      <span
                        className="mt-0.5 inline-flex w-11 shrink-0 items-center justify-center rounded-md px-2 py-1 text-[10px] font-semibold leading-none"
                        style={meta.badgeStyle}
                      >
                        {meta.label}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                          {fi.name || 'Untitled source'}
                        </p>
                        <p className="mt-1 text-[11px] leading-snug text-slate-400">
                          {origin ? `${origin} · ` : ''}
                          {fi.page_count ? `${fi.page_count} page${fi.page_count === 1 ? '' : 's'}` : defaultDetail}
                          {' · '}
                          {formatSourceDate(fi.added_at)}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>

              {uploadsTotalPages > 1 ? (
                <nav
                  className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[color:color-mix(in_oklab,var(--line)_50%,transparent)] pt-4"
                  aria-label="Upload list pages"
                >
                  <button
                    type="button"
                    disabled={uploadsSafePage <= 0}
                    onClick={() => setUploadsPage((p) => Math.max(0, p - 1))}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition hover:border-[color:var(--bb)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="size-4" aria-hidden />
                    Previous
                  </button>
                  <p className="text-[12px] tabular-nums text-slate-400">
                    Page {uploadsSafePage + 1} of {uploadsTotalPages}
                  </p>
                  <button
                    type="button"
                    disabled={uploadsSafePage >= uploadsTotalPages - 1}
                    onClick={() => setUploadsPage((p) => Math.min(uploadsTotalPages - 1, p + 1))}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition hover:border-[color:var(--bb)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="size-4" aria-hidden />
                  </button>
                </nav>
              ) : null}
            </div>
          </details>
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
  onOpenList,
  onPrimaryAction,
}: {
  icon: ReactNode
  title: string
  description: string
  count: number
  countLabel: string
  actionLabel: string
  /** Opens the filtered catalogue for this datasource type (count badge). */
  onOpenList: () => void
  /** Primary CTA at the bottom of the card. */
  onPrimaryAction: () => void
}) {
  return (
    <div className="group flex min-w-0 flex-col rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] p-4 text-left transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]">
      <div className="mb-3 flex items-start justify-between gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--blue)]">
          {icon}
        </span>
        <button
          type="button"
          title={`View ${count} saved ${countLabel.toLowerCase()}`}
          className="rounded-md bg-[color:var(--s2)] px-2 py-1 text-[10px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onOpenList()
          }}
        >
          <span className="tabular-nums text-[color:var(--t1)]">{count}</span> {countLabel}
        </button>
      </div>
      <p className="text-[13px] font-semibold text-[color:var(--t1)]">{title}</p>
      <p className="mt-1.5 min-h-[36px] text-[11px] leading-relaxed text-[color:var(--t2)]">{description}</p>
      <button
        type="button"
        className="mt-3 inline-flex w-fit text-left text-[11px] font-semibold text-[color:var(--blue)] group-hover:underline"
        onClick={onPrimaryAction}
      >
        {actionLabel}
      </button>
    </div>
  )
}
