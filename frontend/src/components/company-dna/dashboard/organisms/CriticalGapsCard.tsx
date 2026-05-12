'use client'

import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import type { DnaGapItem } from '@/types/dnaDashboard'
import {
  CriticalGapRow,
  type GapSourceAction,
} from '@/components/company-dna/dashboard/molecules/CriticalGapRow'
import { cn } from '@/lib/utils'

const PREVIEW_COUNT = 3

export type CriticalGapsCardProps = {
  gaps: DnaGapItem[]
  coachTips: string[]
  onGapAction: (gap: DnaGapItem, action: GapSourceAction) => void
  className?: string
  isLoading?: boolean
  /** Anchor target from the summary card (e.g. #company-dna-fill-gaps). */
  id?: string
  /** Tighter header for side-by-side dashboard layout. */
  denseHeader?: boolean
}

export function CriticalGapsCard({
  gaps,
  coachTips,
  onGapAction,
  className,
  isLoading,
  id,
  denseHeader,
}: CriticalGapsCardProps) {
  const [showAll, setShowAll] = useState(false)
  const visible = showAll || gaps.length <= PREVIEW_COUNT ? gaps : gaps.slice(0, PREVIEW_COUNT)
  const rest = Math.max(0, gaps.length - PREVIEW_COUNT)

  return (
    <section id={id} className={cn('min-h-0 scroll-mt-6', className)} aria-busy={isLoading}>
      <div className={cn('flex items-start gap-3', denseHeader && 'items-center gap-2.5')}>
        <span
          className={cn(
            'flex shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-300',
            denseHeader ? 'size-8' : 'mt-0.5 size-9',
          )}
        >
          <AlertTriangle className={denseHeader ? 'size-3.5' : 'size-4'} aria-hidden strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">Fill the gaps</h2>
          <p
            className={cn(
              'text-slate-400',
              denseHeader ? 'mt-0.5 text-[12px] leading-snug' : 'mt-0.5 text-[13px] leading-relaxed',
            )}
          >
            {denseHeader ? 'Open a row to add evidence.' : 'Each row = one missing area. Open it to paste, link, or upload for that area.'}
          </p>
        </div>
      </div>

      {isLoading ? (
        <ul className="mt-4 flex flex-col gap-0 divide-y divide-[color:color-mix(in_oklab,var(--line)_40%,transparent)]" aria-hidden>
          {[0, 1, 2].map((i) => (
            <li key={i} className="py-3">
              <div className="h-5 w-2/3 animate-pulse rounded bg-[color:var(--s3)]" />
            </li>
          ))}
        </ul>
      ) : gaps.length === 0 ? (
        <p className="mt-4 text-[13px] leading-relaxed text-slate-400">
          Nothing critical is missing right now — you can still add sources anytime to sharpen practice content.
        </p>
      ) : (
        <>
          <ul className="mt-4" role="list">
            {visible.map((g) => (
              <CriticalGapRow key={g.id} gap={g} onChoose={(a) => onGapAction(g, a)} />
            ))}
          </ul>
          {!showAll && rest > 0 ? (
            <button
              type="button"
              className="mt-2 text-[12px] font-semibold text-[#3B82F6] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0C0E] rounded"
              onClick={() => setShowAll(true)}
            >
              Show {rest} more
            </button>
          ) : null}
        </>
      )}

      {coachTips.length > 0 ? (
        <details className="mt-6 rounded-lg bg-[color:color-mix(in_oklab,var(--t1)_3%,transparent)] px-3 py-2 [&_summary::-webkit-details-marker]:hidden">
          <summary className="cursor-pointer list-none text-[12px] font-semibold text-slate-300 marker:content-none">
            Extra suggestions ({coachTips.length}) — optional
          </summary>
          <ul className="mt-2 space-y-2 border-t border-[color:color-mix(in_oklab,var(--line)_45%,transparent)] pt-2 text-[12px] leading-snug text-slate-400">
            {coachTips.map((t, i) => (
              <li key={`${i}-${t.slice(0, 24)}`}>• {t}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  )
}
