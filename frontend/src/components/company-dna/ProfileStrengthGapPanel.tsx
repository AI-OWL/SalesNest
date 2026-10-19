'use client'

import type { ProfileStrengthDimension, ProfileStrengthGapsWire } from '@/types/companyDna'
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import { cn } from '@/lib/utils'

export type ProfileStrengthGapPanelProps = {
  gaps: ProfileStrengthGapsWire
  onGapClick: (dimension: ProfileStrengthDimension) => void
  onStartGuided: () => void
  onAddSource?: () => void
  className?: string
}

const SIMPLE_COPY: Record<ProfileStrengthDimension, { title: string; hint: string }> = {
  product: { title: 'Your product', hint: 'Website or sales deck' },
  objections: { title: 'Pushback', hint: 'What buyers say no to' },
  icp: { title: 'Buyers', hint: 'Who you sell to' },
  competitors: { title: 'Competitors', hint: 'How you win' },
  pricing: { title: 'Pricing', hint: 'How you talk about price' },
}

/** Compact next steps — short copy, tap a topic to answer. */
export function ProfileStrengthGapPanel({
  gaps,
  onGapClick,
  onStartGuided,
  onAddSource,
  className,
}: ProfileStrengthGapPanelProps) {
  if (gaps.remaining <= 0 || gaps.gaps.length === 0) {
    return (
      <div
        id="company-dna-fill-gaps"
        className={cn(
          'scroll-mt-24 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.06)]',
          className,
        )}
      >
        <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Profile complete</p>
        <p className={cn('mt-0.5 text-sn-xs', DNA_CARD_MUTED)}>Ready to build training.</p>
      </div>
    )
  }

  const topGaps = gaps.gaps.slice(0, 4)

  return (
    <div
      id="company-dna-fill-gaps"
      className={cn(
        'scroll-mt-24 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.06)] sm:px-5',
        className,
      )}
      aria-label="Finish your profile"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
            {gaps.remaining}% left
          </p>
          <p className={cn('mt-0.5 text-sn-xs', DNA_CARD_MUTED)}>
            Tap a topic to answer a few quick questions
          </p>
        </div>
        <button
          type="button"
          onClick={onStartGuided}
          className="shrink-0 rounded-lg bg-[color:var(--blue)] px-3.5 py-2 text-sn-xs font-semibold text-white hover:opacity-90"
        >
          Continue
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {topGaps.map((gap) => {
          const copy = SIMPLE_COPY[gap.dimension]
          return (
            <button
              key={gap.dimension}
              type="button"
              onClick={() => onGapClick(gap.dimension)}
              className="flex min-h-[88px] flex-col justify-between rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-3.5 text-left transition hover:border-[color:var(--bb)] hover:bg-[color:var(--s1)]"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{copy.title}</p>
                <span className="shrink-0 rounded-full bg-[color:var(--s1)] px-2 py-0.5 text-sn-xs font-semibold tabular-nums text-[color:var(--t2)]">
                  {gap.score}%
                </span>
              </div>
              <p className={cn('mt-2 text-sn-xs', DNA_CARD_MUTED)}>{copy.hint}</p>
            </button>
          )
        })}
        {onAddSource ? (
          <button
            type="button"
            onClick={onAddSource}
            className="flex min-h-[88px] flex-col justify-between rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)]/60 p-3.5 text-left transition hover:border-[color:var(--bb)] hover:bg-[color:var(--s1)] sm:col-span-2 lg:col-span-1"
          >
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Add a file or link</p>
            <p className={cn('mt-2 text-sn-xs font-medium text-[color:var(--blue)]')}>Upload →</p>
          </button>
        ) : null}
      </div>
    </div>
  )
}
