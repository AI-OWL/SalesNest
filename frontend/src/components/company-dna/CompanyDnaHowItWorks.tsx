'use client'

import { BarChart3, Globe, Layers, RefreshCw, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Minimal on-page explainer , no cards, bullets, or path crumbs; blue icons only */
const STEPS: { Icon: LucideIcon; title: string; line: string }[] = [
  {
    Icon: Globe,
    title: 'Add your sources',
    line: 'Website links, uploads, optional HubSpot or Salesforce.',
  },
  {
    Icon: Layers,
    title: 'We read & organize',
    line: 'We turn that into one profile used for coaching.',
  },
  {
    Icon: BarChart3,
    title: 'Check your scores',
    line: 'Each area shows how complete your DNA is.',
  },
  {
    Icon: RefreshCw,
    title: 'Refresh & practice',
    line: 'Refresh after updates; create modules when you see Ready.',
  },
]

export function CompanyDnaHowItWorks({ className }: { className?: string }) {
  return (
    <section
      id="company-dna-how-it-works"
      aria-labelledby="company-dna-how-heading"
      className={cn(
        'flex w-full flex-1 flex-col items-center justify-center text-center [font-family:var(--font-inter),system-ui,sans-serif]',
        'lg:mb-0',
        className,
      )}
    >
      <header className="w-full shrink-0">
        <p className="text-[11px] font-semibold uppercase leading-normal tracking-[0.14em] text-[color:var(--blue)]">
          Overview
        </p>
        <h2
          id="company-dna-how-heading"
          className="mt-2.5 text-xl font-semibold leading-[1.35] tracking-[-0.02em] text-[color:var(--t1)] sm:text-[22px] sm:leading-[1.32]"
        >
          How it works
        </h2>
        <p className="mx-auto mt-3 max-w-[36ch] text-[13px] leading-[1.65] text-[color:var(--t2)] sm:mt-3.5 sm:text-[14px] sm:leading-[1.58]">
          Four steps, nothing technical to set up.
        </p>
      </header>

      <ul className="mt-6 flex w-full max-w-[21rem] list-none flex-col gap-6 pl-0 sm:mt-7 sm:max-w-[22rem] sm:gap-6">
        {STEPS.map(({ Icon, title, line }) => (
          <li key={title} className="flex flex-col items-center gap-1.5">
            <Icon
              className="size-6 shrink-0 text-[color:var(--blue)] sm:size-7"
              strokeWidth={2}
              aria-hidden
            />
            <p className="text-[15px] font-semibold leading-[1.5] tracking-[-0.01em] text-[color:var(--t1)] sm:text-base sm:leading-[1.52]">
              {title}
            </p>
            <p className="max-w-[30ch] text-[13px] leading-[1.7] text-[color:var(--t2)] sm:max-w-[34ch] sm:text-[14px] sm:leading-[1.68]">
              {line}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
