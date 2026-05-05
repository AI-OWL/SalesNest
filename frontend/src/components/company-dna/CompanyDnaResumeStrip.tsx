'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { fetchCompanyDna } from '@/lib/api/companyDna'
import type { CompanyDnaWire, HealthScores } from '@/types/companyDna'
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

function needsAttention(dna: CompanyDnaWire): boolean {
  const o = Math.min(100, Math.max(0, Number(dna.health_scores.overall) || 0))
  if (o < 78) return true
  const src = countSourceKinds(dna.source_files)
  if (src.total < 2) return true
  for (const k of PILLAR_ORDER) {
    if ((Number(dna.health_scores[k]) || 0) < 42) return true
  }
  return false
}

function resumeCopy(dna: CompanyDnaWire): { headline: string; detail: string } {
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
      detail: 'Small additions to sources and sections compound into stronger AI practice.',
    }
  }

  return {
    headline: 'Keep Company DNA fresh',
    detail: 'Review sources and weak pillars so modules stay on-brand.',
  }
}

export type CompanyDnaResumeStripProps = {
  className?: string
  /** Pin under the top chrome when the shell main column scrolls (non–enterprise-frame pages). */
  sticky?: boolean
}

/**
 * Slim status row: profile %, where to continue, link into Company DNA.
 * Intended for AppShell (all in-app routes except DNA page + Hatch).
 */
export function CompanyDnaResumeStrip({ className, sticky }: CompanyDnaResumeStripProps) {
  const pathname = usePathname() ?? ''
  const role = useAuthStore((s) => s.role)

  const hideByRoute =
    pathname.startsWith('/companydna') ||
    pathname.startsWith('/company-dna') ||
    pathname.startsWith('/hatch') ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/onboarding')

  const stripEnabled = !hideByRoute && DNA_ROLES.has(role)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['company-dna', 'card'],
    queryFn: async () => {
      const r = await fetchCompanyDna()
      if (r.error || !r.data) throw new Error(r.error || 'Failed to load DNA')
      return r.data
    },
    staleTime: 60_000,
    enabled: stripEnabled,
  })

  if (!stripEnabled || isLoading || isError || !data || !needsAttention(data)) return null

  const overall = Math.min(100, Math.max(0, Math.round(Number(data.health_scores.overall) || 0)))
  const { headline, detail } = resumeCopy(data)

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'shrink-0 border-b border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-4 py-2.5 sm:px-5',
        sticky && 'sticky top-0 z-[12]',
        className,
      )}
    >
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0 sm:flex sm:min-w-0 sm:items-start sm:gap-3">
          <span className="mt-0.5 hidden h-7 w-0.5 shrink-0 rounded-full bg-[color:var(--blue)] sm:block" aria-hidden />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold leading-snug text-[color:var(--t1)]">{headline}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[color:var(--t2)]">{detail}</p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3 sm:justify-end">
          <div className="flex min-w-[140px] flex-1 items-center gap-2 sm:max-w-[220px] sm:flex-initial">
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
              <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${overall}%` }} />
            </div>
            <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">{overall}%</span>
          </div>
          <Link
            href="/companydna#company-dna-profile-checklist"
            className="inline-flex items-center gap-0.5 rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
          >
            Continue
            <ChevronRight className="size-3.5 opacity-90" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  )
}
