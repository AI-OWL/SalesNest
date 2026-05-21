'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
  loadModuleSuggestions,
} from '@/lib/companyDnaQuery'
import type { CompanyDnaWire, HealthScores, ModuleSuggestion } from '@/types/companyDna'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'

const DNA_ROLES = new Set(['owner', 'admin', 'manager'])

type PillarKey = keyof Omit<HealthScores, 'overall'>

const PILLAR_ORDER: PillarKey[] = ['product', 'icp', 'objections', 'competitors', 'pricing']

const PILLAR_LABEL: Record<PillarKey, string> = {
  product: 'Offer & narrative',
  icp: 'ICP & buyers',
  objections: 'Objections',
  competitors: 'Competitors',
  pricing: 'Pricing context',
}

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

function weakestPillar(hs: HealthScores): { key: PillarKey; score: number } | null {
  let best: { key: PillarKey; score: number } | null = null
  for (const k of PILLAR_ORDER) {
    const s = Math.min(100, Math.max(0, Number(hs[k]) || 0))
    if (!best || s < best.score) best = { key: k, score: s }
  }
  return best
}

/** Heuristic “needs work” from live DNA payload (sources + health), aligned with dashboard. */
function dnaNeedsAttention(dna: CompanyDnaWire): boolean {
  if (!dna.dna_built_at) return true
  const o = Math.min(100, Math.max(0, Number(dna.health_scores.overall) || 0))
  if (o < 78) return true
  const src = countSourceKinds(dna.source_files)
  if (src.total < 2) return true
  for (const k of PILLAR_ORDER) {
    if ((Number(dna.health_scores[k]) || 0) < 42) return true
  }
  return false
}

function moduleIdeasNeedWork(suggestions: ModuleSuggestion[]): boolean {
  return suggestions.some((s) => !s.ready)
}

function stripShouldShow(dna: CompanyDnaWire, suggestions: ModuleSuggestion[]): boolean {
  return dnaNeedsAttention(dna) || moduleIdeasNeedWork(suggestions)
}

/** Fallback copy derived only from live `CompanyDnaWire` fields (no invented numbers). */
function resumeCopyHeuristic(dna: CompanyDnaWire): { headline: string; detail: string } {
  const hs = dna.health_scores
  const src = countSourceKinds(dna.source_files)
  const overall = Math.min(100, Math.max(0, Number(hs.overall) || 0))

  if (src.total === 0) {
    return {
      headline: 'Pick up Company DNA where you left off',
      detail: 'Add a website, document, or CRM link so practice matches how you sell.',
    }
  }
  if (src.urls < 1) {
    return {
      headline: 'Next: add a website URL',
      detail: 'Public pages fill positioning, proof, and buyer language fastest.',
    }
  }
  if (src.total < 2) {
    return {
      headline: 'Almost there — add one more source',
      detail: 'Two sources unlock clearer module ideas and drills.',
    }
  }

  const w = weakestPillar(hs)
  if (w && w.score < 48) {
    return {
      headline: `Focus next: ${PILLAR_LABEL[w.key]}`,
      detail: `This area is at ${w.score}% — open Company DNA to add what reps actually use.`,
    }
  }

  if (overall < 78) {
    return {
      headline: 'Raise your company profile score',
      detail: 'Small additions to sources and sections compound into stronger Hatch practice.',
    }
  }

  return {
    headline: 'Keep Company DNA fresh',
    detail: 'Review sources and weak pillars so modules stay on-brand.',
  }
}

/**
 * Prefer server-authored strings: module-suggestion blockers, admin gaps, then heuristics on live wire.
 */
function resumeCopyFromBackend(dna: CompanyDnaWire, suggestions: ModuleSuggestion[]): { headline: string; detail: string } {
  const blocked = suggestions.find((s) => !s.ready)
  if (blocked) {
    const detail =
      (blocked.blocker && blocked.blocker.trim()) ||
      (blocked.reason && blocked.reason.trim()) ||
      'Open Company DNA to finish this area.'
    return { headline: blocked.title.trim() || 'Module idea blocked', detail }
  }

  if (dna.stale_draft_hint) {
    return {
      headline: 'Update Company DNA after recent changes',
      detail: 'Review sources and health scores so module ideas stay accurate.',
    }
  }

  const gap = dna.admin_gaps?.map((g) => String(g).trim()).find(Boolean)
  if (gap) {
    return { headline: 'Next step from your workspace', detail: gap }
  }

  return resumeCopyHeuristic(dna)
}

/** Deep-link into Company DNA so “Continue” opens the right section (rewrites to `/company-dna`). */
export function companyDnaContinueHref(dna: CompanyDnaWire, suggestions: ModuleSuggestion[]): string {
  const base = '/companydna'
  const src = countSourceKinds(dna.source_files)
  if (!dna.dna_built_at || src.total === 0 || src.urls < 1 || src.total < 2) {
    return `${base}#company-dna-sources`
  }
  if (suggestions.some((s) => !s.ready)) {
    return `${base}#company-dna-suggested-modules`
  }
  const hs = dna.health_scores
  const w = weakestPillar(hs)
  if (w && w.score < 48) {
    return `${base}#company-dna-profile-checklist`
  }
  const overall = Math.min(100, Math.max(0, Number(hs.overall) || 0))
  if (overall < 78) {
    return `${base}#company-dna-profile-checklist`
  }
  return `${base}#company-dna-profile-checklist`
}

export type CompanyDnaResumeStripProps = {
  className?: string
}

/**
 * Slim status row: live DNA health %, backend-driven “what’s left”, link into Company DNA at the right anchor.
 * Rendered at the top of the shell scroll column so it remains reachable on long pages (workspace, library, etc.).
 */
export function CompanyDnaResumeStrip({ className }: CompanyDnaResumeStripProps) {
  const pathname = usePathname() ?? ''
  const role = useAuthStore((s) => s.role)

  const hideByRoute =
    pathname.startsWith('/companydna') ||
    pathname.startsWith('/company-dna') ||
    pathname.startsWith('/hatch') ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/onboarding')

  const stripEnabled = !hideByRoute && DNA_ROLES.has(role)

  const dnaQuery = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
    enabled: stripEnabled,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  })

  const suggestionsQuery = useQuery({
    queryKey: companyDnaQueryKeys.suggestions,
    queryFn: loadModuleSuggestions,
    staleTime: companyDnaStaleMs,
    enabled: stripEnabled && Boolean(dnaQuery.data),
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  })

  if (!stripEnabled) return null
  if (dnaQuery.isLoading || dnaQuery.isError || !dnaQuery.data) return null

  const dna = dnaQuery.data

  if (dna && !suggestionsQuery.isFetched) return null

  const suggestions: ModuleSuggestion[] = suggestionsQuery.isError ? [] : (suggestionsQuery.data ?? [])

  if (!stripShouldShow(dna, suggestions)) return null

  const overall = Math.min(100, Math.max(0, Math.round(Number(dna.health_scores.overall) || 0)))
  const { headline, detail } = resumeCopyFromBackend(dna, suggestions)
  const continueHref = companyDnaContinueHref(dna, suggestions)

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'sticky top-0 z-[14] shrink-0 border-b border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))]',
        'py-2.5 pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] sm:pl-6 sm:pr-6',
        className,
      )}
    >
      <div className="mx-auto flex w-full min-w-0 max-w-[1400px] flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1 sm:flex sm:min-w-0 sm:items-start sm:gap-3 sm:pr-2">
          <span className="mt-0.5 hidden h-7 w-0.5 shrink-0 rounded-full bg-[color:var(--blue)] sm:block" aria-hidden />
          <div className="min-w-0">
            <p className="text-balance break-words text-[12px] font-semibold leading-snug text-[color:var(--t1)]">{headline}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[color:var(--t2)]">{detail}</p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 sm:flex-nowrap">
          <div className="flex w-full min-w-0 max-w-full items-center gap-2 sm:w-[min(220px,calc(100vw-12rem))] sm:max-w-[220px]">
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
              <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${overall}%` }} />
            </div>
            <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">{overall}%</span>
          </div>
          <Link
            href={continueHref}
            className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
          >
            Continue
            <ChevronRight className="size-3.5 opacity-90" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  )
}
