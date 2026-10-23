'use client'

import { Check, Plus } from 'lucide-react'
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import { cn } from '@/lib/utils'

export type ProfileStrengthFillCardProps = {
  remaining: number
  onClick: () => void
  className?: string
}

/** Matches overview KPI tile chrome — finish remaining profile strength. */
export function ProfileStrengthFillCard({ remaining, onClick, className }: ProfileStrengthFillCardProps) {
  const atMax = remaining <= 0

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group relative flex h-full min-h-[156px] flex-col overflow-hidden rounded-[12px] border border-dashed border-[color:var(--line2)] bg-[color:var(--s1)] p-5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-all duration-200',
        'hover:-translate-y-px hover:border-[color:var(--bb)] hover:shadow-[0_4px_14px_rgba(16,24,40,0.08)]',
        className,
      )}
      aria-label={atMax ? 'Profile complete' : 'Finish your profile'}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={cn(
            'flex size-9 items-center justify-center rounded-xl ring-1 ring-inset',
            atMax
              ? 'bg-[color:var(--s3)] text-emerald-600'
              : 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]',
          )}
        >
          {atMax ? <Check className="size-[18px]" aria-hidden /> : <Plus className="size-[18px]" aria-hidden />}
        </div>
      </div>
      <div className="mt-auto">
        <p className="text-sn-sm font-medium text-[color:var(--t1)] [hyphens:none]">
          {atMax ? 'All done' : 'Finish profile'}
        </p>
        <p className={cn('mt-1 text-sn-xs [hyphens:none]', DNA_CARD_MUTED)}>
          {atMax ? 'Profile is complete' : `${remaining}% left · tap to continue`}
        </p>
      </div>
    </button>
  )
}
