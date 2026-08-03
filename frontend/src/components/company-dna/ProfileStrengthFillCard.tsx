'use client'

import { Check, Plus } from 'lucide-react'
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import { cn } from '@/lib/utils'

export type ProfileStrengthFillCardProps = {
  remaining: number
  onClick: () => void
  className?: string
}

/** Plus card after onboarding steps , opens quick questions to finish the profile. */
export function ProfileStrengthFillCard({ remaining, onClick, className }: ProfileStrengthFillCardProps) {
  const atMax = remaining <= 0

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group relative flex h-full min-h-[220px] flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed bg-[color:var(--s2)] p-5 text-center transition-all duration-200',
        atMax
          ? 'border-[color:var(--line2)] hover:border-[color:var(--line)]'
          : 'border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] hover:-translate-y-[2px] hover:border-[color:var(--blue)] hover:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.4)]',
        className,
      )}
      aria-label={atMax ? 'Profile complete' : 'Finish your profile'}
    >
      <div
        className={cn(
          'mb-4 flex size-12 items-center justify-center rounded-xl transition-colors',
          atMax
            ? 'bg-[color:var(--s3)]'
            : 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] group-hover:bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s3))]',
        )}
      >
        {atMax ? (
          <Check className="size-6 text-emerald-400" aria-hidden />
        ) : (
          <Plus className="size-6 text-[color:var(--blue)]" aria-hidden />
        )}
      </div>
      <h3 className="text-[15px] font-semibold tracking-tight text-[color:var(--t1)] transition-colors group-hover:text-[color:var(--blue)]">
        {atMax ? 'All done' : 'Finish profile'}
      </h3>
      <p className={cn('mt-1.5 max-w-[14rem] text-[12px] leading-snug', DNA_CARD_MUTED)}>
        {atMax
          ? 'Your profile is complete.'
          : `${remaining}% left , tap to answer a few quick questions.`}
      </p>
    </button>
  )
}
