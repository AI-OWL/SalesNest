'use client'

import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import { ArrowRight } from 'lucide-react'
import { HATCH_METRIC_KPI_TILE_CLASS } from '@/components/hatch/hatchUiTokens'
import { cn } from '@/lib/utils'

export type MetricStripCta = {
  label: string
  onClick?: () => void
  href?: string
}

export type MetricStripItem = {
  key: string
  label: string
  /** Icon well , match Command Center (tinted square + ring) */
  iconWrapClass: string
  /** CTA row text , SalesNest blue / semantic amber where needed */
  linkAccentClass: string
  /** Main stat (number or em dash) */
  value: string | number
  valueClass?: string
  /** Muted giant em-dash / empty state */
  valueIsPlaceholder?: boolean
  /** Subcopy under the value (filled state) */
  desc?: string
  /** Bottom accent link + arrow (Command Center empty CTAs) */
  cta?: MetricStripCta
  Icon: LucideIcon
}

type MetricStripProps = {
  items: MetricStripItem[]
}

const cardClass = HATCH_METRIC_KPI_TILE_CLASS

/**
 * Command Center, style metric tiles: icon row → label → large value → description → optional CTA + arrow.
 */
export function MetricStrip({ items }: MetricStripProps) {
  return (
    <section aria-label="Integration metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
      {items.map((m) => {
        const ctaClass = cn(
          'mt-2 inline-flex items-center gap-1 text-[11px] font-medium transition-colors',
          m.linkAccentClass,
        )

        return (
          <div key={m.key} className={cardClass}>
            <div
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--r-md)] [&_svg]:h-5 [&_svg]:w-5',
                m.iconWrapClass,
              )}
            >
              <m.Icon aria-hidden />
            </div>
            <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">{m.label}</p>
            <p
              className={cn(
                'mt-1 font-[family-name:var(--font-display)] text-[28px] font-bold tabular-nums leading-none tracking-tight',
                m.valueIsPlaceholder ? 'text-muted-foreground' : 'text-foreground',
                m.valueClass,
              )}
            >
              {m.value}
            </p>
            {m.desc ? (
              <p className="mt-2 text-[12px] leading-snug text-muted-foreground">{m.desc}</p>
            ) : null}
            {m.cta ? (
              m.cta.href ? (
                <Link href={m.cta.href} className={ctaClass}>
                  {m.cta.label}
                  <ArrowRight className="h-3 w-3 shrink-0 opacity-90" aria-hidden />
                </Link>
              ) : (
                <button type="button" className={cn(ctaClass, 'cursor-pointer text-left')} onClick={m.cta.onClick}>
                  {m.cta.label}
                  <ArrowRight className="h-3 w-3 shrink-0 opacity-90" aria-hidden />
                </button>
              )
            ) : null}
          </div>
        )
      })}
    </section>
  )
}
