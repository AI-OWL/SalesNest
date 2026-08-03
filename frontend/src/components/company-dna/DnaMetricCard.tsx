'use client'

import type { ComponentType } from 'react'
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import { ENTERPRISE_SURFACE_PANEL } from '@/components/layout/enterprisePageChrome'
import { cn } from '@/lib/utils'

export type DnaMetricIconTone = 'sky' | 'blue' | 'violet' | 'amber' | 'emerald' | 'orange'

const METRIC_ICON_TONE: Record<DnaMetricIconTone, { wrap: string; icon: string }> = {
  sky: {
    wrap: 'bg-[color:color-mix(in_oklab,rgb(14,165,233)_16%,var(--s3))]',
    icon: 'text-sky-600 dark:text-sky-400',
  },
  blue: {
    wrap: 'bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s3))]',
    icon: 'text-[color:var(--blue)]',
  },
  violet: {
    wrap: 'bg-[color:color-mix(in_oklab,rgb(167,139,250)_16%,var(--s3))]',
    icon: 'text-violet-600 dark:text-violet-400',
  },
  amber: {
    wrap: 'bg-[color:color-mix(in_oklab,rgb(251,191,36)_16%,var(--s3))]',
    icon: 'text-amber-600 dark:text-amber-400',
  },
  emerald: {
    wrap: 'bg-[color:color-mix(in_oklab,rgb(52,211,153)_16%,var(--s3))]',
    icon: 'text-emerald-600 dark:text-emerald-400',
  },
  orange: {
    wrap: 'bg-[color:color-mix(in_oklab,rgb(251,146,60)_16%,var(--s3))]',
    icon: 'text-orange-600 dark:text-orange-400',
  },
}

export type DnaMetricCardProps = {
  title: string
  value: string
  subtitle: string
  icon: ComponentType<{ className?: string }>
  iconTone?: DnaMetricIconTone
  className?: string
  onClick?: () => void
}

/** KPI tile on Company DNA and Integrations , matches enterprise surface panels. */
export function DnaMetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  iconTone = 'blue',
  className,
  onClick,
}: DnaMetricCardProps) {
  const tone = METRIC_ICON_TONE[iconTone]
  const interactive = Boolean(onClick)

  const inner = (
    <>
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className={cn('text-[12px] font-medium', DNA_CARD_MUTED)}>{title}</p>
        <span className={cn('rounded-lg p-1.5', tone.wrap)}>
          <Icon className={cn('size-4', tone.icon)} aria-hidden />
        </span>
      </div>
      <p className="text-[30px] font-semibold tracking-[-0.03em] text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">
        {value}
      </p>
      <p className={cn('mt-1.5 text-[13px] leading-snug', DNA_CARD_MUTED)}>{subtitle}</p>
      {interactive ? (
        <p className="mt-3 text-[11px] font-medium text-[color:var(--blue)]">Tap to view details →</p>
      ) : null}
    </>
  )

  if (interactive) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          ENTERPRISE_SURFACE_PANEL,
          'w-full px-5 py-4 text-left transition hover:-translate-y-0.5 hover:border-[color:var(--line)] hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,0.35)]',
          className,
        )}
      >
        {inner}
      </button>
    )
  }

  return (
    <article className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 py-4', className)}>
      {inner}
    </article>
  )
}
