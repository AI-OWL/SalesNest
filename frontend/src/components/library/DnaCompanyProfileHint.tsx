'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import type { LucideIcon } from 'lucide-react'
import { ArrowUpRight, Layers, MessageSquareWarning, Target } from 'lucide-react'
import type { CompanyDnaWire } from '@/types/companyDna'
import { companyDnaQueryKeys, companyDnaStaleMs, loadCompanyDnaWire } from '@/lib/companyDnaQuery'
import { cn } from '@/lib/utils'

const DNA_HREF = '/companydna'

function statTile({
  icon: Icon,
  label,
  value,
  sub,
  highlight,
}: {
  icon: LucideIcon
  label: string
  value: ReactNode
  sub?: string
  highlight?: boolean
}) {
  return (
    <div
      className={cn(
        'rounded-lg border px-3 py-2.5',
        highlight
          ? 'border-[color:var(--bb)] bg-[color:var(--bt)]'
          : 'border-[color:var(--line2)] bg-[color:var(--bg)]',
      )}
    >
      <div className="flex items-center gap-2 text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
        <Icon className="size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden strokeWidth={2} />
        {label}
      </div>
      <p className="mt-2 text-sn-lg font-semibold tabular-nums tracking-tight text-[color:var(--t1)]">{value}</p>
      {sub ? <p className="mt-0.5 text-sn-xs leading-snug text-[color:var(--t3)]">{sub}</p> : null}
    </div>
  )
}

function topObjections(dna: CompanyDnaWire, limit = 2): string[] {
  const freqRank: Record<string, number> = { very_common: 3, common: 2, occasional: 1 }
  return [...dna.objections]
    .sort((a, b) => (freqRank[b.frequency] ?? 0) - (freqRank[a.frequency] ?? 0))
    .slice(0, limit)
    .map((o) => o.text)
}

export function DnaCompanyProfileHint({ className }: { className?: string }) {
  const { data: dna, isPending, isError } = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
  })

  const updatedShort =
    dna?.last_updated_at &&
    new Date(dna.last_updated_at).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })

  const icpBuyer = dna?.icp?.buyer_role?.trim() ?? ''
  const icpPains = dna?.icp?.pain_points?.filter(Boolean) ?? []
  const valueProps = dna?.value_propositions?.filter(Boolean) ?? []
  const competitorNames = dna?.competitors?.map((c) => c.name?.trim()).filter(Boolean) ?? []
  const objectionsPreview = dna ? topObjections(dna, 2) : []
  const overall = Math.round(dna?.health_scores?.overall ?? 0)

  const icpSignals = !!icpBuyer || icpPains.length > 0
  const objectionsCount = dna?.objections?.length ?? 0
  const icpBuyerShort = icpBuyer.length > 30 ? `${icpBuyer.slice(0, 30)}…` : icpBuyer || undefined

  return (
    <aside
      className={cn(
        /* Match hero vertical rhythm — same eyebrow scale as left “Modules” strip */
        'flex h-full min-h-0 w-full flex-col overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)]',
        className,
      )}
      aria-label="Signals we use for module generation"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-3 sm:px-6">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--t3)]">
          Signals for generation
        </p>
        {updatedShort ? (
          <span className="shrink-0 rounded-full bg-[color:var(--s3)] px-2.5 py-1 text-sn-xs font-medium text-[color:var(--t3)]">
            Updated {updatedShort}
          </span>
        ) : null}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 p-5 sm:p-6">
        {isPending ? (
          <div className="space-y-4 animate-pulse" aria-hidden>
            <div className="h-5 w-[70%] rounded bg-[color:var(--s3)]" />
            <div className="grid grid-cols-3 gap-2">
              <div className="h-20 rounded-lg bg-[color:var(--s3)]" />
              <div className="h-20 rounded-lg bg-[color:var(--s3)]" />
              <div className="h-20 rounded-lg bg-[color:var(--s3)]" />
            </div>
            <div className="h-12 w-full rounded-lg bg-[color:var(--s3)]" />
            <div className="h-12 w-full rounded-lg bg-[color:var(--s3)]" />
          </div>
        ) : isError ? (
          <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">Couldn&apos;t load DNA signals.</p>
        ) : !dna || !dna.company_name?.trim() ? (
          <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
            Add company knowledge once. Lesson scripts and drills will anchor to objections, prospect context, and your value props.
          </p>
        ) : (
          <>
            <div>
              <h2 className="truncate text-sn-base font-semibold leading-tight text-[color:var(--t1)]" title={dna.company_name}>
                {dna.company_name}
              </h2>
              {dna.industry ? (
                <p className="mt-1 text-sn-xs text-[color:var(--t3)]">{dna.industry}</p>
              ) : (
                <p className="mt-1 text-sn-xs text-[color:var(--t3)]">Industry not set · still usable if objections & ICP exist</p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {statTile({
                icon: Layers,
                label: 'Strength',
                value: `${overall}%`,
                sub: overall >= 65 ? 'Good for tailoring' : 'Refine DNA for sharper lessons',
                highlight: overall >= 65,
              })}
              {statTile({
                icon: MessageSquareWarning,
                label: 'Objections',
                value: objectionsCount,
                sub: objectionsCount ? 'Feeds drills & replies' : 'Add to sharpen practice',
                highlight: objectionsCount >= 3,
              })}
              {statTile({
                icon: Target,
                label: 'ICP',
                value: icpSignals ? 'Ready' : '0',
                sub: icpBuyerShort ?? 'Define prospect role and pains',
                highlight: !!icpBuyer && icpPains.length > 0,
              })}
            </div>

            {/* Highlight: what materially shapes the module */}
            <div className="space-y-2">
              <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                Lesson fuel (priority)
              </p>
              {objectionsPreview.length > 0 ? (
                <ul className="space-y-2">
                  {objectionsPreview.map((t, i) => (
                    <li
                      key={i}
                      className="rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-3 py-2 text-sn-sm leading-snug text-[color:var(--t1)]"
                    >
                      <span className="mr-2 inline-flex shrink-0 rounded bg-[color:var(--bt)] px-1.5 py-0.5 align-middle text-sn-xs font-bold uppercase tracking-wide text-[color:var(--blue)]">
                        Objection
                      </span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sn-xs text-[color:var(--t3)]">No objections on file · modules will lean on DNA defaults until you add them.</p>
              )}
            </div>

            {valueProps.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                  Messaging hooks
                </p>
                <div className="flex flex-wrap gap-2">
                  {valueProps.slice(0, 4).map((vp, idx) => (
                    <span
                      key={`${vp.slice(0, 24)}-${idx}`}
                      className="max-w-[100%] truncate rounded-full border border-[color:var(--bb)] bg-[color:var(--s3)] px-3 py-1 text-sn-xs font-medium text-[color:var(--t1)]"
                      title={vp}
                    >
                      {vp.length > 48 ? `${vp.slice(0, 48)}…` : vp}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {icpBuyer || icpPains.length > 0 ? (
              <div className="space-y-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--bg)] px-3 py-3">
                <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">Prospect snapshot</p>
                {icpBuyer ? <p className="text-sn-sm font-medium text-[color:var(--t1)]">{icpBuyer}</p> : null}
                {icpPains[0] ? (
                  <p className="text-sn-xs leading-relaxed text-[color:var(--t2)]" title={icpPains[0]}>
                    Pain: <span className="text-[color:var(--t1)]">{icpPains[0]}</span>
                  </p>
                ) : null}
              </div>
            ) : null}

            {competitorNames.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">
                  Competitive names (tone)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {competitorNames.slice(0, 5).map((name) => (
                    <span
                      key={name}
                      className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t2)]"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}

        <Link
          href={DNA_HREF}
          className={cn(
            'mt-auto inline-flex items-center justify-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-2.5 text-sn-sm font-semibold text-[color:var(--blue)] transition-colors duration-200',
            'hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bb)]',
          )}
        >
          Tune Company Information
          <ArrowUpRight className="size-4 shrink-0 opacity-90" aria-hidden strokeWidth={2} />
        </Link>
      </div>
    </aside>
  )
}
