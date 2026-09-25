'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Globe,
  Loader2,
  Plus,
  Plug,
  X,
} from 'lucide-react'
import { CompanyDnaDocumentFileUpload, rejectionSummary } from '@/components/ui/company-dna-document-file-upload'
import { analyzeDnaFile, addDnaText, addDnaUrl } from '@/lib/api/companyDna'
import { cn } from '@/lib/utils'
import type { CompanyDnaWire } from '@/types/companyDna'

/** Secondary paragraphs — brighter than raw `--t2` for readability on dark modal chrome. */
const TXT_BODY = 'text-[color:color-mix(in_oklab,var(--t2)_32%,var(--t1)_68%)]'
/** Fine print / captions — replaces `--t3`, which is too dim on `--s2` / `--s3`. */
const TXT_MUTED = 'text-[color:color-mix(in_oklab,var(--t2)_46%,var(--t1)_54%)]'

export type AddContentTab = 'url' | 'file' | 'crm'
export type AddContentFileSubview = 'upload' | 'paste'

type FileSubview = AddContentFileSubview

export type SavedWebSource = {
  id: string
  label: string
  /** Present when we persisted a usable link */
  href?: string | null
  addedAt?: string | null
}

export type AnalyzeSectionDetail = {
  section: string
  label: string
  snippet: string
  writtenTo: string
  cardId: string
  cardLabel: string
  applied: boolean
}

export type AnalyzeSuccessDetail = {
  kind: 'url' | 'file' | 'paste'
  count: number
  /** Human-readable lines explaining what the analysis looked for / found. */
  analysisLines: string[]
  /** Structured extraction rows for document uploads. */
  sectionDetails?: AnalyzeSectionDetail[]
  uncategorizedNote?: string | null
  newObjectionsFound?: number
  newCompetitorsFound?: number
  companyDna?: CompanyDnaWire
}

type Props = {
  open: boolean
  onClose: () => void
  /** Refetch DNA after ingest (parent usually invalidates TanStack queries). */
  onUpdated?: (dna?: CompanyDnaWire, detail?: AnalyzeSuccessDetail) => void
  initialTab?: AddContentTab
  /** When the documents tab opens, optionally land on pasted text instead of uploads. */
  initialFileSubview?: FileSubview
  /** URLs / web-derived rows already tied to DNA — shown inside the Website flow. */
  savedWebSources?: SavedWebSource[]
}

function mapSectionDetails(
  raw: Array<{
    section: string
    label: string
    snippet: string
    written_to: string
    card_id: string
    card_label: string
    applied: boolean
  }> | undefined,
): AnalyzeSectionDetail[] {
  if (!raw?.length) return []
  return raw.map((d) => ({
    section: d.section,
    label: d.label,
    snippet: d.snippet,
    writtenTo: d.written_to,
    cardId: d.card_id,
    cardLabel: d.card_label,
    applied: d.applied,
  }))
}

function explainFromSectionDetails(
  details: AnalyzeSectionDetail[],
  newObjections: number,
  newCompetitors: number,
  uncategorized: string | null | undefined,
): string[] {
  const lines: string[] = []
  if (details.length === 0) {
    lines.push('We saved the file to your sources library.')
  } else {
    lines.push('Here’s what we found and where it landed:')
  }
  for (const d of details) {
    const status = d.applied ? 'saved to' : 'detected (already covered or not applied) for'
    lines.push(`• ${d.label} → ${status} “${d.cardLabel}”`)
  }
  if (newCompetitors > 0) {
    lines.push(
      newCompetitors === 1
        ? '• Added 1 competitor name to your profile'
        : `• Added ${newCompetitors} competitor names to your profile`,
    )
  }
  if (newObjections > 0) {
    lines.push(
      newObjections === 1
        ? '• Added 1 new objection pattern'
        : `• Added ${newObjections} new objection patterns`,
    )
  }
  if (uncategorized) lines.push(uncategorized)
  lines.push('Open the matching profile cards below — their progress updates from this DNA content.')
  return lines
}

const URL_ANALYSIS_LINES = [
  'We read on-page copy for positioning, offer language, buyer phrases, pricing hints, and proof signals.',
  'Matching excerpts were merged into your product narrative (and objections/pricing when detected).',
  'Profile strength and the “What you sell” / ICP cards update from this DNA content.',
]

/** Narrow source_files[] to plausible website rows for UX display. */
export function extractSavedWebSources(files: Record<string, unknown>[]): SavedWebSource[] {
  return files.flatMap((f, i) => {
    const x = f as {
      name?: string
      type?: string
      source?: string
      url?: string
      source_url?: string
      added_at?: string | null
    }
    const type = String(x.type ?? '').toLowerCase()
    const source = String(x.source ?? '').toLowerCase()
    const href = String(x.url ?? x.source_url ?? '').trim() || undefined
    const rawName = (x.name ?? '').trim()
    const nameLooksLikeUrl = /^https?:\/\/.+/i.test(rawName)
    const isWeb =
      type === 'url' || source === 'web' || Boolean(href || nameLooksLikeUrl)
    if (!isWeb) return []

    const link = href ?? (nameLooksLikeUrl ? rawName : undefined)
    const label = rawName || link || `Website ${i + 1}`

    return [
      {
        id: `${link ?? rawName}-${i}`,
        label,
        href: link ?? null,
        addedAt: x.added_at ?? null,
      },
    ]
  })
}

/** What SalesNest emphasizes when scraping public HTML — surfaced for trust/transparency (not exhaustive of every micro-signal). */
const SCRAPE_TARGETS: { title: string; detail: string }[] = [
  { title: 'Positioning & headlines', detail: 'How you describe the product, categories, and value on key pages.' },
  { title: 'Offer & differentiation', detail: 'Feature language, integrations, competitor comparisons surfaced in copy.' },
  { title: 'Buyer facing language', detail: 'Phrases prospects see — useful for tailoring discovery drills.' },
  { title: 'Pricing & packaging hints', detail: 'Public plans, FAQs, ROI claims when published on site.' },
  { title: 'Proof & trust signals', detail: 'Logos, case studies, stats, testimonials referenced on page.' },
]

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function normalizeUrl(raw: string): string | undefined {
  const t = raw.trim()
  if (!/^https?:\/\//i.test(t)) return undefined
  try {
    const u = new URL(t)
    if (!u.hostname.includes('.')) return undefined
    return u.href.replace(/\/$/, '') || u.href
  } catch {
    return undefined
  }
}

export function AddContentModal({
  open,
  onClose,
  onUpdated,
  initialTab = 'url',
  initialFileSubview = 'upload',
  savedWebSources = [],
}: Props) {
  const rid = useId()
  const router = useRouter()
  const [mounted, setMounted] = useState(false)

  const scope: AddContentTab = initialTab ?? 'url'

  const [busy, setBusy] = useState(false)
  const [urlDraft, setUrlDraft] = useState('')
  const [queuedUrls, setQueuedUrls] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  /** File tab progress lines */
  const [fileSteps, setFileSteps] = useState<string[]>([])
  /** URL import: facet highlight + runtime status */
  const [activeFacet, setActiveFacet] = useState(0)
  const [importStepLabel, setImportStepLabel] = useState<string | null>(null)
  const [perUrlStatuses, setPerUrlStatuses] = useState<{ url: string; state: 'pending' | 'running' | 'ok' | 'err'; note?: string }[]>([])
  const [successBanner, setSuccessBanner] = useState<AnalyzeSuccessDetail | null>(null)

  /** PDF / Word queue (Ark FileUpload, controlled). */
  const [docQueue, setDocQueue] = useState<File[]>([])
  const [fileUploadHint, setFileUploadHint] = useState<string | null>(null)
  const [fileSubview, setFileSubview] = useState<FileSubview>('upload')
  const [pasteText, setPasteText] = useState('')
  const [pasteLabel, setPasteLabel] = useState('')

  const [savedCollapsed, setSavedCollapsed] = useState(false)

  const facetTimer = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopFacetAnimation = useCallback(() => {
    if (facetTimer.current) {
      clearInterval(facetTimer.current)
      facetTimer.current = null
    }
    setActiveFacet(0)
  }, [])

  const startFacetAnimation = useCallback(() => {
    stopFacetAnimation()
    let step = 0
    facetTimer.current = setInterval(() => {
      step = (step + 1) % SCRAPE_TARGETS.length
      setActiveFacet(step)
    }, 1200)
  }, [stopFacetAnimation])

  useEffect(() => {
    setMounted(true)
    return () => stopFacetAnimation()
  }, [stopFacetAnimation])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, onClose])

  useEffect(() => {
    if (!open) return
    setError(null)
    setUrlDraft('')
    setQueuedUrls([])
    setFileSteps([])
    setImportStepLabel(null)
    setPerUrlStatuses([])
    setSuccessBanner(null)
    setDocQueue([])
    setFileUploadHint(null)
    setPasteText('')
    setPasteLabel('')
    setFileSubview(initialTab === 'file' ? initialFileSubview ?? 'upload' : 'upload')
    stopFacetAnimation()
  }, [initialFileSubview, initialTab, open, stopFacetAnimation])

  const runPasteSubmit = useCallback(async () => {
    const t = pasteText.trim()
    if (t.length < 40) {
      setError('Add a bit more text — aim for at least a short paragraph so we can use it reliably.')
      return
    }

    setBusy(true)
    setError(null)
    setSuccessBanner(null)
    try {
      const label = pasteLabel.trim() || undefined
      const r = await addDnaText(t, label)
      if (r.error) {
        setError(r.error)
        return
      }
      const detail: AnalyzeSuccessDetail = {
        kind: 'paste',
        count: 1,
        analysisLines: [
          'We saved your notes into Company DNA and used them to strengthen buyer / ICP context where fields were empty.',
          'Profile strength updates when this content fills gaps the health score tracks.',
        ],
        companyDna: r.data ?? undefined,
      }
      setSuccessBanner(detail)
      setPasteText('')
      onUpdated?.(r.data ?? undefined, detail)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }, [onUpdated, pasteLabel, pasteText])

  useEffect(() => {
    if (!open || initialTab !== 'url') return
    setSavedCollapsed(savedWebSources.length > 4)
  }, [open, initialTab, savedWebSources.length])

  const runDocImports = useCallback(async () => {
    const files = [...docQueue]
    if (files.length === 0) return

    setBusy(true)
    setError(null)
    setFileUploadHint(null)
    setSuccessBanner(null)

    const allDetails: AnalyzeSectionDetail[] = []
    let objectionsFound = 0
    let competitorsFound = 0
    let lastDna: CompanyDnaWire | undefined
    let okCount = 0
    let uncategorized: string | null = null

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        setFileSteps([
          `Analyzing “${file.name}” (${i + 1} of ${files.length})…`,
          'Extracting text from your document…',
          'Surfacing objections, competitors & positioning cues…',
          'Merging findings into DNA…',
        ])
        const r = await analyzeDnaFile(file)
        if (r.error) {
          setError(r.error)
          return
        }
        okCount += 1
        if (r.data?.company_dna) lastDna = r.data.company_dna
        allDetails.push(...mapSectionDetails(r.data?.section_details))
        objectionsFound += r.data?.new_objections_found ?? 0
        competitorsFound += r.data?.new_competitors_found ?? 0
        if (r.data?.uncategorized_note) uncategorized = r.data.uncategorized_note
      }
      setDocQueue([])
      const detail: AnalyzeSuccessDetail = {
        kind: 'file',
        count: okCount,
        analysisLines: explainFromSectionDetails(
          allDetails,
          objectionsFound,
          competitorsFound,
          uncategorized,
        ),
        sectionDetails: allDetails,
        uncategorizedNote: uncategorized,
        newObjectionsFound: objectionsFound,
        newCompetitorsFound: competitorsFound,
        companyDna: lastDna,
      }
      setSuccessBanner(detail)
      onUpdated?.(lastDna, detail)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setBusy(false)
      setFileSteps([])
    }
  }, [docQueue, onUpdated])

  const addToQueue = useCallback(() => {
    const n = normalizeUrl(urlDraft)
    if (!n) {
      setError('Use a full link starting with https:// (for example https://acme.com).')
      return
    }
    setError(null)
    setSuccessBanner(null)
    setQueuedUrls((prev) => {
      if (prev.includes(n)) return prev
      return [...prev, n]
    })
    setUrlDraft('')
  }, [urlDraft])

  const runUrlImports = useCallback(async () => {
    const targets = [...queuedUrls]
    if (targets.length === 0) {
      const single = normalizeUrl(urlDraft)
      if (!single) {
        setError('Add at least one URL or paste a link to import.')
        return
      }
      targets.push(single)
      setUrlDraft('')
    }

    setBusy(true)
    setError(null)
    setSuccessBanner(null)
    setPerUrlStatuses(targets.map((u) => ({ url: u, state: 'pending' as const })))
    startFacetAnimation()

    let okCount = 0
    let failCount = 0
    let lastDna: CompanyDnaWire | undefined

    for (let i = 0; i < targets.length; i++) {
      const u = targets[i]
      setImportStepLabel(`Reading ${u}…`)
      setPerUrlStatuses((rows) =>
        rows.map((row) => (row.url === u ? { ...row, state: 'running' } : row)),
      )

      try {
        const r = await addDnaUrl(u)
        if (r.error) {
          failCount += 1
          setPerUrlStatuses((rows) =>
            rows.map((row) => (row.url === u ? { ...row, state: 'err', note: r.error ?? undefined } : row)),
          )
        } else {
          okCount += 1
          if (r.data) lastDna = r.data
          setPerUrlStatuses((rows) =>
            rows.map((row) => (row.url === u ? { ...row, state: 'ok' } : row)),
          )
        }
      } catch (e) {
        failCount += 1
        const msg = e instanceof Error ? e.message : 'Request failed'
        setPerUrlStatuses((rows) =>
          rows.map((row) => (row.url === u ? { ...row, state: 'err', note: msg } : row)),
        )
      }
    }

    stopFacetAnimation()
    setImportStepLabel(null)
    setBusy(false)
    setQueuedUrls([])

    if (okCount > 0) {
      const detail: AnalyzeSuccessDetail = {
        kind: 'url',
        count: okCount,
        analysisLines: URL_ANALYSIS_LINES,
        companyDna: lastDna,
      }
      setSuccessBanner(detail)
      onUpdated?.(lastDna, detail)
      if (failCount > 0) {
        setError(`${failCount} link${failCount === 1 ? '' : 's'} could not be imported. Check statuses above — successful sites are already merged.`)
      }
    } else {
      setError('We could not import any of those URLs. Check the links and try again.')
    }
  }, [queuedUrls, urlDraft, onUpdated, startFacetAnimation, stopFacetAnimation])

  const header = useMemo(() => {
    if (scope === 'url')
      return {
        title: 'Add websites',
        subtitle:
          'Import one or more public URLs. We read on-page copy to enrich your training profile — nothing here replaces your private CRM data.',
      }
    if (scope === 'file')
      return {
        title: 'Documents & notes',
        subtitle:
          'Upload PDF or Word files, or paste snippets from Slack, Docs, or a call transcript — we merge them into the same profile.',
      }
    return {
      title: 'Connect CRM',
      subtitle: 'Sync HubSpot or Salesforce so practice reflects how your team really sells.',
    }
  }, [scope])

  if (!mounted || !open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[560] flex items-center justify-center bg-black/20 p-3 backdrop-blur-2xl backdrop-saturate-150 supports-backdrop-filter:backdrop-blur-2xl sm:p-6"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${rid}-t`}
        className="flex max-h-[min(92vh,880px)] w-full max-w-[min(100vw-1.5rem,44rem)] flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_24px_80px_-24px_rgba(0,0,0,0.75)] sm:max-w-[min(100vw-3rem,42rem)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="border-b border-[color:var(--line)] px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]">
              {scope === 'url' ? <Globe className="size-5" strokeWidth={2} aria-hidden /> : null}
              {scope === 'file' ? <FileText className="size-5" strokeWidth={2} aria-hidden /> : null}
              {scope === 'crm' ? <Plug className="size-5" strokeWidth={2} aria-hidden /> : null}
            </span>
            <div className="min-w-0 flex-1">
              <h2 id={`${rid}-t`} className="text-[18px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-[19px]">
                {header.title}
              </h2>
              <p className={cn('mt-1.5 text-[13px] leading-relaxed', TXT_BODY)}>{header.subtitle}</p>
            </div>
          </div>
        </div>

        <div className="sn-scrollbar-none flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {successBanner ? (
            <div
              className="mb-4 flex items-start gap-2 rounded-xl border border-[color:color-mix(in_oklab,var(--g)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--g)_10%,var(--s4))] px-3.5 py-3 text-[13px] text-[color:var(--t1)]"
              role="status"
            >
              <Check className="mt-0.5 size-4 shrink-0 text-[color:var(--g)]" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {successBanner.kind === 'url'
                    ? `Analysis complete — ${successBanner.count} website${successBanner.count === 1 ? '' : 's'} incorporated`
                    : successBanner.kind === 'file'
                      ? `Analysis complete — ${successBanner.count} document${successBanner.count === 1 ? '' : 's'} analyzed`
                      : 'Notes added to your profile'}
                </p>
                {successBanner.sectionDetails && successBanner.sectionDetails.length > 0 ? (
                  <ul className="mt-2 space-y-2">
                    {successBanner.sectionDetails.map((d) => (
                      <li
                        key={`${d.section}-${d.cardId}-${d.snippet.slice(0, 24)}`}
                        className="rounded-lg border border-[color:color-mix(in_oklab,var(--g)_18%,var(--line2))] bg-[color:var(--s2)] px-3 py-2"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[12px] font-semibold text-[color:var(--t1)]">{d.label}</p>
                          <span
                            className={cn(
                              'rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                              d.applied
                                ? 'bg-[color:color-mix(in_oklab,var(--g)_14%,var(--s3))] text-[color:var(--g)]'
                                : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                            )}
                          >
                            {d.applied ? 'Saved' : 'Detected'}
                          </span>
                          {d.cardLabel ? (
                            <span className={cn('text-[11px]', TXT_MUTED)}>→ {d.cardLabel}</span>
                          ) : null}
                        </div>
                        {d.snippet ? (
                          <p className={cn('mt-1 text-[12px] leading-snug', TXT_BODY)}>{d.snippet}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className={cn('mt-1.5 space-y-1 text-[12px] leading-snug', TXT_BODY)}>
                    {successBanner.analysisLines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
                {successBanner.uncategorizedNote ? (
                  <p className={cn('mt-2 text-[12px] leading-snug', TXT_MUTED)}>
                    {successBanner.uncategorizedNote}
                  </p>
                ) : null}
                <p className={cn('mt-2 text-[12px]', TXT_MUTED)}>
                  Close this window to see updated card progress on Company DNA.
                </p>
              </div>
            </div>
          ) : null}

          {scope === 'url' ? (
            <div className="space-y-5">
              <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]">
                {savedWebSources.length === 0 ? (
                  <div className="px-4 py-3.5">
                    <p className="text-[12px] font-semibold text-[color:var(--t1)]">Saved website links</p>
                    <p className={cn('mt-1 text-[12px] leading-relaxed', TXT_MUTED)}>
                      Once you import a page, its link stays here so the team knows what feeds your profile refresh.
                    </p>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setSavedCollapsed((c) => !c)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[color:color-mix(in_oklab,var(--t1)_3%,var(--s2))]"
                    >
                      <div>
                        <p className="text-[12px] font-semibold text-[color:var(--t1)]">Saved website links</p>
                        <p className={cn('mt-0.5 text-[12px]', TXT_MUTED)}>
                          {`${savedWebSources.length} link${savedWebSources.length === 1 ? '' : 's'} on file · open external pages in a new tab`}
                        </p>
                      </div>
                      {savedCollapsed ? (
                        <ChevronRight className={cn('size-4', TXT_MUTED)} aria-hidden />
                      ) : (
                        <ChevronDown className={cn('size-4', TXT_MUTED)} aria-hidden />
                      )}
                    </button>
                    {!savedCollapsed ? (
                      <ul className="max-h-[200px] space-y-1 overflow-auto border-t border-[color:var(--line)] px-2 py-2 sm:max-h-[220px]">
                        {savedWebSources.map((s) => (
                          <li key={s.id}>
                            {s.href ? (
                              <a
                                href={s.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex min-w-0 items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-[12px] text-[color:var(--blue)] transition-colors hover:bg-[color:var(--s3)]"
                                title={s.href}
                              >
                                <span className="min-w-0 truncate font-medium">{s.label}</span>
                                <span className={cn('shrink-0 tabular-nums text-[10px]', TXT_MUTED)}>{formatShortDate(s.addedAt)}</span>
                              </a>
                            ) : (
                              <div
                                className={cn(
                                  'flex min-w-0 items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-[12px]',
                                  TXT_BODY,
                                )}
                                title={s.label}
                              >
                                <span className="min-w-0 truncate font-medium">{s.label}</span>
                                <span className={cn('shrink-0 tabular-nums text-[10px]', TXT_MUTED)}>{formatShortDate(s.addedAt)}</span>
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </>
                )}
              </section>

              <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
                <label htmlFor={`${rid}-url`} className="text-[12px] font-semibold text-[color:var(--t1)]">
                  Paste a public page URL
                </label>
                <p className={cn('mt-1 text-[12px] leading-relaxed', TXT_MUTED)}>
                  Homepages, product, pricing, security, and case-study pages all help. Add several, then import in one go.
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    id={`${rid}-url`}
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addToQueue()
                      }
                    }}
                    inputMode="url"
                    className="min-w-0 flex-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2.5 text-[13px] text-[color:var(--t1)] outline-none ring-0 transition-[border-color,box-shadow] focus:border-[color:var(--bb)] focus:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--blue)_25%,transparent)]"
                    placeholder="https://company.com/product"
                    disabled={busy}
                  />
                  <button
                    type="button"
                    disabled={busy}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-2.5 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] disabled:opacity-50"
                    onClick={addToQueue}
                  >
                    <Plus className="size-3.5" aria-hidden />
                    Add to list
                  </button>
                </div>

                {queuedUrls.length > 0 ? (
                  <ul className="mt-3 flex flex-wrap gap-2" aria-label="URLs ready to import">
                    {queuedUrls.map((u) => (
                      <li
                        key={u}
                        className="group flex max-w-full items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] py-1 pl-3 pr-1 text-[11px] text-[color:var(--t1)]"
                      >
                        <span className="max-w-[min(52vw,22rem)] truncate font-mono">{u}</span>
                        <button
                          type="button"
                          disabled={busy}
                          className={cn(
                            'rounded-full p-1 transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] disabled:opacity-40',
                            TXT_MUTED,
                          )}
                          aria-label={`Remove ${u} from list`}
                          onClick={() => setQueuedUrls((q) => q.filter((x) => x !== u))}
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {error ? (
                  <p className="mt-3 flex items-start gap-2 text-[12px] font-medium text-[color:var(--r)]">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    {error}
                  </p>
                ) : null}
              </section>

              <section className="rounded-xl border border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s2))] p-4">
                <p className={cn('text-[11px] font-semibold uppercase tracking-[0.1em]', TXT_MUTED)}>
                  What we pull from each page
                </p>
                <ul className="mt-3 space-y-2.5">
                  {SCRAPE_TARGETS.map((item, i) => {
                    const pulse = busy && i === activeFacet
                    return (
                      <li
                        key={item.title}
                        className={`flex gap-2.5 rounded-lg border px-3 py-2 transition-colors ${
                          pulse
                            ? 'border-[color:color-mix(in_oklab,var(--blue)_45%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))]'
                            : 'border-transparent bg-[color:var(--s3)]/60'
                        }`}
                      >
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] text-[10px] font-bold text-[color:var(--blue)]">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold text-[color:var(--t1)]">{item.title}</p>
                          <p className={cn('mt-0.5 text-[12px] leading-snug', TXT_BODY)}>{item.detail}</p>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                {importStepLabel ? (
                  <p className="mt-3 flex items-center gap-2 text-[12px] font-medium text-[color:var(--blue)]">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    {importStepLabel}
                  </p>
                ) : null}
                {perUrlStatuses.length > 0 ? (
                  <ul className="mt-3 space-y-1.5 border-t border-[color:color-mix(in_oklab,var(--blue)_15%,var(--line))] pt-3">
                    {perUrlStatuses.map((row) => (
                      <li key={row.url} className="flex min-w-0 items-start justify-between gap-2 text-[11px]">
                        <span
                          className={cn('min-w-0 truncate font-mono', TXT_BODY)}
                          title={row.note ? `${row.url} — ${row.note}` : row.url}
                        >
                          {row.url}
                        </span>
                        <span className="shrink-0">
                          {row.state === 'pending' ? <span className={TXT_MUTED}>Queued</span> : null}
                          {row.state === 'running' ? <span className="text-[color:var(--blue)]">Reading…</span> : null}
                          {row.state === 'ok' ? <span className="text-[color:var(--g)]">Done</span> : null}
                          {row.state === 'err' ? <span className="text-[color:var(--r)]">Issue</span> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            </div>
          ) : null}

          {scope === 'file' ? (
            <div className="space-y-4">
              {error ? (
                <p className="flex items-start gap-2 text-[12px] font-medium text-[color:var(--r)]">
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {error}
                </p>
              ) : null}
              <div className="flex rounded-xl bg-[color:var(--s2)] p-1" role="tablist" aria-label="Document source kind">
                <button
                  type="button"
                  role="tab"
                  aria-selected={fileSubview === 'upload'}
                  className={cn(
                    'min-h-10 flex-1 rounded-lg px-3 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/45',
                    fileSubview === 'upload'
                      ? 'bg-[color:var(--s3)] text-[color:var(--t1)] shadow-sm'
                      : cn('text-slate-400 hover:text-[color:var(--t2)]'),
                  )}
                  onClick={() => {
                    setFileSubview('upload')
                    setError(null)
                  }}
                >
                  Upload files
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={fileSubview === 'paste'}
                  className={cn(
                    'min-h-10 flex-1 rounded-lg px-3 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/45',
                    fileSubview === 'paste'
                      ? 'bg-[color:var(--s3)] text-[color:var(--t1)] shadow-sm'
                      : cn('text-slate-400 hover:text-[color:var(--t2)]'),
                  )}
                  onClick={() => {
                    setFileSubview('paste')
                    setError(null)
                  }}
                >
                  Paste text
                </button>
              </div>

              {fileSubview === 'upload' ? (
                <>
                  <CompanyDnaDocumentFileUpload
                    disabled={busy}
                    acceptedFiles={docQueue}
                    onAcceptedFilesChange={(files) => {
                      setDocQueue(files)
                      setFileUploadHint(null)
                      setError(null)
                    }}
                    onRejections={(rows) => {
                      const msg = rejectionSummary(rows)
                      setFileUploadHint(msg)
                      setError(msg)
                    }}
                    fileSteps={fileSteps}
                    uploadHint={fileUploadHint}
                  />
                  <p className={cn('text-[12px] leading-relaxed', TXT_MUTED)}>
                    Decks, playbooks, objection sheets, and talk tracks — add files, then analyze in one pass.
                  </p>
                </>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label htmlFor={`${rid}-paste-label`} className="text-[12px] font-semibold text-[color:var(--t1)]">
                      Short label (optional)
                    </label>
                    <input
                      id={`${rid}-paste-label`}
                      value={pasteLabel}
                      onChange={(e) => setPasteLabel(e.target.value)}
                      placeholder="e.g. ICP notes from Q1 offsite"
                      disabled={busy}
                      className="mt-1.5 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2.5 text-[13px] text-[color:var(--t1)] outline-none focus:border-[color:var(--bb)]"
                    />
                  </div>
                  <div>
                    <label htmlFor={`${rid}-paste-body`} className="text-[12px] font-semibold text-[color:var(--t1)]">
                      Notes, bullets, or transcript excerpt
                    </label>
                    <textarea
                      id={`${rid}-paste-body`}
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      disabled={busy}
                      rows={10}
                      placeholder="Paste buyer roles, pains, objections, pricing talk tracks, or anything your reps should practice against…"
                      className="mt-1.5 w-full resize-y rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2.5 text-[13px] leading-relaxed text-[color:var(--t1)] outline-none focus:border-[color:var(--bb)]"
                    />
                    <p className={cn('mt-1.5 text-[11px]', TXT_MUTED)}>
                      {pasteText.trim().length === 0
                        ? 'Enter notes above to enable Add to profile.'
                        : pasteText.trim().length < 40
                          ? `${Math.max(0, 40 - pasteText.trim().length)} more characters recommended for best results.`
                          : 'Ready to add.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {scope === 'crm' ? (
            <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5">
              <p className="text-[14px] font-semibold text-[color:var(--t1)]">Use Integrations</p>
              <p className={cn('mt-2 text-[13px] leading-relaxed', TXT_BODY)}>
                Open the integrations page to connect HubSpot or Salesforce securely. We only read what your admin authorizes.
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line)] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            disabled={busy}
            className={cn(
              'text-[12px] font-medium transition-colors hover:text-[color:var(--t1)] disabled:opacity-40',
              TXT_MUTED,
            )}
            onClick={onClose}
          >
            {successBanner ? 'Close' : 'Cancel'}
          </button>

          {scope === 'url' ? (
            <button
              type="button"
              disabled={busy || (queuedUrls.length === 0 && !normalizeUrl(urlDraft))}
              className="inline-flex min-h-[44px] min-w-[160px] items-center justify-center rounded-xl bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-none transition-[transform,box-shadow,opacity] hover:-translate-y-px hover:shadow-[0_12px_32px_-12px_color-mix(in_oklab,var(--blue)_55%,transparent)] disabled:translate-y-0 disabled:opacity-45"
              onClick={() => void runUrlImports()}
            >
              {busy ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                  Importing…
                </>
              ) : queuedUrls.length > 1 ? (
                `Import ${queuedUrls.length} websites`
              ) : queuedUrls.length === 1 ? (
                'Import website'
              ) : (
                'Import website'
              )}
            </button>
          ) : null}

          {scope === 'crm' ? (
            <button
              type="button"
              className="rounded-xl bg-[color:var(--blue)] px-4 py-2.5 text-[12px] font-semibold text-white"
              onClick={() => router.push('/settings/integrations')}
            >
              Open integrations
            </button>
          ) : null}

          {scope === 'file' && fileSubview === 'upload' ? (
            docQueue.length > 0 ? (
              <button
                type="button"
                disabled={busy}
                className="inline-flex min-h-[44px] min-w-[160px] items-center justify-center rounded-xl bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-none transition-[transform,box-shadow,opacity] hover:-translate-y-px hover:shadow-[0_12px_32px_-12px_color-mix(in_oklab,var(--blue)_55%,transparent)] disabled:translate-y-0 disabled:opacity-45"
                onClick={() => void runDocImports()}
              >
                {busy ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                    Analyzing…
                  </>
                ) : docQueue.length === 1 ? (
                  'Analyze document'
                ) : (
                  `Analyze ${docQueue.length} documents`
                )}
              </button>
            ) : (
              <span className={cn('text-[12px]', TXT_MUTED)}>
                {busy ? 'Processing…' : 'Add PDF or Word files above, then analyze.'}
              </span>
            )
          ) : null}

          {scope === 'file' && fileSubview === 'paste' ? (
            <button
              type="button"
              disabled={busy || pasteText.trim().length === 0}
              className="inline-flex min-h-[44px] min-w-[160px] items-center justify-center rounded-xl bg-[color:var(--blue)] px-5 py-2.5 text-[13px] font-semibold text-white shadow-none transition-[transform,box-shadow,opacity] hover:-translate-y-px hover:shadow-[0_12px_32px_-12px_color-mix(in_oklab,var(--blue)_55%,transparent)] disabled:translate-y-0 disabled:opacity-45"
              onClick={() => void runPasteSubmit()}
            >
              {busy ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                  Saving…
                </>
              ) : (
                'Add to profile'
              )}
            </button>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  )
}
